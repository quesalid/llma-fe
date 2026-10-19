<script lang="ts">
	import * as m from '$lib/paraglide/messages.js';
	import { apiErrorMessage, apiFetch } from '$lib/api/client';
	import { configText, configValue, type CatalogEntry, type Tool } from '$lib/domain/tools';

	// Aggiunge uno strumento del catalogo standard: i campi della
	// configurazione si generano dal suo JSON Schema (configSchema).
	let { entries, onCreated }: { entries: CatalogEntry[]; onCreated: (tool: Tool) => void } = $props();

	let selectedId = $state('');
	let values = $state<Record<string, string>>({});
	let saving = $state(false);
	let error = $state('');

	let selected = $derived(entries.find((e) => e.id === selectedId) ?? null);
	let fields = $derived(Object.entries(selected?.configSchema.properties ?? {}));

	function choose(entry: CatalogEntry) {
		selectedId = entry.id;
		error = '';
		values = Object.fromEntries(
			Object.keys(entry.configSchema.properties ?? {}).map((key) => [key, configText(entry.defaults[key])])
		);
	}

	async function create() {
		if (!selected) return;
		saving = true;
		error = '';
		const config: Record<string, unknown> = {};
		for (const [key, schema] of fields) {
			// Un campo numerico legato con bind:value restituisce un numero.
			const value = configValue(schema, String(values[key] ?? ''));
			if (value !== undefined) config[key] = value;
		}
		try {
			const res = await apiFetch(`/api/tools/catalog/${selected.id}`, {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ config })
			});
			if (!res.ok) {
				error = await apiErrorMessage(res, m.tools_error_generic());
				return;
			}
			onCreated(await res.json());
			selectedId = '';
		} catch {
			error = m.tools_error_generic();
		} finally {
			saving = false;
		}
	}
</script>

<div class="entries">
	{#each entries as entry (entry.id)}
		<button type="button" class="entry" class:selected={entry.id === selectedId} onclick={() => choose(entry)}>
			<strong>{entry.title}</strong>
			<span>{entry.summary}</span>
		</button>
	{/each}
</div>

{#if selected}
	<div class="config">
		{#if fields.length === 0}
			<p class="hint">{m.tools_catalog_no_config()}</p>
		{/if}
		{#each fields as [key, schema] (key)}
			<label for={`cfg-${key}`}>
				{key}{selected.configSchema.required?.includes(key) ? ' *' : ''}
			</label>
			{#if schema.enum}
				<select id={`cfg-${key}`} bind:value={values[key]}>
					{#each schema.enum as option}
						<option value={option}>{option}</option>
					{/each}
				</select>
			{:else if schema.type === 'array' && schema.items?.enum}
				<input id={`cfg-${key}`} type="text" autocomplete="off" spellcheck="false" placeholder={schema.items.enum.join(', ')} bind:value={values[key]} />
				<p class="hint">{m.tools_catalog_list_hint()}</p>
			{:else if schema.type === 'array'}
				<input id={`cfg-${key}`} type="text" autocomplete="off" spellcheck="false" bind:value={values[key]} />
				<p class="hint">{m.tools_catalog_list_hint()}</p>
			{:else if schema.type === 'integer'}
				<input id={`cfg-${key}`} type="number" autocomplete="off" min={schema.minimum} max={schema.maximum} bind:value={values[key]} />
			{:else}
				<input id={`cfg-${key}`} type="text" autocomplete="off" spellcheck="false" bind:value={values[key]} />
				{#if key.endsWith('_env')}
					<p class="hint">{m.tools_form_credentials_hint()}</p>
				{/if}
			{/if}
		{/each}
		{#if error}
			<p class="error" role="alert">⚠ {error}</p>
		{/if}
		<div class="actions">
			<button type="button" class="primary" disabled={saving} onclick={create}>{m.tools_catalog_add()}</button>
		</div>
	</div>
{/if}

<style>
	.entries {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
		gap: 10px;
	}
	.entry {
		display: flex;
		flex-direction: column;
		gap: 4px;
		text-align: left;
		padding: 12px;
		background: #ffffff;
		border: 1px solid #d9d3c4;
		border-radius: 10px;
		cursor: pointer;
		font-size: 13px;
		color: #4b5563;
	}
	.entry strong {
		font-size: 14px;
		color: #1f2328;
	}
	.entry.selected {
		border: 2px solid #1e5c9c;
		background: #eaf1fb;
	}
	.config {
		display: flex;
		flex-direction: column;
		gap: 6px;
		margin-top: 14px;
	}
	label {
		margin-top: 6px;
		font-size: 14px;
		font-weight: 600;
		color: #1f2328;
		font-family: ui-monospace, Consolas, monospace;
	}
	input,
	select {
		width: 100%;
		box-sizing: border-box;
		padding: 9px 12px;
		font-size: 14px;
		border: 1px solid #c9c3b4;
		border-radius: 8px;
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
		margin-top: 10px;
	}
	.primary {
		padding: 8px 16px;
		border-radius: 8px;
		font-size: 14px;
		cursor: pointer;
		background: #1e5c9c;
		border: 1px solid #1e5c9c;
		color: #ffffff;
	}
</style>
