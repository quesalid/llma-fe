<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { auth } from '$lib/stores/auth.svelte';
	import { apiFetch } from '$lib/api/client';
	import * as m from '$lib/paraglide/messages.js';
	import type { PipelineStatus, PipelinePhaseType, ReviewQueueType } from '$lib/domain/pipeline';
	import { pipelineStatusLabel, pipelinePhaseLabel, phaseNumberLabel, reviewQueueLabel, updatedAtLabel } from '$lib/domain/labels';
	import { pipelineStatusColor } from '$lib/domain/colors';
	import ConfirmDialog from '$lib/components/ConfirmDialog.svelte';
	import DetailModal from '$lib/components/DetailModal.svelte';

	type OwnedPipeline = {
		id: string;
		name: string;
		status: PipelineStatus;
		phaseNumber: number;
		phaseType: PipelinePhaseType;
		updatedAt: string;
		description: string;
	};

	type ReviewQueue = {
		id: string;
		name: string;
		pendingCount: number;
		queueType: ReviewQueueType;
		color: string;
		description: string;
	};

	type Reviewer = { name: string; roleLabel: string };

	let ownedPipelines = $state<OwnedPipeline[]>([]);
	let reviewPipelines = $state<ReviewQueue[]>([]);
	let reviewer = $state<Reviewer | null>(null);
	let loading = $state(true);
	let error = $state('');

	onMount(async () => {
		if (!auth.isLoggedIn) return; // il layout (app) gestisce già il redirect

		try {
			const res = await apiFetch('/api/dashboard');

			if (!res.ok) {
				error = m.home_load_error();
				return;
			}

			const data = await res.json();
			ownedPipelines = data.ownedPipelines ?? [];
			reviewPipelines = data.reviewPipelines ?? [];
			reviewer = data.reviewer ?? null;
		} catch (err) {
			error = m.home_load_error();
		} finally {
			loading = false;
		}
	});

	let pipelineToDelete = $state<{ id: string; name: string } | null>(null);
	let deletePipelineError = $state('');

	let detailItem = $state<
		| { kind: 'pipeline'; item: OwnedPipeline }
		| { kind: 'queue'; item: ReviewQueue }
		| null
	>(null);

	function requestRemovePipeline(id: string, name: string) {
		pipelineToDelete = { id, name };
	}

	async function confirmRemovePipeline() {
		if (!pipelineToDelete) return;
		const target = pipelineToDelete;
		pipelineToDelete = null;
		deletePipelineError = '';
		try {
			const res = await apiFetch(`/api/pipelines/${target.id}`, { method: 'DELETE' });
			if (!res.ok) {
				deletePipelineError = m.home_delete_pipeline_error();
				return;
			}
			ownedPipelines = ownedPipelines.filter((p) => p.id !== target.id);
		} catch {
			deletePipelineError = m.home_delete_pipeline_error();
		}
	}
</script>

{#if loading}
	<p class="status-text">{m.home_loading()}</p>
{:else if error}
	<p class="status-text error">{error}</p>
{:else}
	{#if auth.user?.isAdmin}
		<div class="card">
			<div class="card-header">
				<h1>{m.home_pipelines_title()}</h1>
				<button class="settings-btn" type="button">⚙ {m.home_settings()}</button>
			</div>

			<button class="new-pipeline-btn" type="button" onclick={() => goto('/pipeline/new')}>
				+ {m.home_new_pipeline()}
			</button>

			{#if deletePipelineError}
				<p class="status-text error">{deletePipelineError}</p>
			{/if}

			{#if ownedPipelines.length > 0}
				<p class="section-label">{m.home_pipelines_section_label()}</p>

				<div class="rows">
					{#each ownedPipelines as pipeline (pipeline.id)}
						<div class="row">
							<button
								class="row-icon"
								type="button"
								style="background:{pipelineStatusColor(pipeline.status)}"
								aria-label={pipeline.name}
								onclick={() => (detailItem = { kind: 'pipeline', item: pipeline })}
							></button>
							<div class="row-info">
								<div class="row-name">{pipeline.name}</div>
								<div class="row-meta">
									{pipelineStatusLabel(pipeline.status)} · {phaseNumberLabel(pipeline.phaseNumber)} · {pipelinePhaseLabel(
										pipeline.phaseType
									)} — {updatedAtLabel(pipeline.updatedAt)}
								</div>
							</div>
							<button
								class="secondary-btn"
								type="button"
								onclick={() => goto(`/pipeline/${pipeline.id}`)}
							>
								{m.home_resume()}
							</button>
							<button
								class="icon-btn"
								type="button"
								aria-label={m.home_manage_reviewers_aria()}
								onclick={() => goto(`/pipeline/${pipeline.id}/reviewers`)}
							>
								👤
							</button>
							<button
								class="icon-btn danger"
								type="button"
								aria-label={m.home_remove_pipeline_aria()}
								onclick={() => requestRemovePipeline(pipeline.id, pipeline.name)}
							>
								✕
							</button>
						</div>
					{/each}
				</div>
			{:else}
				<p class="status-text">{m.home_no_pipelines_yet()}</p>
			{/if}
		</div>
	{/if}

	{#if auth.user?.isReviewer}
		<div class="card">
			<div class="card-header">
				<div>
					<h1>{m.home_reviews_title()}</h1>
					<p class="subtitle">{m.home_reviews_subtitle()}</p>
				</div>
				{#if reviewer}
					<p class="reviewer-label">{reviewer.name} · {reviewer.roleLabel}</p>
				{/if}
			</div>

			{#if reviewPipelines.length > 0}
				<div class="rows">
					{#each reviewPipelines as queue (queue.id)}
						<div class="row">
							<button
								class="row-icon"
								type="button"
								style="background:{queue.color}"
								aria-label={queue.name}
								onclick={() => (detailItem = { kind: 'queue', item: queue })}
							></button>
							<div class="row-info">
								<div class="row-name">{queue.name}</div>
								<div class="row-meta">
									{m.home_pending_tasks({ count: queue.pendingCount })} · {reviewQueueLabel(
										queue.queueType
									)}
								</div>
							</div>
							<button
								class="primary-btn"
								type="button"
								onclick={() => goto(`/review-queue/${queue.id}`)}
							>
								{m.home_go_to_queue()}
							</button>
						</div>
					{/each}
				</div>
			{:else}
				<p class="status-text">{m.home_no_reviews_yet()}</p>
			{/if}
		</div>
	{/if}

	{#if !auth.user?.isAdmin && !auth.user?.isReviewer}
		<div class="card">
			<p class="status-text">{m.home_empty_state()}</p>
		</div>
	{/if}
{/if}

{#if pipelineToDelete}
	<ConfirmDialog
		title={m.home_delete_pipeline_title()}
		message={m.home_delete_pipeline_message({ name: pipelineToDelete.name })}
		confirmLabel={m.home_delete_pipeline_confirm()}
		danger
		onConfirm={confirmRemovePipeline}
		onCancel={() => (pipelineToDelete = null)}
	/>
{/if}

{#if detailItem?.kind === 'pipeline'}
	<DetailModal title={detailItem.item.name} onClose={() => (detailItem = null)}>
		<p class="detail-description">{detailItem.item.description}</p>
		<p class="detail-meta">
			{pipelineStatusLabel(detailItem.item.status)} · {phaseNumberLabel(
				detailItem.item.phaseNumber
			)} · {pipelinePhaseLabel(detailItem.item.phaseType)} — {updatedAtLabel(
				detailItem.item.updatedAt
			)}
		</p>
	</DetailModal>
{:else if detailItem?.kind === 'queue'}
	<DetailModal title={detailItem.item.name} onClose={() => (detailItem = null)}>
		<p class="detail-description">{detailItem.item.description}</p>
		<p class="detail-meta">
			{m.home_pending_tasks({ count: detailItem.item.pendingCount })} · {reviewQueueLabel(
				detailItem.item.queueType
			)}
		</p>
	</DetailModal>
{/if}

<style>
	.status-text {
		color: #6b7280;
		font-size: 15px;
	}

	.status-text.error {
		color: #b91c1c;
	}

	.card {
		width: 100%;
		background: #ffffff;
		border: 1px solid #d9d3c4;
		border-radius: 20px;
		padding: 32px 36px;
	}

	.card-header {
		display: flex;
		align-items: flex-start;
		justify-content: space-between;
		margin-bottom: 20px;
		gap: 16px;
	}

	h1 {
		margin: 0;
		font-size: 24px;
		font-weight: 700;
		color: #1f2328;
	}

	.subtitle {
		margin: 4px 0 0;
		font-size: 14px;
		color: #6b7280;
	}

	.reviewer-label {
		margin: 0;
		font-size: 13px;
		color: #6b7280;
		white-space: nowrap;
	}

	.settings-btn {
		display: flex;
		align-items: center;
		gap: 6px;
		padding: 8px 14px;
		font-size: 14px;
		color: #1f2328;
		background: #ffffff;
		border: 1px solid #d9d3c4;
		border-radius: 8px;
		cursor: pointer;
		white-space: nowrap;
	}

	.new-pipeline-btn {
		width: 100%;
		padding: 14px;
		margin-bottom: 24px;
		font-size: 16px;
		font-weight: 700;
		color: #ffffff;
		background: #1e5c9c;
		border: none;
		border-radius: 10px;
		cursor: pointer;
	}

	.new-pipeline-btn:hover {
		background: #184a7e;
	}

	.section-label {
		margin: 0 0 12px;
		font-size: 14px;
		color: #6b7280;
	}

	.rows {
		display: flex;
		flex-direction: column;
		gap: 12px;
	}

	.row {
		display: flex;
		align-items: center;
		gap: 16px;
		padding: 16px 20px;
		background: #ece7dc;
		border: 1px solid #d9d3c4;
		border-radius: 12px;
	}

	.row-icon {
		width: 36px;
		height: 36px;
		border-radius: 50%;
		flex-shrink: 0;
		border: none;
		padding: 0;
		cursor: pointer;
	}

	.row-icon:hover {
		outline: 2px solid #1e5c9c;
		outline-offset: 2px;
	}

	.detail-description {
		margin: 0 0 14px;
		color: #1f2328;
	}

	.detail-meta {
		margin: 0;
		font-size: 13px;
		color: #6b7280;
	}

	.row-info {
		flex: 1;
		min-width: 0;
	}

	.row-name {
		font-weight: 700;
		color: #1f2328;
		font-size: 15px;
	}

	.row-meta {
		font-size: 13px;
		color: #6b7280;
		margin-top: 2px;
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
		white-space: nowrap;
	}

	.primary-btn {
		padding: 10px 18px;
		font-size: 14px;
		font-weight: 700;
		color: #ffffff;
		background: #1e5c9c;
		border: none;
		border-radius: 8px;
		cursor: pointer;
		white-space: nowrap;
	}

	.primary-btn:hover {
		background: #184a7e;
	}

	.icon-btn {
		width: 36px;
		height: 36px;
		display: flex;
		align-items: center;
		justify-content: center;
		color: #1f2328;
		background: #ffffff;
		border: 1px solid #d9d3c4;
		border-radius: 8px;
		cursor: pointer;
		flex-shrink: 0;
		font-size: 15px;
	}

	.icon-btn.danger {
		color: #b91c1c;
	}
</style>
