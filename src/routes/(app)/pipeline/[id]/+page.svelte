<script lang="ts">
	import { page } from '$app/state';
	import { goto } from '$app/navigation';
	import { apiErrorMessage, apiFetch } from '$lib/api/client';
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
		elapsedTimeLabel,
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
	import StudentTrialPanel from '$lib/components/StudentTrialPanel.svelte';
	import TaskProfilePanel from '$lib/components/TaskProfilePanel.svelte';
	import PipelineToolsPanel from '$lib/components/tools/PipelineToolsPanel.svelte';
	import PopulationSetup from '$lib/components/PopulationSetup.svelte';
	import DeploymentSetup from '$lib/components/DeploymentSetup.svelte';
	import type { DeploymentFormat } from '$lib/domain/pipeline';
	import PopulationClass from '$lib/components/PopulationClass.svelte';
	import type { ModelClass, ClassMember } from '$lib/domain/modelClass';

	const pipelineId = page.params.id;

	let pipeline = $state<PipelineDetail | null>(null);
	let loading = $state(true);
	let error = $state('');
	// Errore di un'azione (avvio, rerun, export, ...): a differenza di `error`,
	// che è per il caricamento e sostituisce l'intera pagina, resta sopra la
	// pipeline in un banner chiudibile.
	let actionError = $state('');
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
			const res = await apiFetch(`/api/pipelines/${pipelineId}`);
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
			const res = await apiFetch(`/api/pipelines/${pipelineId}`);
			if (!res.ok) return;
			const data: PipelineDetail = await res.json();
			pipeline = data;
			selectedIndex = data.currentPhaseIndex;
		} catch {
			// silenzioso: si ritenta al prossimo giro
		}
	}

	loadDetail();
	backend.load();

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
			const res = await apiFetch(`/api/pipelines/${pipelineId}/phases/${index}/rerun`, {
				method: 'POST'
			});
			if (!res.ok) {
				actionError = await apiErrorMessage(res, 'Impossibile rieseguire la fase.');
				return;
			}
			const data: PipelineDetail = await res.json();
			actionError = '';
			pipeline = data;
			selectedIndex = index;
		} catch {
			actionError = 'Impossibile rieseguire la fase.';
		}
	}

	async function doAdvance(fromIndex: number) {
		if (!pipeline) return;
		try {
			const res = await apiFetch(`/api/pipelines/${pipelineId}/phases/${fromIndex}/advance`, {
				method: 'POST'
			});
			if (!res.ok) {
				actionError = await apiErrorMessage(res, 'Impossibile procedere alla fase successiva.');
				return;
			}
			const data: PipelineDetail = await res.json();
			actionError = '';
			pipeline = data;
			selectedIndex = data.currentPhaseIndex;
		} catch {
			actionError = 'Impossibile procedere alla fase successiva.';
		}
	}

	async function doStart(index: number, location?: ComputeLocation) {
		if (!pipeline) return;
		try {
			const res = await apiFetch(`/api/pipelines/${pipelineId}/phases/${index}/start`, {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ location })
			});
			if (!res.ok) {
				// Es. 422: la fase non può girare nella location scelta (modello
				// troppo grande per la GPU, nessun worker locale, ...).
				actionError = await apiErrorMessage(res, 'Impossibile avviare la fase.');
				return;
			}
			const data: PipelineDetail = await res.json();
			actionError = '';
			pipeline = data;
			selectedIndex = index;
		} catch {
			actionError = 'Impossibile avviare la fase.';
		}
	}

	async function openComputeChoice(
		kind: 'start',
		startPhase: PipelinePhaseDetail,
		actionIndex: number
	) {
		try {
			const res = await apiFetch(
				`/api/pipelines/${pipelineId}/phases/${startPhase.index}/compute-estimate`
			);
			if (!res.ok) {
				actionError = await apiErrorMessage(res, 'Impossibile calcolare la stima di esecuzione.');
				return;
			}
			computeEstimate = await res.json();
			computeChoicePending = { kind, actionIndex, startPhase };
		} catch {
			actionError = 'Impossibile calcolare la stima di esecuzione.';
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
			const res = await apiFetch(`/api/pipelines/${pipelineId}/phases/${phaseIndex}/job`);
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
		// Popolazione non ha mai un job proprio (è la classe di modelli a essere
		// pollata, vedi sotto) — pollare .../job per questa fase interrogherebbe
		// sempre a vuoto finché resta sulla schermata di setup.
		const isPopulationPhase = selectedPhase?.phaseType === 'population';
		const isActive =
			!isAwaitingDeploymentFormat &&
			!isPopulationPhase &&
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

	// Orologio che avanza ogni secondo, indipendente dal polling (che gira ogni
	// 2s) — serve solo a far scorrere visivamente il tempo trascorso senza dover
	// aspettare la prossima risposta del server.
	let now = $state(Date.now());
	$effect(() => {
		if (!currentJob?.startedAt) return;
		const tick = setInterval(() => (now = Date.now()), 1000);
		return () => clearInterval(tick);
	});

	let elapsedSeconds = $derived(
		currentJob?.startedAt ? Math.max(0, Math.floor((now - new Date(currentJob.startedAt).getTime()) / 1000)) : 0
	);

	async function fetchModelClass() {
		try {
			const res = await apiFetch(`/api/pipelines/${pipelineId}/population/class`);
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

	// Sappiamo già se esiste una classe attiva da tracciare? Separato da
	// `modelClass` stesso (che il polling qui sotto aggiorna) per evitare che
	// il polling dipenda dal proprio risultato e si auto-inneschi ad ogni
	// risposta invece che ogni 2.5s.
	let populationHasActiveClass = $state(false);

	// Un solo controllo quando si entra nella fase Popolazione attiva: scopre se
	// esiste già una classe (es. dopo un reload a metà di un run) senza dover
	// pollare in continuazione la schermata di setup prima che l'utente prema
	// "Avvia" — lì non c'è ancora nulla da tracciare.
	$effect(() => {
		const isPopulationActive =
			selectedPhase?.phaseType === 'population' && selectedPhase.status === 'in_progress';
		if (!isPopulationActive) {
			modelClass = null;
			populationHasActiveClass = false;
			return;
		}

		let cancelled = false;
		(async () => {
			try {
				const res = await apiFetch(`/api/pipelines/${pipelineId}/population/class`);
				const data = await res.json();
				if (cancelled) return;
				modelClass = data.modelClass;
				if (modelClass) populationHasActiveClass = true;
			} catch {
				// silenzioso: si ritenta al prossimo ingresso in questa fase
			}
		})();

		return () => {
			cancelled = true;
		};
	});

	// Polling della classe di modelli SOLO mentre ne esiste davvero una da
	// tracciare — stesso principio del polling dei job, ma per i membri della
	// classe. startPopulation() attiva populationHasActiveClass non appena la
	// classe viene creata.
	$effect(() => {
		const isPopulationActive =
			selectedPhase?.phaseType === 'population' && selectedPhase.status === 'in_progress';
		if (!isPopulationActive || !populationHasActiveClass) return;

		const interval = setInterval(fetchModelClass, 2500);

		return () => clearInterval(interval);
	});

	async function startPopulation(size: number) {
		populationActionPending = true;
		try {
			await apiFetch(`/api/pipelines/${pipelineId}/population/start`, {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ size })
			});
			if (size > 1) populationHasActiveClass = true;
			await refreshDetail();
		} finally {
			populationActionPending = false;
		}
	}

	async function skipPopulation() {
		populationActionPending = true;
		try {
			await apiFetch(`/api/pipelines/${pipelineId}/population/skip`, { method: 'POST' });
			await refreshDetail();
		} finally {
			populationActionPending = false;
		}
	}

	let deploymentActionPending = $state(false);

	async function exportDeployment(format: DeploymentFormat) {
		deploymentActionPending = true;
		try {
			const res = await apiFetch(`/api/pipelines/${pipelineId}/deployment/export`, {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ format })
			});
			actionError = res.ok ? '' : await apiErrorMessage(res, "Impossibile avviare l'export.");
			await refreshDetail();
		} finally {
			deploymentActionPending = false;
		}
	}

	let certificateDownloadPending = $state(false);

	async function downloadCertificate() {
		certificateDownloadPending = true;
		try {
			const res = await apiFetch(`/api/pipelines/${pipelineId}/deployment/certificate`);
			if (!res.ok) return;

			const disposition = res.headers.get('Content-Disposition') ?? '';
			const filename = disposition.match(/filename="?([^"]+)"?/)?.[1] ?? 'certificate.txt';

			const blob = await res.blob();
			const url = URL.createObjectURL(blob);
			const link = document.createElement('a');
			link.href = url;
			link.download = filename;
			link.click();
			URL.revokeObjectURL(url);
		} finally {
			certificateDownloadPending = false;
		}
	}

	async function retryMember(member: ClassMember) {
		try {
			const res = await apiFetch(
				`/api/pipelines/${pipelineId}/population/class/members/${member.id}/retry`,
				{ method: 'POST' }
			);
			const data = await res.json();
			if (res.ok) modelClass = data.modelClass;
		} catch {
			actionError = 'Impossibile riprovare la variante.';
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
			const res = await apiFetch(
				`/api/pipelines/${pipelineId}/population/class/members/${member.id}`,
				{ method: 'DELETE' }
			);
			const data = await res.json();
			if (res.ok) {
				modelClass = data.modelClass;
				if (modelClass?.mergeStatus === 'completed') await refreshDetail();
			}
		} catch {
			actionError = 'Impossibile eliminare la variante.';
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
			const res = await apiFetch(
				`/api/pipelines/${pipelineId}/phases/${selectedPhase.index}/job/pause`,
				{ method: 'POST' }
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
			const res = await apiFetch(
				`/api/pipelines/${pipelineId}/phases/${selectedPhase.index}/job/resume`,
				{ method: 'POST' }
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

		{#if actionError}
			<div class="action-error" role="alert">
				<span>⚠ {actionError}</span>
				<button
					type="button"
					class="action-error-close"
					aria-label="Chiudi"
					onclick={() => (actionError = '')}>✕</button
				>
			</div>
		{/if}

		{#if pipeline.taskProfile}
			<TaskProfilePanel
				pipelineId={pipelineId ?? ''}
				profile={pipeline.taskProfile}
				onSaved={(profile) => pipeline && (pipeline.taskProfile = profile)}
			/>
		{/if}

		<PipelineToolsPanel pipelineId={pipelineId ?? ''} />

		<StudentTrialPanel
			pipelineId={pipelineId ?? ''}
			gpuType={backend.info?.gpuType ?? 'GPU'}
			onStudentChanged={refreshDetail}
		/>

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
								onclick={() => goto(`/pipeline/${pipelineId}/phase/${selectedPhase.index}/settings`)}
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
							{#if currentJob?.startedAt}
								<div class="info-box">
									<div class="info-label">{m.pipeline_elapsed_time_label()}</div>
									<div class="info-value">{elapsedTimeLabel(elapsedSeconds)}</div>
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
									<button
										class="secondary-btn"
										type="button"
										disabled={certificateDownloadPending}
										onclick={downloadCertificate}
									>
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

	.action-error {
		display: flex;
		align-items: flex-start;
		justify-content: space-between;
		gap: 12px;
		margin-bottom: 16px;
		padding: 12px 16px;
		font-size: 14px;
		color: #b91c1c;
		background: #fef2f2;
		border: 1px solid #fecaca;
		border-radius: 10px;
	}

	.action-error-close {
		flex-shrink: 0;
		padding: 0 4px;
		font-size: 14px;
		color: #b91c1c;
		background: none;
		border: none;
		cursor: pointer;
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
