<script lang="ts">
	import { untrack } from 'svelte';
	import * as m from '$lib/paraglide/messages.js';
	import {
		ENV_NAME_PATTERN,
		TOOL_EFFECTS,
		TOOL_NAME_PATTERN,
		effectLabel,
		type ToolEffect,
		type ToolSpec
	} from '$lib/domain/tools';

	// Crea uno strumento manuale (esecutore HTTP) o modifica uno strumento
	// esistente: di quelli non manuali l'esecutore resta com'è.
	let {
		initial = null,
		saving = false,
		error = '',
		onSave,
		onCancel
	}: {
		initial?: ToolSpec | null;
		saving?: boolean;
		error?: string;
		onSave: (spec: ToolSpec) => void;
		onCancel: () => void;
	} = $props();

	// Il modulo si crea per uno strumento e ne legge i valori una volta sola.
	const start = untrack(() => initial);
	const manual = !start || start.source === 'manual';
	let name = $state(start?.name ?? '');
	let description = $state(start?.description ?? '');
	let effect = $state<ToolEffect>(start?.effect ?? 'read');
	let method = $state(String(start?.executor?.method ?? 'GET'));
	let url = $state(String(start?.executor?.url ?? 'https://'));
	let parametersText = $state(
		JSON.stringify(start?.parameters ?? { type: 'object', properties: {}, required: [] }, null, 2)
	);
	let credentialsText = $state((start?.credentials ?? []).join(', '));
	let localError = $state('');

	function submit() {
		localError = '';
		if (!TOOL_NAME_PATTERN.test(name)) {
			localError = m.tools_form_error_name();
			return;
		}
		let parameters: Record<string, unknown>;
		try {
			parameters = JSON.parse(parametersText);
		} catch {
			localError = m.tools_form_error_parameters();
			return;
		}
		const credentials = credentialsText.split(',').map((s) => s.trim()).filter(Boolean);
		if (credentials.some((c) => !ENV_NAME_PATTERN.test(c))) {
			localError = m.tools_form_error_credentials();
			return;
		}
		const executor = manual
			? { ...(start?.executor ?? {}), kind: 'http' as const, method, url }
			: start!.executor;
		onSave({
			name,
			description,
			parameters,
			result: start?.result ?? null,
			effect,
			executor,
			credentials,
			source: start?.source ?? 'manual'
		});
	}
</script>

<div class="form">
	<label for="tool-name">{m.tools_form_name()}</label>
	<input id="tool-name" type="text" autocomplete="off" spellcheck="false" placeholder="es. apri_ticket" bind:value={name} />

	<label for="tool-description">{m.tools_form_description()}</label>
	<textarea id="tool-description" rows="3" placeholder={m.tools_form_description_placeholder()} bind:value={description}
	></textarea>

	<label for="tool-effect">{m.tools_form_effect()}</label>
	<select id="tool-effect" bind:value={effect}>
		{#each TOOL_EFFECTS as option}
			<option value={option}>{effectLabel(option)}</option>
		{/each}
	</select>

	{#if manual}
		<div class="row">
			<div class="method">
				<label for="tool-method">{m.tools_form_method()}</label>
				<select id="tool-method" bind:value={method}>
					{#each ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'] as option}
						<option value={option}>{option}</option>
					{/each}
				</select>
			</div>
			<div class="url">
				<label for="tool-url">URL</label>
				<input id="tool-url" type="url" autocomplete="off" spellcheck="false" bind:value={url} />
			</div>
		</div>
	{/if}

	<label for="tool-parameters">{m.tools_form_parameters()}</label>
	<textarea id="tool-parameters" class="code" rows="8" bind:value={parametersText}></textarea>

	<label for="tool-credentials">{m.tools_form_credentials()}</label>
	<input id="tool-credentials" type="text" autocomplete="off" spellcheck="false" placeholder="es. HELPDESK_TOKEN" bind:value={credentialsText} />
	<p class="hint">{m.tools_form_credentials_hint()}</p>

	{#if localError || error}
		<p class="error" role="alert">⚠ {localError || error}</p>
	{/if}
	<div class="actions">
		<button type="button" class="secondary" disabled={saving} onclick={onCancel}>{m.tools_cancel()}</button>
		<button type="button" class="primary" disabled={saving} onclick={submit}>{m.tools_save()}</button>
	</div>
</div>

<style>
	.form {
		display: flex;
		flex-direction: column;
		gap: 6px;
	}
	label {
		margin-top: 8px;
		font-size: 14px;
		font-weight: 600;
		color: #1f2328;
	}
	input,
	textarea,
	select {
		width: 100%;
		box-sizing: border-box;
		padding: 9px 12px;
		font-size: 14px;
		border: 1px solid #c9c3b4;
		border-radius: 8px;
		font-family: inherit;
	}
	.code {
		font-family: ui-monospace, Consolas, monospace;
		font-size: 13px;
	}
	.row {
		display: flex;
		gap: 10px;
	}
	.method {
		flex: 0 0 120px;
		display: flex;
		flex-direction: column;
		gap: 6px;
	}
	.url {
		flex: 1;
		display: flex;
		flex-direction: column;
		gap: 6px;
	}
	.hint {
		margin: 0;
		font-size: 12px;
		color: #6b7280;
	}
	.error {
		color: #b42318;
		font-size: 14px;
	}
	.actions {
		display: flex;
		justify-content: flex-end;
		gap: 10px;
		margin-top: 12px;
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
	@media (max-width: 600px) {
		.row {
			flex-direction: column;
		}
		.method {
			flex-basis: auto;
		}
	}
</style>
