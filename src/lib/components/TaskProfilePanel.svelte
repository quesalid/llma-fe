<script lang="ts">
	import * as m from '$lib/paraglide/messages.js';
	import { apiErrorMessage, apiFetch } from '$lib/api/client';
	import {
		TASK_PROFILE_LANGUAGES,
		TASK_PROFILE_LANGUAGE_NAMES,
		requestsFromText,
		type TaskProfile
	} from '$lib/domain/pipeline';

	// Profilo del compito (backend lib/task_profile.py): le fasi lo leggono
	// quando partono, quindi una modifica vale per i run successivi.
	let {
		pipelineId,
		profile,
		onSaved
	}: { pipelineId: string; profile: TaskProfile; onSaved: (profile: TaskProfile) => void } = $props();

	let editing = $state(false);
	let saving = $state(false);
	let error = $state('');
	let purpose = $state('');
	let audience = $state('');
	let language = $state('it');
	let requestsText = $state('');

	function startEditing() {
		purpose = profile.purpose;
		audience = profile.audience;
		language = profile.language;
		requestsText = profile.exampleRequests.join('\n');
		error = '';
		editing = true;
	}

	async function save() {
		saving = true;
		error = '';
		try {
			const res = await apiFetch(`/api/pipelines/${pipelineId}/task-profile`, {
				method: 'PUT',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ purpose, audience, language, exampleRequests: requestsFromText(requestsText) })
			});
			if (!res.ok) {
				error = await apiErrorMessage(res, m.task_profile_error_save());
				return;
			}
			onSaved(await res.json());
			editing = false;
		} catch {
			error = m.task_profile_error_save();
		} finally {
			saving = false;
		}
	}
</script>

<section class="profile" aria-labelledby="profile-title">
	<div class="head">
		<h2 id="profile-title">{m.task_profile_title()}</h2>
		{#if !editing}
			<button type="button" class="link-btn" onclick={startEditing}>{m.task_profile_edit()}</button>
		{/if}
	</div>
	<p class="note">{m.task_profile_intro()}</p>

	{#if editing}
		<label class="field-label" for="tp-purpose">{m.task_profile_purpose_label()}</label>
		<textarea id="tp-purpose" rows="2" placeholder={m.task_profile_purpose_placeholder()} bind:value={purpose}
		></textarea>

		<label class="field-label" for="tp-audience">{m.task_profile_audience_label()}</label>
		<input id="tp-audience" type="text" placeholder={m.task_profile_audience_placeholder()} bind:value={audience} />

		<label class="field-label" for="tp-language">{m.task_profile_language_label()}</label>
		<select id="tp-language" bind:value={language}>
			{#each TASK_PROFILE_LANGUAGES as code}
				<option value={code}>{TASK_PROFILE_LANGUAGE_NAMES[code]}</option>
			{/each}
		</select>

		<label class="field-label" for="tp-requests">{m.task_profile_requests_label()}</label>
		<textarea
			id="tp-requests"
			rows="4"
			placeholder={m.task_profile_requests_placeholder()}
			bind:value={requestsText}
		></textarea>

		{#if error}
			<p class="error" role="alert">⚠ {error}</p>
		{/if}
		<div class="actions">
			<button type="button" class="secondary" disabled={saving} onclick={() => (editing = false)}>
				{m.task_profile_cancel()}
			</button>
			<button type="button" class="primary" disabled={saving} onclick={save}>{m.task_profile_save()}</button>
		</div>
	{:else}
		<dl>
			<dt>{m.task_profile_purpose_label()}</dt>
			<dd>{profile.purpose || '—'}</dd>
			<dt>{m.task_profile_audience_label()}</dt>
			<dd>{profile.audience || '—'}</dd>
			<dt>{m.task_profile_language_label()}</dt>
			<dd>{TASK_PROFILE_LANGUAGE_NAMES[profile.language] ?? profile.language}</dd>
			<dt>{m.task_profile_requests_label()}</dt>
			<dd>
				{#if profile.exampleRequests.length}
					<ul>
						{#each profile.exampleRequests as request}
							<li>{request}</li>
						{/each}
					</ul>
				{:else}
					—
				{/if}
			</dd>
		</dl>
	{/if}
</section>

<style>
	.profile {
		background: #ffffff;
		border: 1px solid #d9d3c4;
		border-radius: 12px;
		padding: 18px 20px;
		margin-bottom: 20px;
	}
	.head {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: 12px;
	}
	h2 {
		margin: 0 0 6px;
		font-size: 17px;
		color: #1f2328;
	}
	.note {
		margin: 4px 0 12px;
		font-size: 13px;
		color: #6b7280;
	}
	dl {
		display: grid;
		grid-template-columns: minmax(120px, 200px) 1fr;
		gap: 6px 16px;
		margin: 0;
		font-size: 14px;
	}
	dt {
		font-weight: 600;
		color: #1f2328;
	}
	dd {
		margin: 0;
		color: #4b5563;
	}
	ul {
		margin: 0;
		padding-left: 18px;
	}
	.field-label {
		display: block;
		margin: 12px 0 6px;
		font-size: 14px;
		font-weight: 600;
		color: #1f2328;
	}
	input,
	textarea,
	select {
		width: 100%;
		box-sizing: border-box;
		padding: 10px 12px;
		font-size: 14px;
		border: 1px solid #c9c3b4;
		border-radius: 8px;
		font-family: inherit;
	}
	textarea {
		resize: vertical;
	}
	.error {
		color: #b42318;
		font-size: 14px;
	}
	.actions {
		display: flex;
		justify-content: flex-end;
		gap: 10px;
		margin-top: 14px;
	}
	.primary,
	.secondary {
		padding: 8px 16px;
		border-radius: 8px;
		font-size: 14px;
		cursor: pointer;
	}
	.primary {
		background: #1e5c9c;
		border: 1px solid #1e5c9c;
		color: #ffffff;
	}
	.secondary {
		background: #ffffff;
		border: 1px solid #c9c3b4;
		color: #1f2328;
	}
	.link-btn {
		background: none;
		border: none;
		color: #1e5c9c;
		cursor: pointer;
		font-size: 14px;
		padding: 0;
	}
	@media (max-width: 600px) {
		dl {
			grid-template-columns: 1fr;
		}
	}
</style>
