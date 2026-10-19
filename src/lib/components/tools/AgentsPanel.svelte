<script lang="ts">
	import { onMount } from 'svelte';
	import * as m from '$lib/paraglide/messages.js';
	import { apiErrorMessage, apiFetch } from '$lib/api/client';
	import { accessStatusLabel, type AccessRequest, type PublishedAgent, type Tool } from '$lib/domain/tools';

	// Altri agenti come strumenti (backend lib/tools/agents.py): elenco degli
	// agenti pubblicati, richieste di accesso e assensi.
	let { onCreated }: { onCreated: (tool: Tool) => void } = $props();

	let agents = $state<PublishedAgent[]>([]);
	let incoming = $state<AccessRequest[]>([]);
	let outgoing = $state<AccessRequest[]>([]);
	let messages = $state<Record<string, string>>({});
	let busy = $state(false);
	let error = $state('');

	async function load() {
		try {
			const [directory, requests] = await Promise.all([
				apiFetch('/api/agents'),
				apiFetch('/api/agents/access-requests')
			]);
			if (directory.ok) agents = await directory.json();
			if (requests.ok) ({ incoming, outgoing } = await requests.json());
		} catch {
			error = m.tools_error_generic();
		}
	}

	async function call(url: string, body?: unknown): Promise<Response | null> {
		busy = true;
		error = '';
		try {
			const res = await apiFetch(url, {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify(body ?? {})
			});
			if (!res.ok) {
				error = await apiErrorMessage(res, m.tools_error_generic());
				return null;
			}
			return res;
		} catch {
			error = m.tools_error_generic();
			return null;
		} finally {
			busy = false;
		}
	}

	async function requestAccess(agent: PublishedAgent) {
		if (await call(`/api/agents/${agent.pipelineId}/access`, { message: messages[agent.pipelineId] ?? '' })) await load();
	}

	async function createTool(agent: PublishedAgent) {
		const res = await call(`/api/tools/agent/${agent.pipelineId}`);
		if (res) onCreated(await res.json());
	}

	async function decide(request: AccessRequest, action: 'approve' | 'reject' | 'revoke' | 'cancel') {
		if (await call(`/api/agents/access-requests/${request.id}/${action}`)) await load();
	}

	onMount(load);
</script>

{#if error}
	<p class="error" role="alert">⚠ {error}</p>
{/if}

<h3>{m.tools_agents_published()}</h3>
<p class="hint">{m.tools_agents_intro()}</p>
{#if agents.length === 0}
	<p class="hint">{m.tools_agents_none()}</p>
{/if}
<ul class="list">
	{#each agents as agent (agent.pipelineId)}
		<li>
			<div class="body">
				<strong>{agent.name}</strong>
				<span class="meta">{agent.owner ?? '—'} · {accessStatusLabel(agent.access)}</span>
				<span class="purpose">{agent.purpose}</span>
				{#if agent.access === null || agent.access === 'rejected' || agent.access === 'revoked'}
					<input
						type="text"
						autocomplete="off"
						placeholder={m.tools_agents_message_placeholder()}
						aria-label={m.tools_agents_message_placeholder()}
						bind:value={messages[agent.pipelineId]}
					/>
				{/if}
			</div>
			<div class="side">
				{#if agent.access === 'own' || agent.access === 'approved'}
					<button type="button" class="primary" disabled={busy} onclick={() => createTool(agent)}>
						{m.tools_agents_create_tool()}
					</button>
				{:else if agent.access !== 'pending'}
					<button type="button" class="secondary" disabled={busy} onclick={() => requestAccess(agent)}>
						{m.tools_agents_request()}
					</button>
				{/if}
			</div>
		</li>
	{/each}
</ul>

<h3>{m.tools_agents_incoming()}</h3>
{#if incoming.length === 0}
	<p class="hint">{m.tools_agents_no_requests()}</p>
{/if}
<ul class="list">
	{#each incoming as request (request.id)}
		<li>
			<div class="body">
				<strong>{request.agentName}</strong>
				<span class="meta">{request.requester} ({request.requesterEmail}) · {accessStatusLabel(request.status)}</span>
				{#if request.message}<span class="purpose">«{request.message}»</span>{/if}
			</div>
			<div class="side">
				{#if request.status === 'pending'}
					<button type="button" class="primary" disabled={busy} onclick={() => decide(request, 'approve')}>
						{m.tools_agents_approve()}
					</button>
					<button type="button" class="secondary" disabled={busy} onclick={() => decide(request, 'reject')}>
						{m.tools_agents_reject()}
					</button>
				{:else if request.status === 'approved'}
					<button type="button" class="danger" disabled={busy} onclick={() => decide(request, 'revoke')}>
						{m.tools_agents_revoke()}
					</button>
				{/if}
			</div>
		</li>
	{/each}
</ul>

<h3>{m.tools_agents_outgoing()}</h3>
{#if outgoing.length === 0}
	<p class="hint">{m.tools_agents_no_requests()}</p>
{/if}
<ul class="list">
	{#each outgoing as request (request.id)}
		<li>
			<div class="body">
				<strong>{request.agentName}</strong>
				<span class="meta">{accessStatusLabel(request.status)}</span>
			</div>
			<div class="side">
				{#if request.status === 'pending'}
					<button type="button" class="secondary" disabled={busy} onclick={() => decide(request, 'cancel')}>
						{m.tools_agents_cancel()}
					</button>
				{/if}
			</div>
		</li>
	{/each}
</ul>

<style>
	h3 {
		margin: 16px 0 4px;
		font-size: 15px;
		color: #1f2328;
	}
	.hint {
		margin: 0 0 6px;
		font-size: 13px;
		color: #6b7280;
	}
	.list {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: 8px;
	}
	.list li {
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
		gap: 3px;
		min-width: 0;
		flex: 1;
	}
	.meta {
		font-size: 12px;
		color: #6b7280;
	}
	.purpose {
		font-size: 13px;
		color: #4b5563;
	}
	.body input {
		margin-top: 4px;
		padding: 7px 10px;
		font-size: 13px;
		border: 1px solid #c9c3b4;
		border-radius: 8px;
	}
	.side {
		display: flex;
		flex-direction: column;
		gap: 6px;
		align-items: flex-end;
	}
	.error {
		color: #b42318;
		font-size: 14px;
	}
	.primary,
	.secondary,
	.danger {
		padding: 6px 12px;
		border-radius: 8px;
		font-size: 13px;
		cursor: pointer;
		white-space: nowrap;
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
	.danger {
		background: #ffffff;
		border: 1px solid #b42318;
		color: #b42318;
	}
	@media (max-width: 600px) {
		.list li {
			flex-direction: column;
		}
		.side {
			align-items: stretch;
		}
	}
</style>
