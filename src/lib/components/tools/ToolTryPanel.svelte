<script lang="ts">
	import { untrack } from 'svelte';
	import * as m from '$lib/paraglide/messages.js';
	import { apiErrorMessage, apiFetch } from '$lib/api/client';
	import { argumentsSkeleton, type Tool, type ToolTryResult } from '$lib/domain/tools';

	// Prova manuale di uno strumento: le letture vanno davvero al servizio
	// (query_sql solo sul database d'esempio), le scritture non partono e si
	// vede la richiesta che verrebbe inviata (backend: lib/tools/trial.py).
	let { tool, onClose }: { tool: Tool; onClose: () => void } = $props();

	// Argomenti iniziali dallo schema, una volta sola: poi li modifica l'utente.
	let text = $state(untrack(() => JSON.stringify(argumentsSkeleton(tool.parameters), null, 2)));
	let running = $state(false);
	let error = $state('');
	let outcome = $state<ToolTryResult | null>(null);

	async function run() {
		error = '';
		outcome = null;
		let args: unknown;
		try {
			args = JSON.parse(text || '{}');
		} catch {
			error = m.tools_try_invalid_json();
			return;
		}
		running = true;
		try {
			const res = await apiFetch(`/api/tools/${tool.id}/try`, {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ arguments: args })
			});
			if (!res.ok) {
				error = await apiErrorMessage(res, m.tools_error_generic());
				return;
			}
			outcome = await res.json();
		} catch {
			error = m.tools_error_generic();
		} finally {
			running = false;
		}
	}
</script>

<div class="try">
	<p class="note" class:write={tool.effect !== 'read'}>
		{tool.effect === 'read' ? m.tools_try_read_note() : m.tools_try_write_note()}
	</p>
	<label for="try-{tool.id}">{m.tools_try_arguments()}</label>
	<textarea id="try-{tool.id}" rows="6" spellcheck="false" bind:value={text}></textarea>
	{#if error}
		<p class="error" role="alert">⚠ {error}</p>
	{/if}
	{#if outcome}
		{#if outcome.preview}
			<p class="label">{m.tools_try_preview()}</p>
			<pre>{JSON.stringify(outcome.preview, null, 2)}</pre>
		{:else if outcome.ok}
			<p class="label">{m.tools_try_result({ ms: String(outcome.durationMs ?? 0) })}</p>
			<pre>{JSON.stringify(outcome.result, null, 2)}</pre>
		{:else}
			<p class="error" role="alert">⚠ {outcome.error}</p>
		{/if}
	{/if}
	<div class="actions">
		<button type="button" class="secondary" onclick={onClose}>{m.tools_try_close()}</button>
		<button type="button" class="primary" disabled={running} onclick={run}>
			{running ? m.tools_try_running() : m.tools_try_run()}
		</button>
	</div>
</div>

<style>
	.try {
		display: flex;
		flex-direction: column;
		gap: 6px;
		margin-top: 8px;
		padding: 12px;
		background: #faf8f3;
		border: 1px solid #e3ddcf;
		border-radius: 10px;
	}
	.note {
		margin: 0;
		font-size: 13px;
		color: #4b5563;
	}
	.note.write {
		color: #8a4b08;
	}
	label,
	.label {
		margin: 4px 0 0;
		font-size: 13px;
		font-weight: 600;
		color: #1f2328;
	}
	textarea,
	pre {
		width: 100%;
		box-sizing: border-box;
		padding: 9px 12px;
		font-family: ui-monospace, Consolas, monospace;
		font-size: 13px;
		border: 1px solid #c9c3b4;
		border-radius: 8px;
		background: #ffffff;
	}
	pre {
		margin: 0;
		max-height: 320px;
		overflow: auto;
		white-space: pre-wrap;
		word-break: break-word;
	}
	.error {
		margin: 0;
		color: #b42318;
		font-size: 14px;
	}
	.actions {
		display: flex;
		justify-content: flex-end;
		gap: 8px;
		margin-top: 6px;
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
</style>
