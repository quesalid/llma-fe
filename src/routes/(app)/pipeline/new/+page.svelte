<script lang="ts">
	import { goto } from '$app/navigation';
	import { apiErrorMessage, apiFetch } from '$lib/api/client';
	import * as m from '$lib/paraglide/messages.js';
	import type { Criticality } from '$lib/domain/modelClass';
	import {
		AGENT_MODEL_TIERS,
		TEACHER_MODEL_OPTIONS,
		TEACHER_MODEL_DISPLAY_NAME,
		emptyDraft,
		type AgentModelTier,
		type NewPipelineDraft,
		type StudentModelCatalog,
		type WizardCorpusFile
	} from '$lib/domain/wizard';
	import {
		criticalityLabel,
		agentModelTierLabel,
		agentModelTierDescription,
		computeUnavailableReasonLabel,
		costLabel,
		studentModelOptionLabel
	} from '$lib/domain/labels';
	import { TASK_PROFILE_LANGUAGES, TASK_PROFILE_LANGUAGE_NAMES, requestsFromText } from '$lib/domain/pipeline';

	const STEP_KEYS = ['domain', 'model', 'corpus', 'teacher', 'budget'] as const;
	const CRITICALITIES: Criticality[] = ['low', 'medium', 'high'];

	let draft = $state<NewPipelineDraft>(emptyDraft());
	let currentStep = $state(1);
	let creating = $state(false);
	let uploadingCorpus = $state(false);
	let error = $state('');
	let corpusFiles = $state<WizardCorpusFile[]>([]);
	// Handle reali dei File selezionati, in ordine parallelo a corpusFiles/corpusFileNames.
	// Tenuti fuori da $state: un File avvolto nel proxy reattivo di Svelte perde gli slot
	// interni e FormData.append() lo rifiuta ("parameter 2 is not of type 'Blob'").
	let selectedFiles: File[] = [];
	// Id della pipeline creata: valorizzato dopo la POST /api/pipelines. Se il
	// caricamento del corpus fallisce, un nuovo click su "Crea" riusa questo id
	// invece di creare una seconda pipeline duplicata.
	let createdPipelineId: string | null = null;

	// Catalogo dei modelli student per il passo 2. null finché non è
	// caricato; se il caricamento fallisce si prosegue senza scelta esplicita
	// e il backend usa il default del tier.
	let catalog = $state<StudentModelCatalog | null>(null);
	let catalogLoading = $state(true);
	let catalogFailed = $state(false);

	async function loadCatalog() {
		catalogLoading = true;
		catalogFailed = false;
		try {
			const res = await apiFetch('/api/student-models');
			if (!res.ok) {
				catalogFailed = true;
				return;
			}
			const data: StudentModelCatalog = await res.json();
			catalog = data;
			// Preselezione del default di ogni tier, senza toccare le scelte già fatte.
			for (const tier of AGENT_MODEL_TIERS) {
				const current = draft.agentModelByTier[tier];
				const stillAvailable = data.tiers[tier].options.some((o) => o.id === current);
				if (!stillAvailable) {
					const fallback = data.tiers[tier].default;
					if (fallback) draft.agentModelByTier[tier] = fallback;
					else delete draft.agentModelByTier[tier];
				}
			}
		} catch {
			catalogFailed = true;
		} finally {
			catalogLoading = false;
		}
	}

	loadCatalog();

	function selectedOption(tier: AgentModelTier) {
		return catalog?.tiers[tier].options.find((o) => o.id === draft.agentModelByTier[tier]) ?? null;
	}

	// Il tier scelto ha un modello? Se il catalogo non è stato caricato si
	// lascia decidere al backend (default del tier).
	function selectedTierHasModel(): boolean {
		if (!catalog) return catalogFailed;
		return Boolean(draft.agentModelByTier[draft.modelTier]);
	}

	function formatFileSize(bytes: number): string {
		if (bytes < 1024) return `${bytes} B`;
		if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
		return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
	}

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
		if (currentStep === 2) return selectedTierHasModel();
		if (currentStep === 4) return draft.teacherApiKey.trim().length > 0;
		return true;
	}

	function stepError(): string {
		if (currentStep === 1) return m.wizard_error_name_required();
		if (currentStep === 2) return m.wizard_error_model_required();
		return m.wizard_error_api_key_required();
	}

	function goNext() {
		error = '';
		if (!canContinue()) {
			error = stepError();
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
			selectedFiles.push(file);
			corpusFiles.push({ name: file.name, sizeBytes: file.size });
			draft.corpusFileNames.push(file.name);
		}

		input.value = '';
	}

	// Carica tutti i file selezionati in un'unica richiesta multipart. Nessun
	// header Content-Type esplicito: deve impostarlo il browser per includere il
	// boundary del multipart, cosa che non farebbe se lo forzassimo noi.
	async function uploadCorpus(pipelineId: string) {
		const formData = new FormData();
		for (const file of selectedFiles) formData.append('files', file);

		const res = await apiFetch(`/api/pipelines/${pipelineId}/corpus`, {
			method: 'POST',
			body: formData
		});
		if (!res.ok) throw new Error('corpus upload failed');
	}

	async function createPipeline() {
		error = '';

		if (!createdPipelineId) {
			creating = true;
			try {
				const res = await apiFetch('/api/pipelines', {
					method: 'POST',
					headers: { 'Content-Type': 'application/json' },
					body: JSON.stringify({
						name: draft.name,
						description: draft.description,
						criticality: draft.criticality,
						modelTier: draft.modelTier,
						// Assente se il catalogo non è stato caricato: default del tier.
						agentModel: catalog ? draft.agentModelByTier[draft.modelTier] : undefined,
						teacherModel: draft.teacherModel,
						teacherApiKey: draft.teacherApiKey,
						budget: draft.budget,
						taskProfile: {
							purpose: draft.description,
							audience: draft.audience,
							language: draft.language,
							exampleRequests: requestsFromText(draft.exampleRequestsText)
						}
					})
				});

				if (!res.ok) {
					// Es. 422: il modello scelto non è più nel catalogo.
					error = await apiErrorMessage(res, m.wizard_error_create_failed());
					return;
				}

				const detail = await res.json();
				createdPipelineId = detail.id;
			} catch {
				error = m.wizard_error_create_failed();
				return;
			} finally {
				creating = false;
			}
		}

		const pipelineId = createdPipelineId;
		if (!pipelineId) return; // non deve succedere: il blocco sopra lo valorizza o esce prima

		if (selectedFiles.length > 0) {
			uploadingCorpus = true;
			try {
				await uploadCorpus(pipelineId);
			} catch {
				error = m.wizard_error_corpus_upload_failed();
				return;
			} finally {
				uploadingCorpus = false;
			}
		}

		goto(`/pipeline/${pipelineId}`);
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

			<label class="field-label" for="agent-audience">{m.task_profile_audience_label()}</label>
			<input
				id="agent-audience"
				type="text"
				placeholder={m.task_profile_audience_placeholder()}
				bind:value={draft.audience}
			/>

			<label class="field-label" for="agent-language">{m.task_profile_language_label()}</label>
			<select id="agent-language" bind:value={draft.language}>
				{#each TASK_PROFILE_LANGUAGES as code}
					<option value={code}>{TASK_PROFILE_LANGUAGE_NAMES[code]}</option>
				{/each}
			</select>

			<label class="field-label" for="agent-requests">{m.task_profile_requests_label()}</label>
			<textarea
				id="agent-requests"
				rows="3"
				placeholder={m.task_profile_requests_placeholder()}
				bind:value={draft.exampleRequestsText}
			></textarea>
			<p class="hint">{m.task_profile_requests_hint()}</p>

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

			{#if catalogLoading}
				<p class="hint catalog-status">{m.wizard_model_loading()}</p>
			{:else if catalogFailed}
				<p class="hint catalog-status">{m.wizard_model_load_failed()}</p>
			{:else if catalog?.syncing && AGENT_MODEL_TIERS.every((t) => catalog?.tiers[t].options.length === 0)}
				<p class="hint catalog-status">
					{m.wizard_model_catalog_syncing()}
					<button class="link-btn" type="button" onclick={loadCatalog}>{m.wizard_model_reload()}</button>
				</p>
			{/if}

			<div class="tier-cards">
				{#each AGENT_MODEL_TIERS as tier}
					{@const tierCatalog = catalog?.tiers[tier]}
					{@const option = selectedOption(tier)}
					<div class="tier-card" class:selected={draft.modelTier === tier}>
						<button class="tier-choose" type="button" onclick={() => (draft.modelTier = tier)}>
							<h3>{agentModelTierLabel(tier)}</h3>
							<p>{agentModelTierDescription(tier)}</p>
						</button>

						{#if tierCatalog && tierCatalog.options.length > 0}
							<label class="model-label" for="student-model-{tier}">{m.wizard_model_student_label()}</label>
							<select
								id="student-model-{tier}"
								bind:value={draft.agentModelByTier[tier]}
								onchange={() => (draft.modelTier = tier)}
								onfocus={() => (draft.modelTier = tier)}
							>
								{#each tierCatalog.options as candidate (candidate.id)}
									<option value={candidate.id}>
										{studentModelOptionLabel(candidate, candidate.id === tierCatalog.default)}
									</option>
								{/each}
							</select>
							{#if option}
								<div class="model-facts">
									{#if option.license}
										<span class="fact">{m.wizard_model_license({ license: option.license })}</span>
									{/if}
									{#if option.localAvailable}
										<span class="fact local">✓ {m.wizard_model_runs_locally()}</span>
									{:else}
										<span class="fact cloud">
											☁ {m.wizard_model_cloud_only()}{#if option.localUnavailableReason}:
												{computeUnavailableReasonLabel(option.localUnavailableReason)}{/if}
										</span>
									{/if}
								</div>
							{/if}
						{:else if tierCatalog}
							<p class="tier-empty">{m.wizard_model_tier_empty()}</p>
						{/if}
					</div>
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
							<span class="file-status">{formatFileSize(file.sizeBytes)}</span>
						</div>
					{/each}
				</div>
				<p class="hint">{m.wizard_corpus_upload_hint()}</p>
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
			<button class="primary-btn" type="button" disabled={creating || uploadingCorpus} onclick={goNext}>
				{#if currentStep === 5}
					{#if creating}
						{m.wizard_creating()}
					{:else if uploadingCorpus}
						{m.wizard_uploading_corpus()}
					{:else}
						{m.wizard_create()}
					{/if}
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
	}

	.tier-choose {
		display: block;
		width: 100%;
		padding: 0;
		text-align: left;
		background: none;
		border: none;
		cursor: pointer;
		font: inherit;
	}

	.model-label {
		display: block;
		margin: 14px 0 6px;
		font-size: 13px;
		font-weight: 600;
		color: #1f2328;
	}

	.tier-card select {
		margin-bottom: 8px;
		padding: 8px 10px;
		font-size: 14px;
	}

	.model-facts {
		display: flex;
		flex-wrap: wrap;
		gap: 6px 14px;
		font-size: 12px;
		color: #6b7280;
	}

	.fact.local {
		color: #1a7a4c;
	}

	.fact.cloud {
		color: #9a5b00;
	}

	.tier-empty {
		margin: 12px 0 0;
		font-size: 13px;
		color: #b91c1c;
	}

	.catalog-status {
		margin: -8px 0 16px;
	}

	.link-btn {
		padding: 0;
		margin-left: 6px;
		font: inherit;
		color: #1e5c9c;
		background: none;
		border: none;
		text-decoration: underline;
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
