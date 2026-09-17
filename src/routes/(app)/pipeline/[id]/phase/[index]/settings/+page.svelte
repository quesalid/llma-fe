<script lang="ts">
	import { page } from '$app/state';
	import { goto } from '$app/navigation';
	import { auth } from '$lib/stores/auth.svelte';
	import * as m from '$lib/paraglide/messages.js';
	import type { PipelineDetail, PipelinePhaseDetail } from '$lib/domain/pipeline';
	import { PHASE_PARAM_SCHEMA } from '$lib/domain/pipeline';
	import {
		phaseNumberLabel,
		phaseTitleLabel,
		paramDescription,
		paramOptionLabel,
		paramRangeHint
	} from '$lib/domain/labels';

	const pipelineId = page.params.id;
	const phaseIndex = Number(page.params.index);

	let pipeline = $state<PipelineDetail | null>(null);
	let phase = $state<PipelinePhaseDetail | null>(null);
	let draft = $state<Record<string, string | number>>({});
	let paramDefs = $derived(phase ? PHASE_PARAM_SCHEMA[phase.phaseType] : []);
	let makeDefault = $state(false);
	let loading = $state(true);
	let saving = $state(false);
	let error = $state('');

	async function load() {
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
			pipeline = await res.json();
			phase = pipeline?.phases[phaseIndex] ?? null;
			draft = phase ? { ...phase.phaseConfig } : {};
		} catch {
			error = 'Impossibile caricare la pipeline.';
		} finally {
			loading = false;
		}
	}

	load();

	function updateField(key: string, raw: string, isNumber: boolean) {
		draft[key] = isNumber ? Number(raw) : raw;
	}

	function back() {
		goto(`/pipeline/${pipelineId}`);
	}

	async function save() {
		if (!phase) return;
		saving = true;
		error = '';
		try {
			const res = await fetch(`/api/pipelines/${pipelineId}/phases/${phaseIndex}/config`, {
				method: 'POST',
				headers: {
					'Content-Type': 'application/json',
					Authorization: `Bearer ${auth.token}`
				},
				body: JSON.stringify({ config: draft, makeDefault })
			});
			if (!res.ok) {
				error = 'Impossibile salvare le impostazioni.';
				return;
			}
			back();
		} catch {
			error = 'Impossibile salvare le impostazioni.';
		} finally {
			saving = false;
		}
	}
</script>

<div class="page">
	<button class="back-btn" type="button" onclick={back}>← {m.pipeline_settings_back()}</button>

	{#if loading}
		<p class="status-text">{m.review_loading()}</p>
	{:else if error}
		<p class="status-text error">{error}</p>
	{:else if phase}
		<div class="card">
			<h1>{m.pipeline_settings_page_title()}</h1>
			<p class="subtitle">
				{pipeline?.name} — {phaseNumberLabel(phase.index)} · {phaseTitleLabel(phase.phaseType)}
			</p>

			{#if phase.configLocked}
				<div class="locked-notice">🔒 {m.pipeline_settings_locked_hint()}</div>
			{/if}

			<div class="fields">
				{#each paramDefs as def}
					<div class="field">
						<label for={def.key}>{def.key}</label>
						{#if paramDescription(phase.phaseType, def.key)}
							<p class="field-description">{paramDescription(phase.phaseType, def.key)}</p>
						{/if}

						{#if def.type === 'select'}
							<select
								id={def.key}
								value={draft[def.key]}
								disabled={phase.configLocked}
								onchange={(e) => (draft[def.key] = (e.target as HTMLSelectElement).value)}
							>
								{#each def.options ?? [] as option}
									<option value={option}>{paramOptionLabel(phase.phaseType, def.key, option)}</option>
								{/each}
							</select>
						{:else}
							<input
								id={def.key}
								type={def.type === 'number' ? 'number' : 'text'}
								min={def.min}
								max={def.max}
								step={def.step ?? (def.type === 'number' ? 'any' : undefined)}
								value={draft[def.key]}
								disabled={phase.configLocked}
								oninput={(e) =>
									updateField(def.key, (e.target as HTMLInputElement).value, def.type === 'number')}
							/>
							{#if paramRangeHint(def)}
								<p class="field-range">{paramRangeHint(def)}</p>
							{/if}
						{/if}
					</div>
				{/each}
			</div>

			{#if !phase.configLocked}
				<label class="checkbox-row">
					<input type="checkbox" bind:checked={makeDefault} />
					{m.pipeline_settings_make_default_label()}
				</label>
			{/if}

			<div class="actions">
				<button class="secondary-btn" type="button" onclick={back}>
					{m.pipeline_settings_cancel()}
				</button>
				{#if !phase.configLocked}
					<button class="primary-btn" type="button" disabled={saving} onclick={save}>
						{m.pipeline_settings_save()}
					</button>
				{/if}
			</div>
		</div>
	{/if}
</div>

<style>
	.page {
		width: 100%;
		max-width: 600px;
		margin: 0 auto;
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

	.card {
		background: #ffffff;
		border: 1px solid #d9d3c4;
		border-radius: 16px;
		padding: 32px;
	}

	h1 {
		margin: 0 0 4px;
		font-size: 22px;
		font-weight: 700;
		color: #1f2328;
	}

	.subtitle {
		margin: 0 0 20px;
		font-size: 14px;
		color: #6b7280;
	}

	.locked-notice {
		background: #f6e3c4;
		color: #8a5a1f;
		font-size: 13px;
		border-radius: 10px;
		padding: 12px 16px;
		margin-bottom: 20px;
	}

	.fields {
		display: flex;
		flex-direction: column;
		gap: 14px;
		margin-bottom: 20px;
	}

	.field label {
		display: block;
		margin-bottom: 4px;
		font-size: 13px;
		color: #6b7280;
		font-family: monospace;
	}

	.field-description {
		margin: 0 0 8px;
		font-size: 13px;
		color: #6b7280;
		line-height: 1.5;
	}

	.field-range {
		margin: 6px 0 0;
		font-size: 12px;
		color: #a39d8c;
	}

	.field input,
	.field select {
		width: 100%;
		box-sizing: border-box;
		padding: 10px 12px;
		font-size: 14px;
		border: 1px solid #c9c3b4;
		border-radius: 8px;
		font-family: inherit;
		background: #ffffff;
	}

	.field input:disabled,
	.field select:disabled {
		background: #ece7dc;
		color: #6b7280;
	}

	.checkbox-row {
		display: flex;
		align-items: center;
		gap: 10px;
		font-size: 14px;
		color: #1f2328;
		margin-bottom: 24px;
		cursor: pointer;
	}

	.actions {
		display: flex;
		justify-content: flex-end;
		gap: 10px;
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

	.primary-btn:disabled {
		opacity: 0.6;
		cursor: not-allowed;
	}
</style>
