<script lang="ts">
	import * as m from '$lib/paraglide/messages.js';
	import { apiErrorMessage, apiFetch } from '$lib/api/client';
	import {
		ENV_NAME_PATTERN,
		TOOL_EFFECTS,
		effectLabel,
		type ImportCandidate,
		type Tool,
		type ToolSpec
	} from '$lib/domain/tools';

	// Strumenti da una specifica OpenAPI o da un server MCP: anteprima dei
	// candidati, poi si creano quelli scelti (POST /api/tools/bulk).
	let { mode, onCreated }: { mode: 'openapi' | 'mcp'; onCreated: (tools: Tool[]) => void } = $props();

	let documentText = $state('');
	let baseUrl = $state('');
	let serverUrl = $state('');
	let token = $state('');
	let credentialsEnv = $state('');
	let candidates = $state<ImportCandidate[]>([]);
	let chosen = $state<Record<number, boolean>>({});
	let busy = $state(false);
	let error = $state('');

	async function loadFile(event: Event) {
		const file = (event.target as HTMLInputElement).files?.[0];
		if (file) documentText = await file.text();
	}

	async function preview() {
		error = '';
		if (credentialsEnv && !ENV_NAME_PATTERN.test(credentialsEnv)) {
			error = m.tools_form_error_credentials();
			return;
		}
		busy = true;
		try {
			const body =
				mode === 'openapi'
					? { document: documentText, baseUrl: baseUrl || null, credentialsEnv: credentialsEnv || null }
					: { url: serverUrl, token: token || null, credentialsEnv: credentialsEnv || null };
			const res = await apiFetch(`/api/tools/${mode}/preview`, {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify(body)
			});
			if (!res.ok) {
				error = await apiErrorMessage(res, m.tools_error_generic());
				return;
			}
			candidates = await res.json();
			chosen = Object.fromEntries(candidates.map((c, i) => [i, !!c.tool]));
			// Il token serviva solo a leggere l'elenco: non resta nella pagina.
			token = '';
		} catch {
			error = m.tools_error_generic();
		} finally {
			busy = false;
		}
	}

	async function create() {
		const tools: ToolSpec[] = candidates.filter((c, i) => chosen[i] && c.tool).map((c) => c.tool!);
		if (tools.length === 0) return;
		busy = true;
		error = '';
		try {
			const res = await apiFetch('/api/tools/bulk', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ tools })
			});
			if (!res.ok) {
				error = await apiErrorMessage(res, m.tools_error_generic());
				return;
			}
			onCreated(await res.json());
			candidates = [];
		} catch {
			error = m.tools_error_generic();
		} finally {
			busy = false;
		}
	}
</script>

<div class="form">
	{#if mode === 'openapi'}
		<label for="oa-document">{m.tools_import_openapi_document()}</label>
		<textarea id="oa-document" class="code" rows="8" placeholder="openapi: 3.0.3 ..." bind:value={documentText}></textarea>
		<input type="file" accept=".json,.yaml,.yml" onchange={loadFile} />
		<label for="oa-base">{m.tools_import_openapi_base_url()}</label>
		<input id="oa-base" type="url" autocomplete="off" spellcheck="false" placeholder="https://api.example.com/v1" bind:value={baseUrl} />
	{:else}
		<label for="mcp-url">{m.tools_import_mcp_url()}</label>
		<input id="mcp-url" name="mcp-url" type="url" autocomplete="off" spellcheck="false" placeholder="https://mcp.example.com/mcp" bind:value={serverUrl} />
		<label for="mcp-token">{m.tools_import_mcp_token()}</label>
		<!-- new-password: il gestore delle password non ci mette la password dell'app. -->
		<input id="mcp-token" name="mcp-token" type="password" autocomplete="new-password" bind:value={token} />
		<p class="hint">{m.tools_import_mcp_token_hint()}</p>
	{/if}
	<label for="imp-env">{m.tools_import_credentials_env()}</label>
	<input id="imp-env" type="text" autocomplete="off" spellcheck="false" placeholder="es. CRM_TOKEN" bind:value={credentialsEnv} />
	<p class="hint">{m.tools_form_credentials_hint()}</p>

	<div class="actions">
		<button type="button" class="secondary" disabled={busy} onclick={preview}>{m.tools_import_preview()}</button>
	</div>

	{#if candidates.length}
		<p class="hint">{m.tools_import_choose()}</p>
		<ul class="candidates">
			{#each candidates as candidate, i (i)}
				<li class:failed={!candidate.tool}>
					{#if candidate.tool}
						<input type="checkbox" aria-label={candidate.tool.name} bind:checked={chosen[i]} />
						<div class="body">
							<div class="head">
								<input class="name" type="text" autocomplete="off" spellcheck="false" aria-label={m.tools_form_name()} bind:value={candidate.tool.name} />
								<select aria-label={m.tools_form_effect()} bind:value={candidate.tool.effect}>
									{#each TOOL_EFFECTS as option}
										<option value={option}>{effectLabel(option)}</option>
									{/each}
								</select>
							</div>
							<span class="operation">{candidate.operation}</span>
							<span class="description">{candidate.tool.description}</span>
						</div>
					{:else}
						<span class="operation">{candidate.operation}</span>
						<span class="error">⚠ {candidate.error}</span>
					{/if}
				</li>
			{/each}
		</ul>
		<div class="actions">
			<button type="button" class="primary" disabled={busy} onclick={create}>{m.tools_import_create()}</button>
		</div>
	{/if}

	{#if error}
		<p class="error" role="alert">⚠ {error}</p>
	{/if}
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
	input[type='text'],
	input[type='url'],
	input[type='password'],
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
	.hint {
		margin: 0;
		font-size: 12px;
		color: #6b7280;
	}
	.candidates {
		list-style: none;
		margin: 6px 0 0;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: 8px;
	}
	.candidates li {
		display: flex;
		gap: 10px;
		align-items: flex-start;
		padding: 10px;
		border: 1px solid #ece7dc;
		border-radius: 8px;
	}
	.candidates li.failed {
		flex-direction: column;
		gap: 2px;
	}
	.body {
		flex: 1;
		display: flex;
		flex-direction: column;
		gap: 4px;
		min-width: 0;
	}
	.head {
		display: flex;
		gap: 8px;
	}
	.head .name {
		flex: 1;
		font-family: ui-monospace, Consolas, monospace;
	}
	.head select {
		width: auto;
	}
	.operation {
		font-family: ui-monospace, Consolas, monospace;
		font-size: 12px;
		color: #6b7280;
	}
	.description {
		font-size: 13px;
		color: #4b5563;
	}
	.error {
		color: #b42318;
		font-size: 14px;
	}
	.actions {
		display: flex;
		justify-content: flex-end;
		margin-top: 10px;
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
		.head {
			flex-direction: column;
		}
	}
</style>
