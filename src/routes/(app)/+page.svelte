<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { auth } from '$lib/stores/auth.svelte';
	import * as m from '$lib/paraglide/messages.js';
	import type { PipelineStatus, PipelinePhaseType, ReviewQueueType } from '$lib/domain/pipeline';
	import {
		pipelineStatusLabel,
		pipelinePhaseLabel,
		phaseNumberLabel,
		reviewQueueLabel,
		updatedDaysAgoLabel
	} from '$lib/domain/labels';

	type OwnedPipeline = {
		id: string;
		name: string;
		status: PipelineStatus;
		phaseNumber: number;
		phaseType: PipelinePhaseType;
		updatedDaysAgo: number;
		color: string;
	};

	type ReviewQueue = {
		id: string;
		name: string;
		pendingCount: number;
		queueType: ReviewQueueType;
		color: string;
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
			const res = await fetch('/api/dashboard', {
				headers: { Authorization: `Bearer ${auth.token}` }
			});

			if (res.status === 401) {
				auth.logout();
				goto('/login');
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

	function removePipeline(id: string) {
		// TODO: chiamata reale di cancellazione/archiviazione pipeline
		ownedPipelines = ownedPipelines.filter((p) => p.id !== id);
	}
</script>

{#if loading}
	<p class="status-text">{m.home_loading()}</p>
{:else if error}
	<p class="status-text error">{error}</p>
{:else}
	{#if ownedPipelines.length > 0}
		<div class="card">
			<div class="card-header">
				<h1>{m.home_pipelines_title()}</h1>
				<button class="settings-btn" type="button">⚙ {m.home_settings()}</button>
			</div>

			<button class="new-pipeline-btn" type="button">+ {m.home_new_pipeline()}</button>

			<p class="section-label">{m.home_pipelines_section_label()}</p>

			<div class="rows">
				{#each ownedPipelines as pipeline (pipeline.id)}
					<div class="row">
						<div class="row-icon" style="background:{pipeline.color}"></div>
						<div class="row-info">
							<div class="row-name">{pipeline.name}</div>
							<div class="row-meta">
								{pipelineStatusLabel(pipeline.status)} · {phaseNumberLabel(pipeline.phaseNumber)} · {pipelinePhaseLabel(
									pipeline.phaseType
								)} — {updatedDaysAgoLabel(pipeline.updatedDaysAgo)}
							</div>
						</div>
						<button class="secondary-btn" type="button">{m.home_resume()}</button>
						<button
							class="icon-btn"
							type="button"
							aria-label={m.home_remove_pipeline_aria()}
							onclick={() => removePipeline(pipeline.id)}
						>
							✕
						</button>
					</div>
				{/each}
			</div>
		</div>
	{/if}

	{#if reviewPipelines.length > 0}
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

			<div class="rows">
				{#each reviewPipelines as queue (queue.id)}
					<div class="row">
						<div class="row-icon" style="background:{queue.color}"></div>
						<div class="row-info">
							<div class="row-name">{queue.name}</div>
							<div class="row-meta">
								{m.home_pending_tasks({ count: queue.pendingCount })} · {reviewQueueLabel(
									queue.queueType
								)}
							</div>
						</div>
						<button class="primary-btn" type="button">{m.home_go_to_queue()}</button>
					</div>
				{/each}
			</div>
		</div>
	{/if}

	{#if ownedPipelines.length === 0 && reviewPipelines.length === 0}
		<div class="card">
			<p class="status-text">{m.home_empty_state()}</p>
		</div>
	{/if}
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
		color: #b91c1c;
		background: #ffffff;
		border: 1px solid #d9d3c4;
		border-radius: 8px;
		cursor: pointer;
		flex-shrink: 0;
	}
</style>
