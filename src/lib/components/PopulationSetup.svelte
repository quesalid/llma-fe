<script lang="ts">
	import * as m from '$lib/paraglide/messages.js';
	import type { Criticality } from '$lib/domain/modelClass';
	import { recommendedClassSize } from '$lib/domain/modelClass';
	import { phaseNumberLabel, phaseTitleLabel, populationStartButtonLabel, costLabel } from '$lib/domain/labels';

	let {
		phaseIndex,
		criticality,
		costSoFar,
		loading = false,
		onSkip,
		onStart
	}: {
		phaseIndex: number;
		criticality: Criticality;
		costSoFar: number; // somma di cloudCostIncurred delle fasi precedenti, in EUR
		loading?: boolean;
		onSkip: () => void;
		onStart: (size: number) => void;
	} = $props();

	const recommended = recommendedClassSize(criticality);
	let n = $state(recommended);
	let estimatedCost = $derived(costSoFar * n);

	function decrease() {
		if (n > 1) n -= 1;
	}
	function increase() {
		n += 1;
	}
</script>

<h2>{phaseNumberLabel(phaseIndex)} · {phaseTitleLabel('population')}</h2>
<p class="subtitle">{m.population_setup_description()}</p>

{#if recommended > 1}
	<div class="recommend-banner">
		<p class="recommend-title">✓ {m.population_recommended_badge()}</p>
		<p class="recommend-reason">
			{criticality === 'high'
				? m.population_recommended_reason_high()
				: m.population_recommended_reason_medium()}
		</p>
	</div>
{/if}

<div class="stepper-row">
	<div>
		<div class="stepper-label">{m.population_variant_count_label()}</div>
		<div class="stepper-hint">{m.population_variant_count_hint()}</div>
	</div>
	<div class="stepper-control">
		<button
			class="stepper-btn"
			type="button"
			aria-label={m.population_decrease_aria()}
			disabled={n <= 1}
			onclick={decrease}
		>
			−
		</button>
		<span class="stepper-value">{n}</span>
		<button
			class="stepper-btn"
			type="button"
			aria-label={m.population_increase_aria()}
			onclick={increase}
		>
			+
		</button>
	</div>
</div>

{#if n > 1}
	{#if costSoFar > 0}
		<p class="cost-note">
			{m.population_cost_estimate_prefix()} <strong>{costLabel(estimatedCost)}</strong>
			{m.population_cost_estimate_suffix()}
		</p>
	{:else}
		<p class="cost-note">{m.population_cost_estimate({ n })}</p>
	{/if}
	<p class="cost-note">{m.population_cost_detail_note()}</p>
{/if}

<div class="actions">
	<button class="secondary-btn" type="button" disabled={loading} onclick={onSkip}>
		{m.population_skip_button()}
	</button>
	<button class="primary-btn" type="button" disabled={loading} onclick={() => onStart(n)}>
		{populationStartButtonLabel(n)}
	</button>
</div>

<style>
	h2 {
		margin: 0 0 4px;
		font-size: 20px;
		font-weight: 700;
		color: #1f2328;
	}

	.subtitle {
		margin: 0 0 20px;
		font-size: 14px;
		color: #6b7280;
		line-height: 1.5;
	}

	.recommend-banner {
		background: #e3f5ea;
		border-radius: 12px;
		padding: 16px 18px;
		margin-bottom: 20px;
	}

	.recommend-title {
		margin: 0 0 4px;
		font-size: 15px;
		font-weight: 700;
		color: #1a7a4c;
	}

	.recommend-reason {
		margin: 0;
		font-size: 13px;
		color: #2f7a52;
		line-height: 1.5;
	}

	.stepper-row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		background: #ece7dc;
		border: 1px solid #d9d3c4;
		border-radius: 12px;
		padding: 18px 20px;
		margin-bottom: 16px;
	}

	.stepper-label {
		font-size: 15px;
		font-weight: 600;
		color: #1f2328;
	}

	.stepper-hint {
		font-size: 13px;
		color: #6b7280;
		margin-top: 2px;
	}

	.stepper-control {
		display: flex;
		align-items: center;
		gap: 18px;
	}

	.stepper-btn {
		width: 36px;
		height: 36px;
		border-radius: 50%;
		border: 1px solid #d9d3c4;
		background: #ffffff;
		font-size: 18px;
		color: #1f2328;
		cursor: pointer;
	}

	.stepper-btn:disabled {
		opacity: 0.4;
		cursor: not-allowed;
	}

	.stepper-value {
		font-size: 22px;
		font-weight: 700;
		color: #1f2328;
		min-width: 24px;
		text-align: center;
	}

	.cost-note {
		margin: 0 0 4px;
		font-size: 14px;
		color: #6b7280;
	}

	.cost-note strong {
		color: #1f2328;
		font-weight: 700;
	}

	.actions {
		display: flex;
		justify-content: flex-end;
		gap: 10px;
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
		padding: 10px 20px;
		font-size: 14px;
		font-weight: 700;
		color: #ffffff;
		background: #1e5c9c;
		border: none;
		border-radius: 8px;
		cursor: pointer;
	}

	.primary-btn:disabled,
	.secondary-btn:disabled {
		opacity: 0.6;
		cursor: not-allowed;
	}
</style>
