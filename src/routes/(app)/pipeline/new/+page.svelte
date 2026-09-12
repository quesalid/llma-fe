<script lang="ts">
	import { goto } from '$app/navigation';
	import { auth } from '$lib/stores/auth.svelte';
	import * as m from '$lib/paraglide/messages.js';
	import type { Criticality } from '$lib/domain/modelClass';
	import {
		AGENT_MODEL_TIERS,
		TEACHER_MODEL_OPTIONS,
		TEACHER_MODEL_DISPLAY_NAME,
		emptyDraft,
		type NewPipelineDraft,
		type WizardCorpusFile
	} from '$lib/domain/wizard';
	import { criticalityLabel, agentModelTierLabel, agentModelTierDescription, costLabel } from '$lib/domain/labels';

	const STEP_KEYS = ['domain', 'model', 'corpus', 'teacher', 'budget'] as const;
	const CRITICALITIES: Criticality[] = ['low', 'medium', 'high'];

	let draft = $state<NewPipelineDraft>(emptyDraft());
	let currentStep = $state(1);
	let creating = $state(false);
	let error = $state('');
	let corpusFiles = $state<WizardCorpusFile[]>([]);

	function stepLabel(key: (typeof STEP_KEYS)[number]): string {
		switch (key) {
			case 'domain':
				return m.wizard_step_domain();
			case 'model':
				return m.wizard_step_model();
			case 'corpus':
				return m.wizard_step_corpus();
			case 'teacher':
				return m.wizard_step_teacher();
			case 'budget':
				return m.wizard_step_budget();
		}
	}

	function canContinue(): boolean {
		if (currentStep === 1) return draft.name.trim().length > 0;
		if (currentStep === 4) return draft.teacherApiKey.trim().length > 0;
		return true;
	}

	function goNext() {
		error = '';
		if (!canContinue()) {
			error = currentStep === 1 ? m.wizard_error_name_required() : m.wizard_error_api_key_required();
			return;
		}
		if (currentStep < 5) currentStep += 1;
		else createPipeline();
	}

	function goBack() {
		error = '';
		if (currentStep > 1) currentStep -= 1;
		else goto('/');
	}

	function handleFileSelect(event: Event) {
		const input = event.target as HTMLInputElement;
		if (!input.files) return;

		for (const file of Array.from(input.files)) {
			const entry: WizardCorpusFile = { name: file.name, progressPercent: 0 };
			corpusFiles.push(entry);
			draft.corpusFileNames.push(file.name);

			// Simulazione client-side dell'upload: nessun backend reale dietro,
			// serve solo a dare un feedback visivo coerente col mockup.
			const interval = setInterval(() => {
				entry.progressPercent = Math.min(100, entry.progressPercent + Math.round(Math.random() * 25 + 10));
				if (entry.progressPercent >= 100) clearInterval(interval);
			}, 350);
		}

		input.value = '';
	}

	async function createPipeline() {
		creating = true;
		error = '';
		try {
			const res = await fetch('/api/pipelines', {
				method: 'POST',
				headers: {
					'Content-Type': 'application/json',
					Authorization: `Bearer ${auth.token}`
				},
				body: JSON.stringify({
					name: draft.name,
					description: draft.description,
					criticality: draft.criticality,
					modelTier: draft.modelTier,
					teacherModel: draft.teacherModel,
					budget: draft.budget
				})
			});

			if (!res.ok) {
				error = m.wizard_error_create_failed();
				return;
			}

			const detail = await res.json();
			goto(`/pipeline/${detail.id}`);
		} catch {
			error = m.wizard_error_create_failed();
		} finally {
			creating = false;
		}
	}
</script>

<div class="page">
	<div class="stepper">
		{#each STEP_KEYS as key, i}
			{@const stepNumber = i + 1}
			{@const isDone = stepNumber < currentStep}
			{@const isCurrent = stepNumber === currentStep}
			<div class="step">
				<span class="step-circle" class:done={isDone} class:current={isCurrent}>
					{isDone ? '✓' : stepNumber}
				</span>
				<span class="step-label" class:current={isCurrent}>{stepLabel(key)}</span>
			</div>
		{/each}
	</div>

	<div class="card">
		{#if currentStep === 1}
			<h2>{m.wizard_domain_title()}</h2>
			<p class="subtitle">{m.wizard_domain_subtitle()}</p>

			<label class="field-label" for="agent-name">{m.wizard_domain_name_label()}</label>
			<input
				id="agent-name"
				type="text"
				placeholder={m.wizard_domain_name_placeholder()}
				bind:value={draft.name}
			/>

			<label class="field-label" for="agent-description">{m.wizard_domain_description_label()}</label>
			<textarea
				id="agent-description"
				rows="3"
				placeholder={m.wizard_domain_description_placeholder()}
				bind:value={draft.description}
			></textarea>

			<span class="field-label">{m.wizard_domain_criticality_label()}</span>
			<div class="pill-row">
				{#each CRITICALITIES as level}
					<button
						class="pill"
						class:selected={draft.criticality === level}
						type="button"
						onclick={() => (draft.criticality = level)}
					>
						{criticalityLabel(level)}
					</button>
				{/each}
			</div>
		{:else if currentStep === 2}
			<h2>{m.wizard_model_title()}</h2>
			<p class="subtitle">{m.wizard_model_subtitle()}</p>

			<div class="tier-cards">
				{#each AGENT_MODEL_TIERS as tier}
					<button
						class="tier-card"
						class:selected={draft.modelTier === tier}
						type="button"
						onclick={() => (draft.modelTier = tier)}
					>
						<h3>{agentModelTierLabel(tier)}</h3>
						<p>{agentModelTierDescription(tier)}</p>
					</button>
				{/each}
			</div>
		{:else if currentStep === 3}
			<h2>{m.wizard_corpus_title()}</h2>
			<p class="subtitle">{m.wizard_corpus_subtitle()}</p>

			<label class="dropzone">
				<input type="file" multiple onchange={handleFileSelect} />
				↑ {m.wizard_corpus_dropzone()}
			</label>

			{#if corpusFiles.length > 0}
				<div class="file-list">
					{#each corpusFiles as file}
						<div class="file-row">
							<span>{file.name}</span>
							<span class="file-status">
								{#if file.progressPercent >= 100}
									✓ {m.wizard_corpus_uploaded()}
								{:else}
									… {file.progressPercent}%
								{/if}
							</span>
						</div>
					{/each}
				</div>
			{/if}
		{:else if currentStep === 4}
			<h2>{m.wizard_teacher_title()}</h2>
			<p class="subtitle">{m.wizard_teacher_subtitle()}</p>

			<label class="field-label" for="teacher-model">{m.wizard_teacher_model_label()}</label>
			<select id="teacher-model" bind:value={draft.teacherModel}>
				{#each TEACHER_MODEL_OPTIONS as option}
					<option value={option}>{TEACHER_MODEL_DISPLAY_NAME[option]}</option>
				{/each}
			</select>

			<label class="field-label" for="teacher-api-key">{m.wizard_teacher_api_key_label()}</label>
			<input
				id="teacher-api-key"
				type="password"
				placeholder={m.wizard_teacher_api_key_placeholder()}
				bind:value={draft.teacherApiKey}
			/>
			<p class="hint">{m.wizard_teacher_api_key_hint()}</p>
		{:else if currentStep === 5}
			<h2>{m.wizard_budget_title()}</h2>
			<p class="subtitle">{m.wizard_budget_subtitle()}</p>

			<label class="field-label" for="budget">{m.wizard_budget_label()}</label>
			<input id="budget" type="number" min="0" step="10" bind:value={draft.budget} />
			<p class="budget-preview">{costLabel(draft.budget)}</p>
		{/if}

		{#if error}
			<p class="error">{error}</p>
		{/if}

		<div class="actions">
			<button class="secondary-btn" type="button" onclick={goBack}>{m.wizard_back()}</button>
			<button class="primary-btn" type="button" disabled={creating} onclick={goNext}>
				{#if currentStep === 5}
					{creating ? m.wizard_creating() : m.wizard_create()}
				{:else}
					{m.wizard_continue()}
				{/if}
			</button>
		</div>
	</div>
</div>

<style>
	.page {
		width: 100%;
		max-width: 700px;
		margin: 0 auto;
	}

	.stepper {
		display: flex;
		justify-content: space-between;
		margin-bottom: 24px;
		padding: 0 8px;
	}

	.step {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 8px;
	}

	.step-circle {
		width: 36px;
		height: 36px;
		border-radius: 50%;
		display: flex;
		align-items: center;
		justify-content: center;
		font-size: 14px;
		font-weight: 700;
		color: #a39d8c;
		border: 1px solid #d9d3c4;
		background: #ffffff;
	}

	.step-circle.done {
		background: #1a7a4c;
		border-color: #1a7a4c;
		color: #ffffff;
	}

	.step-circle.current {
		background: #1e5c9c;
		border-color: #1e5c9c;
		color: #ffffff;
	}

	.step-label {
		font-size: 13px;
		color: #a39d8c;
	}

	.step-label.current {
		color: #1f2328;
		font-weight: 700;
	}

	.card {
		background: #ffffff;
		border: 1px solid #d9d3c4;
		border-radius: 16px;
		padding: 32px;
	}

	h2 {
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

	.field-label {
		display: block;
		margin: 0 0 6px;
		font-size: 14px;
		font-weight: 600;
		color: #1f2328;
	}

	input[type='text'],
	input[type='password'],
	input[type='number'],
	textarea,
	select {
		width: 100%;
		box-sizing: border-box;
		padding: 12px 14px;
		font-size: 15px;
		border: 1px solid #c9c3b4;
		border-radius: 8px;
		background: #ffffff;
		color: #1f2328;
		margin-bottom: 18px;
		font-family: inherit;
	}

	textarea {
		resize: vertical;
	}

	.pill-row {
		display: flex;
		gap: 10px;
		margin-bottom: 4px;
	}

	.pill {
		padding: 10px 18px;
		font-size: 14px;
		font-weight: 600;
		color: #1f2328;
		background: #ece7dc;
		border: 1px solid #d9d3c4;
		border-radius: 999px;
		cursor: pointer;
	}

	.pill.selected {
		background: #1e5c9c;
		border-color: #1e5c9c;
		color: #ffffff;
	}

	.tier-cards {
		display: flex;
		flex-direction: column;
		gap: 12px;
	}

	.tier-card {
		text-align: left;
		background: #ece7dc;
		border: 1px solid #d9d3c4;
		border-radius: 12px;
		padding: 16px 18px;
		cursor: pointer;
	}

	.tier-card.selected {
		border-color: #1e5c9c;
		border-width: 2px;
		background: #eaf1fb;
	}

	.tier-card h3 {
		margin: 0 0 4px;
		font-size: 15px;
		font-weight: 700;
		color: #1f2328;
	}

	.tier-card p {
		margin: 0;
		font-size: 13px;
		color: #6b7280;
		line-height: 1.5;
	}

	.dropzone {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 8px;
		border: 2px dashed #d9d3c4;
		border-radius: 12px;
		padding: 40px;
		font-size: 14px;
		color: #6b7280;
		cursor: pointer;
		margin-bottom: 16px;
	}

	.dropzone input {
		display: none;
	}

	.file-list {
		display: flex;
		flex-direction: column;
		gap: 10px;
	}

	.file-row {
		display: flex;
		justify-content: space-between;
		align-items: center;
		padding: 12px 16px;
		background: #ece7dc;
		border: 1px solid #d9d3c4;
		border-radius: 10px;
		font-size: 14px;
		color: #1f2328;
	}

	.file-status {
		color: #6b7280;
		font-size: 13px;
		white-space: nowrap;
	}

	.hint {
		margin: -12px 0 0;
		font-size: 13px;
		color: #6b7280;
	}

	.budget-preview {
		margin: 0;
		font-size: 22px;
		font-weight: 700;
		color: #1e5c9c;
	}

	.error {
		margin: 4px 0 0;
		font-size: 14px;
		color: #b91c1c;
	}

	.actions {
		display: flex;
		justify-content: space-between;
		margin-top: 28px;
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
		padding: 10px 22px;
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
