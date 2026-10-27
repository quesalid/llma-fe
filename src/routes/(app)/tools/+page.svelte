<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import * as m from '$lib/paraglide/messages.js';
	import { apiErrorMessage, apiFetch } from '$lib/api/client';
	import ConfirmDialog from '$lib/components/ConfirmDialog.svelte';
	import ToolForm from '$lib/components/tools/ToolForm.svelte';
	import CatalogAddForm from '$lib/components/tools/CatalogAddForm.svelte';
	import ImportPanel from '$lib/components/tools/ImportPanel.svelte';
	import AgentsPanel from '$lib/components/tools/AgentsPanel.svelte';
	import ToolTryPanel from '$lib/components/tools/ToolTryPanel.svelte';
	import {
		agentStatusLabel,
		effectLabel,
		isSqlTool,
		sourceLabel,
		type CatalogEntry,
		type Tool,
		type ToolSpec
	} from '$lib/domain/tools';

	// Strumenti dell'agente (piano "Agente con strumenti", A5): i miei
	// strumenti, aggiunta da catalogo, OpenAPI, MCP o modulo, altri agenti.
	type Tab = 'mine' | 'add' | 'agents';
	type AddMode = 'catalog' | 'openapi' | 'mcp' | 'manual';

	let tab = $state<Tab>('mine');
	let addMode = $state<AddMode>('catalog');
	let tools = $state<Tool[]>([]);
	let catalog = $state<CatalogEntry[]>([]);
	let loading = $state(true);
	let error = $state('');
	let notice = $state('');
	let editing = $state<Tool | null>(null);
	let saving = $state(false);
	let formError = $state('');
	let toDelete = $state<Tool | null>(null);
	// Strumento in prova (un pannello alla volta).
	let trying = $state<string | null>(null);

	async function load() {
		try {
			const [mine, entries] = await Promise.all([apiFetch('/api/tools'), apiFetch('/api/tools/catalog')]);
			if (!mine.ok || !entries.ok) {
				error = m.tools_error_load();
				return;
			}
			tools = await mine.json();
			catalog = await entries.json();
		} catch {
			error = m.tools_error_load();
		} finally {
			loading = false;
		}
	}

	function added(created: Tool[]) {
		tools = [...tools, ...created].sort((a, b) => a.name.localeCompare(b.name));
		notice = m.tools_added({ count: created.length });
		tab = 'mine';
	}

	async function save(spec: ToolSpec) {
		saving = true;
		formError = '';
		try {
			const res = await apiFetch(editing ? `/api/tools/${editing.id}` : '/api/tools', {
				method: editing ? 'PUT' : 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify(spec)
			});
			if (!res.ok) {
				formError = await apiErrorMessage(res, m.tools_error_generic());
				return;
			}
			const saved: Tool = await res.json();
			if (editing) {
				tools = tools.map((t) => (t.id === saved.id ? saved : t));
				editing = null;
			} else {
				added([saved]);
			}
		} catch {
			formError = m.tools_error_generic();
		} finally {
			saving = false;
		}
	}

	async function remove() {
		const target = toDelete;
		toDelete = null;
		if (!target) return;
		error = '';
		const res = await apiFetch(`/api/tools/${target.id}`, { method: 'DELETE' });
		if (!res.ok) {
			error = await apiErrorMessage(res, m.tools_error_generic());
			return;
		}
		tools = tools.filter((t) => t.id !== target.id);
	}

	// Database d'esempio di uno strumento query_sql (B1).
	async function uploadSample(tool: Tool, event: Event) {
		const input = event.target as HTMLInputElement;
		const file = input.files?.[0];
		input.value = '';
		if (!file) return;
		error = '';
		notice = '';
		const form = new FormData();
		form.append('file', file);
		const res = await apiFetch(`/api/tools/${tool.id}/sample`, { method: 'POST', body: form });
		if (!res.ok) {
			error = await apiErrorMessage(res, m.tools_error_generic());
			return;
		}
		const saved: Tool = await res.json();
		tools = tools.map((t) => (t.id === saved.id ? saved : t));
		if (saved.emptyTables?.length) notice = m.tools_sample_empty({ tables: saved.emptyTables.join(', ') });
	}

	async function removeSample(tool: Tool) {
		error = '';
		const res = await apiFetch(`/api/tools/${tool.id}/sample`, { method: 'DELETE' });
		if (!res.ok) {
			error = await apiErrorMessage(res, m.tools_error_generic());
			return;
		}
		const saved: Tool = await res.json();
		tools = tools.map((t) => (t.id === saved.id ? saved : t));
	}

	onMount(load);
</script>

<button class="back-btn" type="button" onclick={() => goto('/')}>← {m.pipeline_back()}</button>
<h1>{m.tools_title()}</h1>
<p class="intro">{m.tools_intro()}</p>

<div class="tabs" role="tablist">
	<button type="button" role="tab" aria-selected={tab === 'mine'} class:active={tab === 'mine'} onclick={() => (tab = 'mine')}>
		{m.tools_tab_mine()} ({tools.length})
	</button>
	<button type="button" role="tab" aria-selected={tab === 'add'} class:active={tab === 'add'} onclick={() => (tab = 'add')}>
		{m.tools_tab_add()}
	</button>
	<button type="button" role="tab" aria-selected={tab === 'agents'} class:active={tab === 'agents'} onclick={() => (tab = 'agents')}>
		{m.tools_tab_agents()}
	</button>
</div>

{#if notice}
	<p class="notice" role="status">{notice}</p>
{/if}
{#if error}
	<p class="error" role="alert">⚠ {error}</p>
{/if}

<section class="card">
	{#if loading}
		<p class="hint">{m.home_loading()}</p>
	{:else if tab === 'mine'}
		{#if editing}
			<h2>{m.tools_edit_title({ name: editing.name })}</h2>
			<ToolForm initial={editing} {saving} error={formError} onSave={save} onCancel={() => (editing = null)} />
		{:else if tools.length === 0}
			<p class="hint">{m.tools_none()}</p>
		{:else}
			<ul class="tools">
				{#each tools as tool (tool.id)}
					<li>
						<div class="body">
							<div class="head">
								<code>{tool.name}</code>
								<span class="badge effect-{tool.effect}">{effectLabel(tool.effect)}</span>
								<span class="badge">{sourceLabel(tool.source)}</span>
								{#if tool.agentStatus}
									<span class="badge status-{tool.agentStatus}">{agentStatusLabel(tool.agentStatus)}</span>
								{/if}
								<span class="version">v{tool.version}</span>
							</div>
							<span class="description">{tool.description}</span>
							{#if tool.credentials.length}
								<span class="credentials">{m.tools_credentials_list({ names: tool.credentials.join(', ') })}</span>
							{/if}
							{#if isSqlTool(tool)}
								<div class="sample">
									<span>{tool.sample ? m.tools_sample_label({ name: tool.sample }) : m.tools_sample_none()}</span>
									<label class="link-btn">
										{m.tools_sample_upload()}
										<input type="file" accept=".sqlite,.sqlite3,.db,.sql" hidden onchange={(e) => uploadSample(tool, e)} />
									</label>
									{#if tool.sample}
										<button type="button" class="link-btn danger" onclick={() => removeSample(tool)}>{m.tools_sample_remove()}</button>
									{/if}
								</div>
							{/if}
							{#if trying === tool.id}
								<ToolTryPanel {tool} onClose={() => (trying = null)} />
							{/if}
						</div>
						<div class="side">
							<button type="button" class="link-btn" onclick={() => (trying = trying === tool.id ? null : tool.id)}>{m.tools_try()}</button>
							<button type="button" class="link-btn" onclick={() => ((editing = tool), (formError = ''))}>{m.tools_edit()}</button>
							<button type="button" class="link-btn danger" onclick={() => (toDelete = tool)}>{m.tools_delete()}</button>
						</div>
					</li>
				{/each}
			</ul>
		{/if}
	{:else if tab === 'add'}
		<div class="modes">
			{#each [['catalog', m.tools_add_catalog()], ['openapi', 'OpenAPI'], ['mcp', 'MCP'], ['manual', m.tools_add_manual()]] as [mode, label]}
				<button type="button" class="pill" class:selected={addMode === mode} onclick={() => (addMode = mode as AddMode)}>
					{label}
				</button>
			{/each}
		</div>
		{#if addMode === 'catalog'}
			<CatalogAddForm entries={catalog} onCreated={(tool) => added([tool])} />
		{:else if addMode === 'openapi' || addMode === 'mcp'}
			{#key addMode}
				<ImportPanel mode={addMode} onCreated={added} />
			{/key}
		{:else}
			<ToolForm {saving} error={formError} onSave={save} onCancel={() => (tab = 'mine')} />
		{/if}
	{:else}
		<AgentsPanel onCreated={(tool) => added([tool])} />
	{/if}
</section>

{#if toDelete}
	<ConfirmDialog
		title={m.tools_delete_title()}
		message={m.tools_delete_message({ name: toDelete.name })}
		confirmLabel={m.tools_delete()}
		danger
		onConfirm={remove}
		onCancel={() => (toDelete = null)}
	/>
{/if}

<style>
	.back-btn {
		align-self: flex-start;
		background: none;
		border: none;
		color: #1e5c9c;
		cursor: pointer;
		font-size: 14px;
		padding: 0;
	}
	h1 {
		margin: 0;
		font-size: 22px;
		color: #1f2328;
	}
	h2 {
		margin: 0 0 8px;
		font-size: 17px;
	}
	.intro,
	.hint {
		margin: 0;
		font-size: 14px;
		color: #6b7280;
	}
	.tabs {
		display: flex;
		gap: 4px;
		border-bottom: 1px solid #d9d3c4;
	}
	.tabs button {
		padding: 8px 14px;
		background: none;
		border: none;
		border-bottom: 2px solid transparent;
		font-size: 14px;
		color: #4b5563;
		cursor: pointer;
	}
	.tabs button.active {
		border-bottom-color: #1e5c9c;
		color: #1e5c9c;
		font-weight: 600;
	}
	.card {
		background: #ffffff;
		border: 1px solid #d9d3c4;
		border-radius: 12px;
		padding: 18px 20px;
	}
	.notice {
		margin: 0;
		color: #1a7a4c;
		font-size: 14px;
	}
	.error {
		margin: 0;
		color: #b42318;
		font-size: 14px;
	}
	.tools {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: 8px;
	}
	.tools li {
		display: flex;
		justify-content: space-between;
		gap: 12px;
		padding: 10px 12px;
		border: 1px solid #ece7dc;
		border-radius: 8px;
	}
	.body {
		display: flex;
		flex-direction: column;
		gap: 4px;
		min-width: 0;
	}
	.head {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 6px;
	}
	code {
		font-size: 14px;
		font-weight: 600;
		color: #1f2328;
	}
	.badge {
		padding: 1px 8px;
		border-radius: 10px;
		font-size: 12px;
		background: #f4f1ea;
		color: #4b5563;
	}
	.effect-write {
		background: #fdf3dc;
		color: #8a5a00;
	}
	.effect-irreversible,
	.status-revoked,
	.status-unavailable {
		background: #fde8e6;
		color: #b42318;
	}
	.status-ok {
		background: #e3f4ea;
		color: #1a7a4c;
	}
	.version {
		font-size: 12px;
		color: #9ca3af;
	}
	.description {
		font-size: 13px;
		color: #4b5563;
	}
	.credentials {
		font-size: 12px;
		color: #6b7280;
		font-family: ui-monospace, Consolas, monospace;
	}
	.side {
		display: flex;
		flex-direction: column;
		gap: 4px;
		align-items: flex-end;
	}
	.sample {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 10px;
		font-size: 12px;
		color: #6b7280;
	}
	.sample label {
		cursor: pointer;
	}
	.link-btn {
		background: none;
		border: none;
		color: #1e5c9c;
		cursor: pointer;
		font-size: 13px;
		padding: 0;
	}
	.link-btn.danger {
		color: #b42318;
	}
	.modes {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
		margin-bottom: 14px;
	}
	.pill {
		padding: 6px 14px;
		border-radius: 16px;
		border: 1px solid #c9c3b4;
		background: #ffffff;
		font-size: 13px;
		cursor: pointer;
	}
	.pill.selected {
		background: #1e5c9c;
		border-color: #1e5c9c;
		color: #ffffff;
	}
	@media (max-width: 600px) {
		.tools li {
			flex-direction: column;
		}
		.side {
			flex-direction: row;
			align-items: flex-start;
		}
	}
</style>
