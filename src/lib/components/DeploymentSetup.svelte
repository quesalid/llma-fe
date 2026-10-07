<script lang="ts">
	import * as m from '$lib/paraglide/messages.js';
	import type { PipelinePhaseDetail, DeploymentFormat } from '$lib/domain/pipeline';
	import { PHASE_ORDER, pipelineSummaryMetrics } from '$lib/domain/pipeline';
	import { pipelinePhaseLabel, costLabel } from '$lib/domain/labels';

	let {
		pipelineName,
		phases,
		loading = false,
		onExport
	}: {
		pipelineName: string;
		phases: PipelinePhaseDetail[];
		loading?: boolean;
		onExport: (format: DeploymentFormat) => void;
	} = $props();

	let selectedFormat = $state<DeploymentFormat>('docker_container');

	// L'endpoint cloud richiede un backend cloud che non esiste ancora: il
	// backend lo rifiuterebbe (422), quindi non si può scegliere.
	const UNAVAILABLE_FORMATS: DeploymentFormat[] = ['cloud_endpoint'];

	// Le prime 8 fasi (tutte tranne il Deployment stesso) sono per forza risolte
	// se siamo arrivati fin qui — le mostriamo come completate.
	const completedPhaseTypes = PHASE_ORDER.filter((t) => t !== 'deployment');

	const { winRate, faithfulness, totalCost } = pipelineSummaryMetrics(phases);

	const formats: DeploymentFormat[] = ['cloud_endpoint', 'docker_container', 'weights_only'];
	function formatLabel(f: DeploymentFormat): string {
		switch (f) {
			case 'cloud_endpoint':
				return m.deployment_format_cloud_endpoint();
			case 'docker_container':
				return m.deployment_format_docker_container();
			case 'weights_only':
				return m.deployment_format_weights_only();
		}
	}
</script>

<div class="header">
	<span class="icon">☆</span>
	<div>
		<h2>{m.pipeline_completed_title()}</h2>
		<p class="subtitle">{m.pipeline_completed_subtitle({ name: pipelineName })}</p>
	</div>
</div>

<div class="chips">
	{#each completedPhaseTypes as phaseType}
		<span class="chip">✓ {pipelinePhaseLabel(phaseType)}</span>
	{/each}
</div>

<div class="metric-boxes">
	{#if winRate}
		<div class="metric-box">
			<div class="metric-box-label">{m.pipeline_win_rate_final_label()}</div>
			<div class="metric-box-value">{winRate}</div>
		</div>
	{/if}
	{#if faithfulness}
		<div class="metric-box">
			<div class="metric-box-label">{m.metric_faithfulness_rag()}</div>
			<div class="metric-box-value">{faithfulness}</div>
		</div>
	{/if}
	<div class="metric-box">
		<div class="metric-box-label">{m.pipeline_total_cost_label()}</div>
		<div class="metric-box-value">{costLabel(totalCost)}</div>
	</div>
</div>

<hr />

<p class="export-label">{m.pipeline_export_model_label()}</p>
<div class="format-row">
	{#each formats as format}
		{@const unavailable = UNAVAILABLE_FORMATS.includes(format)}
		<button
			class="format-option"
			class:selected={selectedFormat === format}
			type="button"
			disabled={unavailable}
			onclick={() => (selectedFormat = format)}
		>
			{formatLabel(format)}
			{#if unavailable}<span class="unavailable">({m.deployment_format_unavailable()})</span>{/if}
		</button>
	{/each}
</div>

<div class="actions">
	<button class="primary-btn" type="button" disabled={loading} onclick={() => onExport(selectedFormat)}>
		{m.pipeline_export_button()}
	</button>
</div>

<style>
	.header {
		display: flex;
		align-items: center;
		gap: 16px;
		margin-bottom: 20px;
	}

	.icon {
		width: 48px;
		height: 48px;
		border-radius: 50%;
		background: #e3f5ea;
		color: #1a7a4c;
		display: flex;
		align-items: center;
		justify-content: center;
		font-size: 20px;
		flex-shrink: 0;
	}

	h2 {
		margin: 0;
		font-size: 22px;
		font-weight: 700;
		color: #1f2328;
	}

	.subtitle {
		margin: 2px 0 0;
		font-size: 14px;
		color: #6b7280;
	}

	.chips {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
		margin-bottom: 20px;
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

	hr {
		border: none;
		border-top: 1px solid #e3ddd0;
		margin: 20px 0;
	}

	.export-label {
		margin: 0 0 10px;
		font-size: 14px;
		color: #6b7280;
	}

	.format-row {
		display: flex;
		gap: 12px;
		margin-bottom: 24px;
	}

	.format-option {
		flex: 1;
		padding: 14px;
		font-size: 14px;
		font-weight: 700;
		color: #1f2328;
		background: #ffffff;
		border: 1px solid #d9d3c4;
		border-radius: 10px;
		cursor: pointer;
	}

	.format-option.selected {
		border-color: #1e5c9c;
		border-width: 2px;
		background: #eaf1fb;
		color: #1e5c9c;
	}

	.format-option:disabled {
		opacity: 0.55;
		cursor: not-allowed;
	}

	.format-option .unavailable {
		display: block;
		margin-top: 2px;
		font-size: 12px;
		font-weight: 400;
		color: #6b7280;
	}

	.actions {
		display: flex;
		justify-content: flex-end;
	}

	.primary-btn {
		padding: 12px 22px;
		font-size: 14px;
		font-weight: 700;
		color: #ffffff;
		background: #1e5c9c;
		border: none;
		border-radius: 8px;
		cursor: pointer;
	}

	.primary-btn:hover:not(:disabled) {
		background: #184a7e;
	}

	.primary-btn:disabled {
		opacity: 0.6;
		cursor: not-allowed;
	}
</style>
