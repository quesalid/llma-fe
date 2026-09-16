<script lang="ts">
	import { page } from '$app/state';
	import { goto } from '$app/navigation';
	import { auth } from '$lib/stores/auth.svelte';
	import { backend } from '$lib/stores/backend.svelte';
	import * as m from '$lib/paraglide/messages.js';
	import type { PipelineDetail, PipelinePhaseDetail, ComputeEstimate, ComputeLocation } from '$lib/domain/pipeline';
	import { needsComputeModal, decideComputeLocation, pipelineSummaryMetrics, PHASE_ORDER, SIMPLE_START_PHASE_TYPES } from '$lib/domain/pipeline';
	import type { JobDetail } from '$lib/domain/job';
	import {
		phaseIndexLabel,
		phaseNumberLabel,
		phaseTitleLabel,
		pipelinePhaseLabel,
		estimatedTimeLabel,
		thresholdStatusLabel,
		metricTypeLabel,
		artifactTypeLabel,
		phaseResultTitle,
		phaseResultMessage,
		jobStatusLabel,
		costLabel
	} from '$lib/domain/labels';
	import {
		pipelineStatusColor,
		thresholdStatusColor,
		thresholdStatusTextColor
	} from '$lib/domain/colors';
	import ConfirmDialog from '$lib/components/ConfirmDialog.svelte';
	import ComputeChoiceModal from '$lib/components/ComputeChoiceModal.svelte';
	import PopulationSetup from '$lib/components/PopulationSetup.svelte';
	import DeploymentSetup from '$lib/components/DeploymentSetup.svelte';
	import PhaseSettingsModal from '$lib/components/PhaseSettingsModal.svelte';
	import type { DeploymentFormat } from '$lib/domain/pipeline';
	import PopulationClass from '$lib/components/PopulationClass.svelte';
	import type { ModelClass, ClassMember } from '$lib/domain/modelClass';

	const pipelineId = page.params.id;

	let pipeline = $state<PipelineDetail | null>(null);
	let loading = $state(true);
	let error = $state('');
	let selectedIndex = $state(0);

	let rerunTarget = $state<PipelinePhaseDetail | null>(null);
	let pauseConfirmPending = $state(false);
	let computeChoicePending = $state<{
		kind: 'start';
		actionIndex: number;
		startPhase: PipelinePhaseDetail;
	} | null>(null);
	let computeEstimate = $state<ComputeEstimate | null>(null);

	let modelClass = $state<ModelClass | null>(null);
	let populationActionPending = $state(false);
	let memberToDelete = $state<ClassMember | null>(null);
	let currentJob = $state<JobDetail | null>(null);
	let jobActionPending = $state(false);

	async function loadDetail() {
		loading = true;
		error = '';
		try {
			const res = await fetch(`/api/pipelines/${pipelineId}`, {
				headers: { Authorization: `Bearer ${auth.token}` }
			});
			if (!res.ok) {
				error = 'Impossibile caricare la pipeline.';
				return;
			}
			const data: PipelineDetail = await res.json();
			pipeline = data;
			selectedIndex = data.currentPhaseIndex;
		} catch {
			error = 'Impossibile caricare la pipeline.';
		} finally {
			loading = false;
		}
	}

	// Come loadDetail, ma senza far comparire lo spinner a pieno pannello — per
	// aggiornamenti in background (es. dopo un'azione, o quando il merge finisce).
	async function refreshDetail() {
		try {
			const res = await fetch(`/api/pipelines/${pipelineId}`, {
				headers: { Authorization: `Bearer ${auth.token}` }
			});
			if (!res.ok) return;
			const data: PipelineDetail = await res.json();
			pipeline = data;
			selectedIndex = data.currentPhaseIndex;
		} catch {
			// silenzioso: si ritenta al prossimo giro
		}
	}

	loadDetail();
	backend.load(auth.token);

	function selectPhase(phase: PipelinePhaseDetail) {
		if (!pipeline) return;
		if (phase.index > pipeline.currentPhaseIndex) return; // fasi future non cliccabili
		selectedIndex = phase.index;
	}

	function phaseIcon(phase: PipelinePhaseDetail): string {
		switch (phase.status) {
			case 'completed':
			case 'gate_passed':
				return '✓';
			case 'in_progress':
				return '▶';
			case 'paused':
				return '⏸';
			case 'errored':
			case 'cancelled':
			case 'invalidated':
				return '✕';
			case 'to_rerun':
				return '⟳';
			case 'skipped':
				return '–';
			case 'in_review_queue':
				return '⏳';
			default:
				return '▪';
		}
	}

	async function requestRerun(phase: PipelinePhaseDetail) {
		rerunTarget = phase;
	}

	async function doRerun(index: number) {
		if (!pipeline) return;
		try {
			const res = await fetch(`/api/pipelines/${pipelineId}/phases/${index}/rerun`, {
				method: 'POST',
				headers: { Authorization: `Bearer ${auth.token}` }
			});
			const data: PipelineDetail = await res.json();
			pipeline = data;
			selectedIndex = index;
		} catch {
			error = 'Impossibile rieseguire la fase.';
		}
	}

	async function doAdvance(fromIndex: number) {
		if (!pipeline) return;
		try {
			const res = await fetch(`/api/pipelines/${pipelineId}/phases/${fromIndex}/advance`, {
				method: 'POST',
				headers: { Authorization: `Bearer ${auth.token}` }
			});
			const data: PipelineDetail = await res.json();
			pipeline = data;
			selectedIndex = data.currentPhaseIndex;
		} catch {
			error = 'Impossibile procedere alla fase successiva.';
		}
	}

	async function doStart(index: number, location?: ComputeLocation) {
		if (!pipeline) return;
		try {
			const res = await fetch(`/api/pipelines/${pipelineId}/phases/${index}/start`, {
				method: 'POST',
				headers: {
					'Content-Type': 'application/json',
					Authorization: `Bearer ${auth.token}`
				},
				body: JSON.stringify({ location })
			});
			const data: PipelineDetail = await res.json();
			pipeline = data;
			selectedIndex = index;
		} catch {
			error = 'Impossibile avviare la fase.';
		}
	}

	async function openComputeChoice(
		kind: 'start',
		startPhase: PipelinePhaseDetail,
		actionIndex: number
	) {
		try {
			const res = await fetch(
				`/api/pipelines/${pipelineId}/phases/${startPhase.index}/compute-estimate`,
				{ headers: { Authorization: `Bearer ${auth.token}` } }
			);
			computeEstimate = await res.json();
			computeChoicePending = { kind, actionIndex, startPhase };
		} catch {
			error = 'Impossibile calcolare la stima di esecuzione.';
		}
	}

	function onComputeCancel() {
		computeChoicePending = null;
		computeEstimate = null;
	}

	async function onComputeConfirm(location: ComputeLocation) {
		const pending = computeChoicePending;
		computeChoicePending = null;
		computeEstimate = null;
		if (!pending) return;

		await doStart(pending.actionIndex, location);
	}

	async function confirmRerun() {
		if (!rerunTarget || !pipeline) return;
		const phase = rerunTarget;
		rerunTarget = null;
		await doRerun(phase.index);
	}

	async function advancePhase(phase: PipelinePhaseDetail) {
		if (!pipeline) return;
		await doAdvance(phase.index);
	}

	async function startPhaseClick(phase: PipelinePhaseDetail) {
		const gpuAvailable = backend.info?.gpuAvailable ?? true;

		if (needsComputeModal(phase.phaseType, gpuAvailable)) {
			openComputeChoice('start', phase, phase.index);
		} else {
			doStart(phase.index, decideComputeLocation(phase.phaseType, gpuAvailable));
		}
	}

	let selectedPhase = $derived(pipeline?.phases[selectedIndex] ?? null);

	// Somma dei costi cloud effettivamente sostenuti sulle fasi precedenti la
	// Popolazione (0..6) — base per stimare il costo di generare n varianti.
	let populationCostSoFar = $derived(
		pipeline?.phases
			.filter((p) => p.phaseType !== 'population' && p.phaseType !== 'deployment')
			.reduce((sum, p) => sum + (p.cloudCostIncurred ?? 0), 0) ?? 0
	);

	async function fetchCurrentJob(phaseIndex: number) {
		try {
			const res = await fetch(`/api/pipelines/${pipelineId}/phases/${phaseIndex}/job`, {
				headers: { Authorization: `Bearer ${auth.token}` }
			});
			const data = await res.json();
			currentJob = data.job ?? null;

			// Il job ha finito ed è stato valutato il gate: la fase è cambiata sotto i piedi
			// del polling (lo stato non arriva su questo endpoint) — ricarichiamo il dettaglio
			// per riflettere subito il nuovo stato (es. passaggio a 'gate_passed').
			if (currentJob?.status === 'completed' || currentJob?.status === 'errored') {
				await refreshDetail();
			}
		} catch {
			// Silenzioso: un polling fallito non deve interrompere la UI, si ritenta al prossimo giro.
		}
	}

	// Polling: mentre la fase selezionata è 'in_progress', interroga lo stato del job
	// ogni 2s per riflettere aggiornamenti che avvengono lato backend indipendentemente
	// dall'utente (esattamente il meccanismo richiesto dalla natura asincrona dei job).
	$effect(() => {
		const isAwaitingDeploymentFormat =
			selectedPhase?.phaseType === 'deployment' && !selectedPhase.deploymentFormat;
		const isActive =
			!isAwaitingDeploymentFormat &&
			(selectedPhase?.status === 'in_progress' || selectedPhase?.status === 'paused');
		if (!selectedPhase || !isActive) {
			currentJob = null;
			return;
		}

		const phaseIndex = selectedPhase.index;
		fetchCurrentJob(phaseIndex);
		const interval = setInterval(() => fetchCurrentJob(phaseIndex), 2000);

		return () => clearInterval(interval);
	});

	async function fetchModelClass() {
		try {
			const res = await fetch(`/api/pipelines/${pipelineId}/population/class`, {
				headers: { Authorization: `Bearer ${auth.token}` }
			});
			const data = await res.json();
			modelClass = data.modelClass;

			// Il merge è finito lato mock: la fase è già passata a 'gate_passed' sul
			// server, ricarichiamo per riflettere il nuovo stato e mostrare il pannello
			// di riepilogo standard invece della schermata della classe.
			if (modelClass?.mergeStatus === 'completed') {
				await refreshDetail();
			}
		} catch {
			// silenzioso: si ritenta al prossimo giro
		}
	}

	// Polling della classe di modelli mentre la fase Popolazione è quella corrente
	// e attiva — stesso principio del polling dei job, ma per i membri della classe.
	$effect(() => {
		const isPopulationActive =
			selectedPhase?.phaseType === 'population' && selectedPhase.status === 'in_progress';
		if (!isPopulationActive) {
			modelClass = null;
			return;
		}

		fetchModelClass();
		const interval = setInterval(fetchModelClass, 2500);

		return () => clearInterval(interval);
	});

	async function startPopulation(size: number) {
		populationActionPending = true;
		try {
			await fetch(`/api/pipelines/${pipelineId}/population/start`, {
				method: 'POST',
				headers: {
					'Content-Type': 'application/json',
					Authorization: `Bearer ${auth.token}`
				},
				body: JSON.stringify({ size })
			});
			await refreshDetail();
		} finally {
			populationActionPending = false;
		}
	}

	async function skipPopulation() {
		populationActionPending = true;
		try {
			await fetch(`/api/pipelines/${pipelineId}/population/skip`, {
				method: 'POST',
				headers: { Authorization: `Bearer ${auth.token}` }
			});
			await refreshDetail();
		} finally {
			populationActionPending = false;
		}
	}

	let deploymentActionPending = $state(false);

	async function exportDeployment(format: DeploymentFormat) {
		deploymentActionPending = true;
		try {
			await fetch(`/api/pipelines/${pipelineId}/deployment/export`, {
				method: 'POST',
				headers: {
					'Content-Type': 'application/json',
					Authorization: `Bearer ${auth.token}`
				},
				body: JSON.stringify({ format })
			});
			await refreshDetail();
		} finally {
			deploymentActionPending = false;
		}
	}

	function downloadCertificate() {
		// TODO: collegare al vero download quando ci sarà un backend reale.
	}

	let settingsTargetPhase = $state<PipelinePhaseDetail | null>(null);

	async function saveConfig(config: Record<string, string | number>) {
		if (!settingsTargetPhase || !pipeline) return;
		const index = settingsTargetPhase.index;
		settingsTargetPhase = null;
		try {
			const res = await fetch(`/api/pipelines/${pipelineId}/phases/${index}/config`, {
				method: 'POST',
				headers: {
					'Content-Type': 'application/json',
					Authorization: `Bearer ${auth.token}`
				},
				body: JSON.stringify({ config })
			});
			if (res.ok) pipeline.phases[index].phaseConfig = config;
		} catch {
			error = 'Impossibile salvare le impostazioni.';
		}
	}

	async function retryMember(member: ClassMember) {
		try {
			const res = await fetch(
				`/api/pipelines/${pipelineId}/population/class/members/${member.id}/retry`,
				{ method: 'POST', headers: { Authorization: `Bearer ${auth.token}` } }
			);
			const data = await res.json();
			if (res.ok) modelClass = data.modelClass;
		} catch {
			error = 'Impossibile riprovare la variante.';
		}
	}

	function requestDeleteMember(member: ClassMember) {
		memberToDelete = member;
	}

	async function confirmDeleteMember() {
		if (!memberToDelete) return;
		const member = memberToDelete;
		memberToDelete = null;
		try {
			const res = await fetch(
				`/api/pipelines/${pipelineId}/population/class/members/${member.id}`,
				{ method: 'DELETE', headers: { Authorization: `Bearer ${auth.token}` } }
			);
			const data = await res.json();
			if (res.ok) {
				modelClass = data.modelClass;
				if (modelClass?.mergeStatus === 'completed') await refreshDetail();
			}
		} catch {
			error = 'Impossibile eliminare la variante.';
		}
	}

	function requestPauseJob() {
		pauseConfirmPending = true;
	}

	async function confirmPauseJob() {
		pauseConfirmPending = false;
		if (!selectedPhase || !currentJob || !pipeline) return;
		jobActionPending = true;
		try {
			const res = await fetch(
				`/api/pipelines/${pipelineId}/phases/${selectedPhase.index}/job/pause`,
				{ method: 'POST', headers: { Authorization: `Bearer ${auth.token}` } }
			);
			const data = await res.json();
			if (res.ok) {
				currentJob = data.job;
				pipeline.phases[selectedPhase.index].status = 'paused';
			}
		} finally {
			jobActionPending = false;
		}
	}

	async function resumeJob() {
		if (!selectedPhase || !currentJob || !pipeline) return;
		jobActionPending = true;
		try {
			const res = await fetch(
				`/api/pipelines/${pipelineId}/phases/${selectedPhase.index}/job/resume`,
				{ method: 'POST', headers: { Authorization: `Bearer ${auth.token}` } }
			);
			const data = await res.json();
			if (res.ok) {
				currentJob = data.job;
				pipeline.phases[selectedPhase.index].status = 'in_progress';
			}
		} finally {
			jobActionPending = false;
		}
	}
</script>

<div class="page">
	<button class="back-btn" type="button" onclick={() => goto('/')}>← {m.pipeline_back()}</button>

	{#if loading}
		<p class="status-text">{m.reviewers_loading()}</p>
	{:else if error}
		<p class="status-text error">{error}</p>
	{:else if pipeline}
		<h1 class="pipeline-name">{pipeline.name}</h1>

		<div class="layout">
			<nav class="sidebar" aria-label="Fasi della pipeline">
				{#each pipeline.phases as phase (phase.index)}
					{@const isFuture = phase.index > pipeline.currentPhaseIndex}
					{@const isSelected = phase.index === selectedIndex}
					<button
						class="phase-item"
						class:selected={isSelected}
						class:future={isFuture}
						type="button"
						disabled={isFuture}
						onclick={() => selectPhase(phase)}
					>
						<span
							class="phase-icon"
							style="background:{isFuture ? '#e2ded2' : pipelineStatusColor(phase.status)}"
						>
							{isFuture ? '▪' : phaseIcon(phase)}
						</span>
						{phaseIndexLabel(phase.index, phase.phaseType)}
					</button>
				{/each}
			</nav>

			<div class="panel">
				{#if selectedPhase}
					{#if selectedPhase.phaseType === 'population' && selectedPhase.status === 'in_progress'}
						{#if modelClass}
							<PopulationClass
								phaseIndex={selectedPhase.index}
								pipelineName={pipeline.name}
								{modelClass}
								onRetry={retryMember}
								onDeleteRequest={requestDeleteMember}
							/>
						{:else}
							<PopulationSetup
								phaseIndex={selectedPhase.index}
								criticality={pipeline.criticality}
								costSoFar={populationCostSoFar}
								loading={populationActionPending}
								onSkip={skipPopulation}
								onStart={startPopulation}
							/>
						{/if}
					{:else if selectedPhase.phaseType === 'deployment' && selectedPhase.status === 'in_progress' && !selectedPhase.deploymentFormat}
						<DeploymentSetup
							pipelineName={pipeline.name}
							phases={pipeline.phases}
							loading={deploymentActionPending}
							onExport={exportDeployment}
						/>
					{:else if selectedPhase.status === 'todo' && selectedPhase.index === pipeline.currentPhaseIndex}
						<h2>{phaseNumberLabel(selectedPhase.index)} · {phaseTitleLabel(selectedPhase.phaseType)}</h2>
						{#if selectedPhase.description}
							<p class="subtitle">{selectedPhase.description}</p>
						{/if}
						<p class="not-started-label">{m.pipeline_not_started_label()}</p>

						<div class="actions">
							<button
								class="secondary-btn"
								type="button"
								disabled={selectedPhase.configLocked}
								title={selectedPhase.configLocked ? m.pipeline_settings_locked_hint() : ''}
								onclick={() => (settingsTargetPhase = selectedPhase)}
							>
								{m.pipeline_settings()}
							</button>
							<button
								class="primary-btn"
								type="button"
								onclick={() => startPhaseClick(selectedPhase)}
							>
								{m.pipeline_start_phase()}
							</button>
						</div>
					{:else if selectedPhase.status === 'in_progress' || selectedPhase.status === 'paused'}
						<h2>{phaseNumberLabel(selectedPhase.index)} · {phaseTitleLabel(selectedPhase.phaseType)}</h2>
						{#if selectedPhase.description}
							<p class="subtitle">{selectedPhase.description}</p>
						{/if}

						<div class="progress-header">
							<span>{currentJob ? jobStatusLabel(currentJob.status) : '—'}</span>
							<span class="progress-percent">{currentJob?.progressPercent ?? 0}%</span>
						</div>
						<div class="progress-track">
							<div class="progress-fill" style="width:{currentJob?.progressPercent ?? 0}%"></div>
						</div>

						<div class="info-boxes">
							{#if currentJob?.location === 'local' && backend.info}
								<div class="info-box">
									<div class="info-label">{m.pipeline_backend_label()}</div>
									<div class="info-value">
										{backend.info.gpuType} · {backend.info.gpuMemorySize}
									</div>
								</div>
							{:else if currentJob?.location === 'cloud'}
								<div class="info-box">
									<div class="info-label">{m.pipeline_backend_label()}</div>
									<div class="info-value">{m.pipeline_gpu_via_api()}</div>
								</div>
							{/if}
							{#if selectedPhase.estimatedMinutes !== undefined}
								<div class="info-box">
									<div class="info-label">{m.pipeline_estimated_time_label()}</div>
									<div class="info-value">{estimatedTimeLabel(selectedPhase.estimatedMinutes)}</div>
								</div>
							{/if}
						</div>

						<div class="actions">
							<button class="secondary-btn" type="button">{m.pipeline_show_details()}</button>
								{#if currentJob?.status === 'waiting' || currentJob?.status === 'in_progress'}
								<button
									class="secondary-btn"
									type="button"
									disabled={jobActionPending}
									onclick={requestPauseJob}
								>
									{m.pipeline_pause_job()}
								</button>
							{:else if currentJob?.status === 'paused'}
								<button
									class="primary-btn"
									type="button"
									disabled={jobActionPending}
									onclick={resumeJob}
								>
									{m.pipeline_resume_job()}
								</button>
							{/if}
						</div>
					{:else}
						<div class="result-header">
							<span class="result-icon" style="background:{pipelineStatusColor(selectedPhase.status)}">
								{phaseIcon(selectedPhase)}
							</span>
							<div>
								<h2>{phaseResultTitle(selectedPhase.status)}</h2>
								<p class="subtitle">
									{phaseNumberLabel(selectedPhase.index)} · {phaseTitleLabel(selectedPhase.phaseType)}
								</p>
							</div>
						</div>

						<p class="result-message">
							{selectedPhase.phaseType === 'deployment'
								? m.phase_result_message_deployment_completed()
								: phaseResultMessage(selectedPhase.status)}
						</p>

						{#if selectedPhase.phaseType === 'deployment' && pipeline}
							{@const summary = pipelineSummaryMetrics(pipeline.phases)}
							<div class="chips">
								{#each PHASE_ORDER.filter((t) => t !== 'deployment') as phaseType}
									<span class="chip">✓ {pipelinePhaseLabel(phaseType)}</span>
								{/each}
							</div>
							<div class="metric-boxes">
								{#if summary.winRate}
									<div class="metric-box">
										<div class="metric-box-label">{m.pipeline_win_rate_final_label()}</div>
										<div class="metric-box-value">{summary.winRate}</div>
									</div>
								{/if}
								{#if summary.faithfulness}
									<div class="metric-box">
										<div class="metric-box-label">{m.metric_faithfulness_rag()}</div>
										<div class="metric-box-value">{summary.faithfulness}</div>
									</div>
								{/if}
								<div class="metric-box">
									<div class="metric-box-label">{m.pipeline_total_cost_label()}</div>
									<div class="metric-box-value">{costLabel(summary.totalCost)}</div>
								</div>
							</div>
						{/if}

						{#if selectedPhase.artifacts && selectedPhase.artifacts.length > 0}
							<p class="details-label">▾ {m.pipeline_artifacts_label()}</p>
							<div class="metrics">
								{#each selectedPhase.artifacts as artifact}
									<div class="metric-row">
										<span class="metric-label">{artifactTypeLabel(artifact.type)}</span>
										<span class="metric-value">{artifact.value}</span>
									</div>
								{/each}
							</div>
						{:else if selectedPhase.metrics && selectedPhase.metrics.length > 0}
							<p class="details-label">▾ {m.pipeline_details_label()}</p>
							<div class="metrics">
								{#each selectedPhase.metrics as metric}
									<div class="metric-row">
										<span class="metric-label">{metricTypeLabel(metric.type)}</span>
										<span class="metric-value">{metric.value}</span>
										<span
											class="metric-badge"
											style="background:{thresholdStatusColor(metric.thresholdStatus)}; color:{thresholdStatusTextColor(metric.thresholdStatus)}"
										>
											{thresholdStatusLabel(metric.thresholdStatus)}
										</span>
									</div>
								{/each}
							</div>
						{/if}

						{#if selectedPhase.cloudCostIncurred}
							<div class="metric-row cost-row">
								<span class="metric-label">{m.pipeline_cloud_cost_incurred_label()}</span>
								<span class="metric-value">{costLabel(selectedPhase.cloudCostIncurred)}</span>
							</div>
						{/if}

						{#if selectedPhase.populationCostSummary}
							<div class="population-cost-summary">
								<p class="population-cost-title">{m.population_cost_summary_title()}</p>
								{#each selectedPhase.populationCostSummary.variants as variant}
									<div class="metric-row">
										<span class="metric-label">
											{m.population_variant_name({ n: variant.index })}
											{#if variant.discarded}
												<span class="discarded-tag">
													({m.population_cost_summary_discarded_tag()})
												</span>
											{/if}
										</span>
										<span class="metric-value">{costLabel(variant.cost)}</span>
									</div>
								{/each}
								<div class="metric-row cost-row">
									<span class="metric-label"><strong>{m.population_cost_summary_total_label()}</strong></span>
									<span class="metric-value">
										<strong>{costLabel(selectedPhase.populationCostSummary.totalCost)}</strong>
									</span>
								</div>
							</div>
						{/if}

						<div class="actions actions-split">
							<div>
								{#if selectedPhase.phaseType === 'deployment'}
									<button class="secondary-btn" type="button" onclick={downloadCertificate}>
										{m.pipeline_download_certificate()}
									</button>
								{/if}
							</div>
							<div class="actions-right-group">
								<button class="secondary-btn" type="button" onclick={() => requestRerun(selectedPhase)}>
									{m.pipeline_rerun_phase()}
								</button>
								{#if selectedPhase.status === 'gate_passed'}
									<button class="primary-btn" type="button" onclick={() => advancePhase(selectedPhase)}>
										{m.pipeline_proceed()}
									</button>
								{/if}
							</div>
						</div>
					{/if}
				{/if}
			</div>
		</div>
	{/if}
</div>

{#if rerunTarget}
	<ConfirmDialog
		title={m.pipeline_rerun_confirm_title()}
		message={m.pipeline_rerun_confirm_message({ phaseTitle: phaseTitleLabel(rerunTarget.phaseType) })}
		confirmLabel={m.pipeline_rerun_confirm_button()}
		danger
		onConfirm={confirmRerun}
		onCancel={() => (rerunTarget = null)}
	/>
{/if}

{#if pauseConfirmPending}
	<ConfirmDialog
		title={m.pipeline_pause_confirm_title()}
		message={m.pipeline_pause_confirm_message()}
		confirmLabel={m.pipeline_pause_confirm_button()}
		onConfirm={confirmPauseJob}
		onCancel={() => (pauseConfirmPending = false)}
	/>
{/if}

{#if computeChoicePending && computeEstimate}
	<ComputeChoiceModal
		phaseLabel={`${phaseNumberLabel(computeChoicePending.startPhase.index)} · ${phaseTitleLabel(
			computeChoicePending.startPhase.phaseType
		)}`}
		estimate={computeEstimate}
		gpuType={backend.info?.gpuType ?? 'GPU'}
		onConfirm={onComputeConfirm}
		onCancel={onComputeCancel}
	/>
{/if}

{#if memberToDelete}
	<ConfirmDialog
		title={m.population_confirm_delete_title()}
		message={m.population_confirm_delete_message({
			name: m.population_variant_name({ n: memberToDelete.index })
		})}
		confirmLabel={m.population_confirm_delete_confirm()}
		danger
		onConfirm={confirmDeleteMember}
		onCancel={() => (memberToDelete = null)}
	/>
{/if}

{#if settingsTargetPhase}
	<PhaseSettingsModal
		title={m.pipeline_settings_modal_title()}
		config={settingsTargetPhase.phaseConfig}
		onSave={saveConfig}
		onCancel={() => (settingsTargetPhase = null)}
	/>
{/if}

<style>
	.page {
		width: 100%;
	}

	.back-btn {
		background: none;
		border: none;
		color: #6b7280;
		font-size: 14px;
		cursor: pointer;
		padding: 0;
		margin-bottom: 16px;
	}

	.back-btn:hover {
		color: #1f2328;
	}

	.status-text {
		font-size: 14px;
		color: #6b7280;
	}

	.status-text.error {
		color: #b91c1c;
	}

	.pipeline-name {
		margin: 0 0 20px;
		font-size: 22px;
		font-weight: 700;
		color: #1f2328;
	}

	.layout {
		display: flex;
		gap: 24px;
		align-items: flex-start;
	}

	.sidebar {
		width: 260px;
		flex-shrink: 0;
		background: #ece7dc;
		border: 1px solid #d9d3c4;
		border-radius: 16px;
		padding: 16px;
		display: flex;
		flex-direction: column;
		gap: 4px;
	}

	.phase-item {
		display: flex;
		align-items: center;
		gap: 12px;
		padding: 12px 14px;
		background: transparent;
		border: 1px solid transparent;
		border-radius: 10px;
		font-size: 14px;
		font-weight: 600;
		color: #1f2328;
		cursor: pointer;
		text-align: left;
	}

	.phase-item:hover:not(.future):not(.selected) {
		background: #e3ded1;
	}

	.phase-item.selected {
		background: #ffffff;
		border-color: #1e5c9c;
		color: #1e5c9c;
	}

	.phase-item.future {
		color: #a39d8c;
		cursor: not-allowed;
		font-weight: 500;
	}

	.phase-icon {
		width: 22px;
		height: 22px;
		border-radius: 50%;
		display: flex;
		align-items: center;
		justify-content: center;
		font-size: 12px;
		flex-shrink: 0;
	}

	.panel {
		flex: 1;
		background: #ffffff;
		border: 1px solid #d9d3c4;
		border-radius: 16px;
		padding: 28px 32px;
		min-height: 400px;
	}

	.panel h2 {
		margin: 0 0 4px;
		font-size: 20px;
		font-weight: 700;
		color: #1f2328;
	}

	.subtitle {
		margin: 0 0 24px;
		font-size: 14px;
		color: #6b7280;
	}

	.progress-header {
		display: flex;
		justify-content: space-between;
		font-size: 13px;
		color: #6b7280;
		margin-bottom: 6px;
	}

	.progress-percent {
		font-weight: 700;
		color: #1f2328;
	}

	.progress-track {
		width: 100%;
		height: 8px;
		background: #ece7dc;
		border: 1px solid #d9d3c4;
		border-radius: 999px;
		overflow: hidden;
		margin-bottom: 24px;
	}

	.progress-fill {
		height: 100%;
		background: #1e5c9c;
	}

	.info-boxes {
		display: flex;
		gap: 16px;
		margin-bottom: 24px;
	}

	.info-box {
		flex: 1;
		background: #ece7dc;
		border: 1px solid #d9d3c4;
		border-radius: 10px;
		padding: 14px 16px;
	}

	.info-label {
		font-size: 13px;
		color: #6b7280;
		margin-bottom: 4px;
	}

	.info-value {
		font-size: 15px;
		font-weight: 700;
		color: #1f2328;
	}

	.actions {
		display: flex;
		gap: 10px;
	}

	.not-started-label {
		display: inline-block;
		font-size: 13px;
		font-weight: 600;
		color: #6b7280;
		background: #ece7dc;
		border: 1px solid #d9d3c4;
		border-radius: 999px;
		padding: 6px 14px;
		margin-bottom: 20px;
	}

	.actions.right {
		justify-content: flex-end;
		margin-top: 24px;
	}

	.actions-split {
		justify-content: space-between;
		align-items: center;
		margin-top: 24px;
	}

	.actions-right-group {
		display: flex;
		gap: 10px;
	}

	.chips {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
		margin: 4px 0 16px;
	}

	.chip {
		background: #e3f5ea;
		color: #1a7a4c;
		font-size: 13px;
		font-weight: 600;
		padding: 6px 14px;
		border-radius: 999px;
	}

	.metric-boxes {
		display: flex;
		gap: 16px;
		margin-bottom: 20px;
	}

	.metric-box {
		flex: 1;
		background: #ece7dc;
		border: 1px solid #d9d3c4;
		border-radius: 10px;
		padding: 14px 16px;
	}

	.metric-box-label {
		font-size: 13px;
		color: #6b7280;
		margin-bottom: 4px;
	}

	.metric-box-value {
		font-size: 22px;
		font-weight: 700;
		color: #1f2328;
	}

	.secondary-btn {
		padding: 10px 18px;
		font-size: 14px;
		font-weight: 600;
		color: #1f2328;
		background: #ffffff;
		border: 1px solid #d9d3c4;
		border-radius: 8px;
		cursor: pointer;
	}

	.primary-btn {
		padding: 10px 18px;
		font-size: 14px;
		font-weight: 700;
		color: #ffffff;
		background: #1e5c9c;
		border: none;
		border-radius: 8px;
		cursor: pointer;
	}

	.primary-btn:hover {
		background: #184a7e;
	}

	.result-header {
		display: flex;
		align-items: center;
		gap: 16px;
		margin-bottom: 20px;
	}

	.result-icon {
		width: 44px;
		height: 44px;
		border-radius: 50%;
		display: flex;
		align-items: center;
		justify-content: center;
		font-size: 18px;
		color: #1f2328;
		flex-shrink: 0;
	}

	.result-header h2 {
		margin: 0;
	}

	.result-header .subtitle {
		margin: 2px 0 0;
	}

	.result-message {
		font-size: 14px;
		color: #6b7280;
		line-height: 1.6;
		margin: 0 0 24px;
	}

	.details-label {
		font-size: 14px;
		color: #6b7280;
		margin: 0 0 12px;
	}

	.metrics {
		display: flex;
		flex-direction: column;
	}

	.metric-row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 16px;
		padding: 14px 0;
		border-bottom: 1px solid #e3ddd0;
	}

	.metric-row.cost-row {
		border-bottom: none;
		margin-top: 4px;
		padding-top: 10px;
	}

	.population-cost-summary {
		margin-top: 16px;
		padding-top: 16px;
		border-top: 1px solid #e3ddd0;
	}

	.population-cost-title {
		margin: 0 0 8px;
		font-size: 14px;
		font-weight: 700;
		color: #1f2328;
	}

	.discarded-tag {
		font-size: 12px;
		color: #b91c1c;
		font-weight: 600;
	}

	.metric-label {
		flex: 1;
		font-size: 14px;
		color: #6b7280;
	}

	.metric-value {
		font-size: 15px;
		font-weight: 700;
		color: #1f2328;
	}

	.metric-badge {
		padding: 6px 14px;
		border-radius: 999px;
		font-size: 13px;
		font-weight: 600;
		white-space: nowrap;
	}
</style>
