<script lang="ts">
	import { page } from '$app/state';
	import { goto } from '$app/navigation';
	import { auth } from '$lib/stores/auth.svelte';
	import * as m from '$lib/paraglide/messages.js';
	import type { PipelineDetail, PipelinePhaseDetail } from '$lib/domain/pipeline';
	import {
		phaseIndexLabel,
		phaseNumberLabel,
		pipelineStatusLabel,
		estimatedTimeLabel,
		thresholdStatusLabel,
		phaseResultTitle,
		phaseResultMessage
	} from '$lib/domain/labels';
	import { pipelineStatusColor, thresholdStatusColor, thresholdStatusTextColor } from '$lib/domain/colors';
	import ConfirmDialog from '$lib/components/ConfirmDialog.svelte';

	const pipelineId = page.params.id;

	let pipeline = $state<PipelineDetail | null>(null);
	let loading = $state(true);
	let error = $state('');
	let selectedIndex = $state(0);
	let rerunTarget = $state<PipelinePhaseDetail | null>(null);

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

	loadDetail();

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

	async function confirmRerun() {
		if (!rerunTarget || !pipeline) return;
		const index = rerunTarget.index;
		rerunTarget = null;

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

	async function advancePhase(phase: PipelinePhaseDetail) {
		if (!pipeline) return;
		try {
			const res = await fetch(`/api/pipelines/${pipelineId}/phases/${phase.index}/advance`, {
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

	let selectedPhase = $derived(pipeline?.phases[selectedIndex] ?? null);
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
					{#if selectedPhase.status === 'in_progress'}
						<h2>{phaseNumberLabel(selectedPhase.index)} · {selectedPhase.title}</h2>
						{#if selectedPhase.description}
							<p class="subtitle">{selectedPhase.description}</p>
						{/if}

						<div class="progress-header">
							<span>{pipelineStatusLabel(selectedPhase.status)}</span>
							<span class="progress-percent">{selectedPhase.progressPercent ?? 0}%</span>
						</div>
						<div class="progress-track">
							<div class="progress-fill" style="width:{selectedPhase.progressPercent ?? 0}%"></div>
						</div>

						<div class="info-boxes">
							{#if selectedPhase.backend}
								<div class="info-box">
									<div class="info-label">{m.pipeline_backend_label()}</div>
									<div class="info-value">{selectedPhase.backend}</div>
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
							<button class="secondary-btn" type="button">{m.pipeline_interrupt()}</button>
						</div>
					{:else}
						<div class="result-header">
							<span class="result-icon" style="background:{pipelineStatusColor(selectedPhase.status)}">
								{phaseIcon(selectedPhase)}
							</span>
							<div>
								<h2>{phaseResultTitle(selectedPhase.status)}</h2>
								<p class="subtitle">
									{phaseNumberLabel(selectedPhase.index)} · {selectedPhase.title}
								</p>
							</div>
						</div>

						<p class="result-message">{phaseResultMessage(selectedPhase.status)}</p>

						{#if selectedPhase.metrics && selectedPhase.metrics.length > 0}
							<p class="details-label">▾ {m.pipeline_details_label()}</p>
							<div class="metrics">
								{#each selectedPhase.metrics as metric}
									<div class="metric-row">
										<span class="metric-label">{metric.label}</span>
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

						<div class="actions right">
							<button class="secondary-btn" type="button" onclick={() => requestRerun(selectedPhase)}>
								{m.pipeline_rerun_phase()}
							</button>
							{#if selectedPhase.status === 'gate_passed'}
								<button class="primary-btn" type="button" onclick={() => advancePhase(selectedPhase)}>
									{m.pipeline_proceed()}
								</button>
							{/if}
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
		message={m.pipeline_rerun_confirm_message({ phaseTitle: rerunTarget.title })}
		confirmLabel={m.pipeline_rerun_confirm_button()}
		danger
		onConfirm={confirmRerun}
		onCancel={() => (rerunTarget = null)}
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

	.actions.right {
		justify-content: flex-end;
		margin-top: 24px;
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
