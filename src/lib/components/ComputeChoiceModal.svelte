<script lang="ts">
	import * as m from '$lib/paraglide/messages.js';
	import type { ComputeEstimate, ComputeLocation } from '$lib/domain/pipeline';
	import { computeDurationLabel, computeUnavailableReasonLabel, costLabel } from '$lib/domain/labels';

	let {
		phaseLabel,
		estimate,
		gpuType,
		onConfirm,
		onCancel
	}: {
		phaseLabel: string;
		estimate: ComputeEstimate;
		gpuType: string;
		onConfirm: (location: ComputeLocation) => void;
		onCancel: () => void;
	} = $props();

	// Un backend che non calcola la disponibilità del cloud (es. i mock) lo
	// considera sempre disponibile.
	let cloudAvailable = $derived(estimate.cloudAvailable ?? true);

	// Motivo tradotto dell'indisponibilità; senza motivo dal backend si ricade
	// sul vecchio messaggio "nessuna GPU".
	let localUnavailableText = $derived(
		estimate.localUnavailableReason
			? computeUnavailableReasonLabel(estimate.localUnavailableReason)
			: m.compute_option_local_no_gpu()
	);
	// Per il cloud il motivo del backend è più preciso dell'etichetta generica
	// del codice (es. quali variabili mancano, budget insufficiente).
	let cloudUnavailableText = $derived(
		estimate.cloudUnavailableReason
			? estimate.cloudUnavailableReason.message ||
					computeUnavailableReasonLabel(estimate.cloudUnavailableReason)
			: m.compute_reason_backend_not_available()
	);
	let cloudGpuType = $derived(estimate.cloudGpu ?? gpuType);

	// Consigliato = l'opzione più veloce tra quelle disponibili (a parità, il
	// cloud); null se nessuna delle due può eseguire la fase.
	function recommendedLocation(): ComputeLocation | null {
		if (!estimate.localAvailable) return cloudAvailable ? 'cloud' : null;
		if (!cloudAvailable) return 'local';
		return estimate.localEstimatedMinutes < estimate.cloudEstimatedMinutes ? 'local' : 'cloud';
	}

	let recommended = $derived(recommendedLocation());

	// Se una sola opzione è disponibile è già selezionata e l'altra non si può
	// scegliere; altrimenti si parte pre-selezionati sull'opzione consigliata.
	let selected = $state<ComputeLocation | null>(recommendedLocation());
</script>

<div class="overlay" role="presentation" onclick={onCancel}>
	<div
		class="modal"
		role="dialog"
		aria-modal="true"
		aria-label={m.compute_modal_title()}
		onclick={(e) => e.stopPropagation()}
	>
		<h2>⚡ {m.compute_modal_title()}</h2>
		<p class="subtitle">{m.compute_modal_subtitle({ phaseLabel })}</p>

		<div class="options">
			<button
				class="option"
				class:selected={selected === 'local'}
				class:disabled={!estimate.localAvailable}
				type="button"
				disabled={!estimate.localAvailable}
				onclick={() => (selected = 'local')}
			>
				{#if recommended === 'local'}
					<span class="badge">{m.compute_recommended_badge()}</span>
				{/if}
				<h3>{m.compute_option_local_title()}</h3>
				{#if estimate.localAvailable}
					<p class="option-subtitle">{m.compute_option_local_subtitle()}</p>
					<p class="option-duration">{computeDurationLabel(estimate.localEstimatedMinutes)}</p>
					<p class="option-cost">{m.compute_option_local_no_cost()}</p>
				{:else}
					<p class="option-subtitle unavailable">{localUnavailableText}</p>
				{/if}
			</button>

			<button
				class="option cloud"
				class:selected={selected === 'cloud'}
				class:disabled={!cloudAvailable}
				type="button"
				disabled={!cloudAvailable}
				onclick={() => (selected = 'cloud')}
			>
				{#if recommended === 'cloud'}
					<span class="badge">{m.compute_recommended_badge()}</span>
				{/if}
				<h3>☁ {m.compute_option_cloud_title()}</h3>
				{#if cloudAvailable}
					<p class="option-subtitle">{m.compute_option_cloud_subtitle({ gpuType: cloudGpuType })}</p>
					<p class="option-duration cloud-duration">
						{computeDurationLabel(estimate.cloudEstimatedMinutes)}
					</p>
					<p class="option-cost">
						{m.compute_cost_estimate_prefix()}
						<strong>{costLabel(estimate.cloudCostEstimate)}</strong>
						{m.compute_cost_estimate_suffix()}
					</p>
				{:else}
					<p class="option-subtitle unavailable">{cloudUnavailableText}</p>
				{/if}
			</button>
		</div>

		{#if !estimate.localAvailable && !cloudAvailable}
			<div class="notice">⚠ {m.compute_no_option_notice()}</div>
		{:else if !estimate.localAvailable}
			<div class="notice">⚠ {m.compute_forced_cloud_notice()}</div>
		{:else if cloudAvailable}
			<div class="notice">ℹ {m.compute_cost_notice()}</div>
		{/if}

		<div class="actions">
			<button class="cancel-btn" type="button" onclick={onCancel}>{m.dialog_cancel()}</button>
			{#if selected}
				{@const location = selected}
				<button class="confirm-btn" type="button" onclick={() => onConfirm(location)}>
					{location === 'local' ? m.compute_confirm_local() : m.compute_confirm_cloud()}
				</button>
			{/if}
		</div>
	</div>
</div>

<style>
	.overlay {
		position: fixed;
		inset: 0;
		background: rgba(0, 0, 0, 0.4);
		display: flex;
		align-items: center;
		justify-content: center;
		padding: 24px;
		z-index: 200;
	}

	.modal {
		width: 100%;
		max-width: 760px;
		background: #ffffff;
		border-radius: 20px;
		padding: 32px;
	}

	h2 {
		margin: 0 0 8px;
		font-size: 22px;
		font-weight: 700;
		color: #1f2328;
	}

	.subtitle {
		margin: 0 0 24px;
		font-size: 14px;
		color: #6b7280;
	}

	.options {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 16px;
		margin-bottom: 20px;
	}

	.option {
		position: relative;
		text-align: left;
		background: #ffffff;
		border: 1px solid #d9d3c4;
		border-radius: 14px;
		padding: 20px;
		cursor: pointer;
		display: flex;
		flex-direction: column;
		gap: 4px;
	}

	.option.cloud {
		background: #eaf1fb;
		border-color: #cfe0f5;
	}

	.option.selected {
		border-color: #1e5c9c;
		border-width: 2px;
	}

	.option.disabled {
		opacity: 0.6;
		cursor: not-allowed;
	}

	.badge {
		position: absolute;
		top: -12px;
		left: 16px;
		background: #1e5c9c;
		color: #ffffff;
		font-size: 12px;
		font-weight: 700;
		padding: 4px 12px;
		border-radius: 999px;
	}

	h3 {
		margin: 4px 0 2px;
		font-size: 16px;
		font-weight: 700;
		color: #1f2328;
	}

	.option-subtitle {
		margin: 0 0 12px;
		font-size: 13px;
		color: #6b7280;
	}

	.option-subtitle.unavailable {
		color: #b91c1c;
		margin-bottom: 0;
	}

	.option-duration {
		margin: 0;
		font-size: 26px;
		font-weight: 700;
		color: #1f2328;
	}

	.option-duration.cloud-duration {
		color: #1e5c9c;
	}

	.option-cost {
		margin: 2px 0 0;
		font-size: 13px;
		color: #6b7280;
	}

	.option-cost strong {
		color: #1f2328;
		font-weight: 700;
	}

	.notice {
		display: flex;
		gap: 8px;
		font-size: 13px;
		color: #6b7280;
		background: #ece7dc;
		border: 1px solid #d9d3c4;
		border-radius: 10px;
		padding: 12px 16px;
		margin-bottom: 20px;
	}

	.actions {
		display: flex;
		justify-content: flex-end;
		gap: 10px;
	}

	.cancel-btn {
		padding: 10px 18px;
		font-size: 14px;
		font-weight: 600;
		color: #1f2328;
		background: #ffffff;
		border: 1px solid #d9d3c4;
		border-radius: 8px;
		cursor: pointer;
	}

	.confirm-btn {
		padding: 10px 20px;
		font-size: 14px;
		font-weight: 700;
		color: #ffffff;
		background: #1e5c9c;
		border: none;
		border-radius: 8px;
		cursor: pointer;
	}

	.confirm-btn:hover {
		background: #184a7e;
	}
</style>
