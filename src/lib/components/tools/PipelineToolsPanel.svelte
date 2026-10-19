<script lang="ts">
	import { onMount } from 'svelte';
	import * as m from '$lib/paraglide/messages.js';
	import { apiErrorMessage, apiFetch } from '$lib/api/client';
	import { agentStatusLabel, effectLabel, type Tool } from '$lib/domain/tools';

	// Gli strumenti scelti per la pipeline (PUT /api/pipelines/{id}/tools):
	// il backend rifiuta strumenti agente revocati e deleghe con cicli o
	// troppo lunghe, e il messaggio lo spiega.
	let { pipelineId }: { pipelineId: string } = $props();

	let available = $state<Tool[]>([]);
	let attached = $state<Tool[]>([]);
	let selection = $state<Record<string, boolean>>({});
	let editing = $state(false);
	let saving = $state(false);
	let error = $state('');

	async function load() {
		try {
			const [mine, current] = await Promise.all([
				apiFetch('/api/tools'),
				apiFetch(`/api/pipelines/${pipelineId}/tools`)
			]);
			if (mine.ok) available = await mine.json();
			if (current.ok) attached = await current.json();
		} catch {
			error = m.tools_error_load();
		}
	}

	function startEditing() {
		selection = Object.fromEntries(available.map((t) => [t.id, attached.some((a) => a.id === t.id)]));
		error = '';
		editing = true;
	}

	async function save() {
		saving = true;
		error = '';
		try {
			const res = await apiFetch(`/api/pipelines/${pipelineId}/tools`, {
				method: 'PUT',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ toolIds: available.filter((t) => selection[t.id]).map((t) => t.id) })
			});
			if (!res.ok) {
				error = await apiErrorMessage(res, m.tools_error_generic());
				return;
			}
			attached = await res.json();
			editing = false;
		} catch {
			error = m.tools_error_generic();
		} finally {
			saving = false;
		}
	}

	onMount(load);
</script>

<section class="panel" aria-labelledby="pipeline-tools-title">
	<div class="head">
		<h2 id="pipeline-tools-title">{m.tools_pipeline_title()}</h2>
		{#if !editing}
			<button type="button" class="link-btn" onclick={startEditing}>{m.tools_pipeline_choose()}</button>
		{/if}
	</div>
	<p class="note">{m.tools_pipeline_intro()} <a href="/tools">{m.tools_pipeline_manage()}</a></p>

	{#if editing}
		{#if available.length === 0}
			<p class="note">{m.tools_none()}</p>
		{/if}
		<ul>
			{#each available as tool (tool.id)}
				<li>
					<label>
						<input type="checkbox" bind:checked={selection[tool.id]} />
						<code>{tool.name}</code>
						<span class="badge">{effectLabel(tool.effect)}</span>
						{#if tool.agentStatus && tool.agentStatus !== 'ok'}
							<span class="badge warn">{agentStatusLabel(tool.agentStatus)}</span>
						{/if}
					</label>
				</li>
			{/each}
		</ul>
		{#if error}
			<p class="error" role="alert">⚠ {error}</p>
		{/if}
		<div class="actions">
			<button type="button" class="secondary" disabled={saving} onclick={() => (editing = false)}>{m.tools_cancel()}</button>
			<button type="button" class="primary" disabled={saving} onclick={save}>{m.tools_save()}</button>
		</div>
	{:else if attached.length === 0}
		<p class="note">{m.tools_pipeline_none()}</p>
	{:else}
		<ul>
			{#each attached as tool (tool.id)}
				<li>
					<code>{tool.name}</code>
					<span class="badge">{effectLabel(tool.effect)}</span>
					{#if tool.agentStatus}
						<span class="badge" class:warn={tool.agentStatus !== 'ok'}>{agentStatusLabel(tool.agentStatus)}</span>
					{/if}
				</li>
			{/each}
		</ul>
	{/if}
</section>

<style>
	.panel {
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
		margin: 4px 0 10px;
		font-size: 13px;
		color: #6b7280;
	}
	.note a {
		color: #1e5c9c;
	}
	ul {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: 6px;
	}
	li,
	label {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: 8px;
		font-size: 14px;
	}
	code {
		font-weight: 600;
	}
	.badge {
		padding: 1px 8px;
		border-radius: 10px;
		font-size: 12px;
		background: #f4f1ea;
		color: #4b5563;
	}
	.badge.warn {
		background: #fde8e6;
		color: #b42318;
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
	.link-btn {
		background: none;
		border: none;
		color: #1e5c9c;
		cursor: pointer;
		font-size: 14px;
		padding: 0;
	}
</style>
