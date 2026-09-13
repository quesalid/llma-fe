<script lang="ts">
	import { page } from '$app/state';
	import { goto } from '$app/navigation';
	import { auth } from '$lib/stores/auth.svelte';
	import * as m from '$lib/paraglide/messages.js';
	import type { ReviewQueueDetail } from '$lib/domain/review';
	import { phaseNumberLabel, reviewQueueLabel } from '$lib/domain/labels';

	const queueId = page.params.id;

	let detail = $state<ReviewQueueDetail | null>(null);
	let loading = $state(true);
	let error = $state('');
	let submitting = $state(false);

	// Stato locale per la validazione semi-automatica del tool: pre-compilato dal
	// suggerimento del sistema, il revisore può correggerlo prima di confermare.
	let toolChoiceCorrect = $state(true);
	let toolParamsCorrect = $state(true);
	let toolAnswerFaithful = $state(true);

	let correctionText = $state('');

	async function loadQueue() {
		loading = true;
		error = '';
		try {
			const res = await fetch(`/api/review-queues/${queueId}`, {
				headers: { Authorization: `Bearer ${auth.token}` }
			});
			if (!res.ok) {
				error = m.review_error_load();
				return;
			}
			detail = await res.json();
			resetTaskLocalState();
		} catch {
			error = m.review_error_load();
		} finally {
			loading = false;
		}
	}

	loadQueue();

	function resetTaskLocalState() {
		const task = detail?.currentTask;
		if (task?.kind === 'tool_validation') {
			toolChoiceCorrect = task.suggestedToolCorrect;
			toolParamsCorrect = task.suggestedParamsCorrect;
			toolAnswerFaithful = task.suggestedAnswerFaithful;
		}
		correctionText = '';
	}

	async function advance() {
		submitting = true;
		error = '';
		try {
			const res = await fetch(`/api/review-queues/${queueId}/next`, {
				method: 'POST',
				headers: { Authorization: `Bearer ${auth.token}` }
			});
			if (!res.ok) {
				error = m.review_error_submit();
				return;
			}
			const data = await res.json();
			if (detail) {
				detail.totalTasks = data.totalTasks;
				detail.completedTasks = data.completedTasks;
				detail.currentTask = data.currentTask;
			}
			resetTaskLocalState();
		} catch {
			error = m.review_error_submit();
		} finally {
			submitting = false;
		}
	}
</script>

<div class="page">
	<button class="back-btn" type="button" onclick={() => goto('/')}>← {m.review_back()}</button>

	{#if loading}
		<p class="status-text">{m.review_loading()}</p>
	{:else if error}
		<p class="status-text error">{error}</p>
	{:else if detail}
		<div class="card">
			<div class="header">
				<div>
					<h1>{m.review_queue_title()}</h1>
					<p class="pipeline-name">{detail.pipelineName}</p>
					<span class="phase-badge">
						{phaseNumberLabel(detail.phaseIndex)} · {reviewQueueLabel(detail.queueType)}
					</span>
				</div>
				<span class="counter">
					{m.review_task_counter({
						current: Math.min(detail.completedTasks + 1, detail.totalTasks),
						total: detail.totalTasks
					})}
				</span>
			</div>

			{#if !detail.currentTask}
				<div class="empty-state">
					<h2>{m.review_all_done_title()}</h2>
					<p>{m.review_all_done_message()}</p>
				</div>
			{:else if detail.currentTask.kind === 'preference_dpo'}
				{@const task = detail.currentTask}
				<div class="question-box">
					<div class="question-label">{m.review_question_label()}</div>
					<p class="question-text">{task.question}</p>
				</div>

				<p class="section-label">{m.review_which_better_label()}</p>
				<div class="pair-row">
					<div class="pair-card">
						<h3>{m.review_response_a_label()}</h3>
						<p>{task.responseA}</p>
						<button class="secondary-btn" type="button" disabled={submitting} onclick={advance}>
							{m.review_prefer_this()}
						</button>
					</div>
					<div class="pair-card">
						<h3>{m.review_response_b_label()}</h3>
						<p>{task.responseB}</p>
						<button class="secondary-btn" type="button" disabled={submitting} onclick={advance}>
							{m.review_prefer_this()}
						</button>
					</div>
				</div>
			{:else if detail.currentTask.kind === 'tool_validation'}
				{@const task = detail.currentTask}
				<div class="question-box">
					<div class="question-label">{m.review_question_label()}</div>
					<p class="question-text">{task.question}</p>
				</div>

				<div class="info-box">
					<div class="question-label">{m.review_tool_invoked_label()}</div>
					<p class="tool-name">{task.toolName}</p>
					<p class="tool-params">
						{#each Object.entries(task.toolParams) as [key, value], i}
							{#if i > 0}·{/if}
							{key}: {value}
						{/each}
					</p>
				</div>

				<div class="info-box">
					<div class="question-label">{m.review_final_answer_label()}</div>
					<p class="question-text">"{task.finalAnswer}"</p>
				</div>

				<p class="section-label">{m.review_trace_correct_label()}</p>
				<div class="yes-no-rows">
					<div class="yes-no-row">
						<span>{m.review_tool_choice_correct()}</span>
						<div class="yes-no-buttons">
							<button
								class="yn-btn"
								class:selected-yes={toolChoiceCorrect}
								type="button"
								onclick={() => (toolChoiceCorrect = true)}
							>
								{m.review_yes()}
							</button>
							<button
								class="yn-btn"
								class:selected-no={!toolChoiceCorrect}
								type="button"
								onclick={() => (toolChoiceCorrect = false)}
							>
								{m.review_no()}
							</button>
						</div>
					</div>
					<div class="yes-no-row">
						<span>{m.review_params_correct()}</span>
						<div class="yes-no-buttons">
							<button
								class="yn-btn"
								class:selected-yes={toolParamsCorrect}
								type="button"
								onclick={() => (toolParamsCorrect = true)}
							>
								{m.review_yes()}
							</button>
							<button
								class="yn-btn"
								class:selected-no={!toolParamsCorrect}
								type="button"
								onclick={() => (toolParamsCorrect = false)}
							>
								{m.review_no()}
							</button>
						</div>
					</div>
					<div class="yes-no-row">
						<span>{m.review_answer_faithful()}</span>
						<div class="yes-no-buttons">
							<button
								class="yn-btn"
								class:selected-yes={toolAnswerFaithful}
								type="button"
								onclick={() => (toolAnswerFaithful = true)}
							>
								{m.review_yes()}
							</button>
							<button
								class="yn-btn"
								class:selected-no={!toolAnswerFaithful}
								type="button"
								onclick={() => (toolAnswerFaithful = false)}
							>
								{m.review_no()}
							</button>
						</div>
					</div>
				</div>

				<div class="actions">
					<button class="primary-btn" type="button" disabled={submitting} onclick={advance}>
						{m.review_confirm()}
					</button>
				</div>
			{:else if detail.currentTask.kind === 'dataset_correction'}
				{@const task = detail.currentTask}
				<div class="question-box">
					<div class="question-label">{m.review_question_label()}</div>
					<p class="question-text">{task.question}</p>
				</div>

				<div class="info-box">
					<div class="question-label">{m.review_original_answer_label()}</div>
					<p class="question-text">{task.originalAnswer}</p>
				</div>

				<label class="section-label" for="correction">{m.review_correction_label()}</label>
				<textarea
					id="correction"
					rows="3"
					placeholder={m.review_correction_placeholder()}
					bind:value={correctionText}
				></textarea>

				<div class="actions">
					<button class="secondary-btn" type="button" disabled={submitting} onclick={advance}>
						{m.review_confirm_as_is()}
					</button>
					<button class="primary-btn" type="button" disabled={submitting || !correctionText.trim()} onclick={advance}>
						{m.review_save_correction()}
					</button>
				</div>
			{:else if detail.currentTask.kind === 'benchmark_validation'}
				{@const task = detail.currentTask}
				<div class="question-box">
					<div class="question-label">{m.review_scenario_label()}</div>
					<p class="question-text">{task.scenario}</p>
				</div>
				<div class="info-box">
					<div class="question-label">{m.review_expected_outcome_label()}</div>
					<p class="question-text">{task.expectedOutcome}</p>
				</div>
				<div class="info-box">
					<div class="question-label">{m.review_model_outcome_label()}</div>
					<p class="question-text">{task.modelOutcome}</p>
				</div>

				<p class="section-label">{m.review_benchmark_correct_label()}</p>
				<div class="actions">
					<button class="secondary-btn" type="button" disabled={submitting} onclick={advance}>
						{m.review_no()}
					</button>
					<button class="primary-btn" type="button" disabled={submitting} onclick={advance}>
						{m.review_yes()}
					</button>
				</div>
			{/if}

			<div class="footer-row">
				<button class="skip-btn" type="button" disabled={submitting} onclick={advance}>
					{m.review_skip()}
				</button>
				<span class="reviewer-line">
					{m.review_reviewer_line({ name: detail.reviewerName, role: detail.reviewerRoleLabel })}
				</span>
			</div>
		</div>
	{/if}
</div>

<style>
	.page {
		width: 100%;
	}

	.back-btn {
		background: none;
		border: none;
		color: #6b7280;
		font-size: 14px;
		cursor: pointer;
		padding: 0;
		margin-bottom: 16px;
	}

	.back-btn:hover {
		color: #1f2328;
	}

	.status-text {
		font-size: 14px;
		color: #6b7280;
	}

	.status-text.error {
		color: #b91c1c;
	}

	.card {
		background: #ffffff;
		border: 1px solid #d9d3c4;
		border-radius: 16px;
		padding: 32px;
	}

	.header {
		display: flex;
		justify-content: space-between;
		align-items: flex-start;
		margin-bottom: 24px;
		gap: 16px;
	}

	h1 {
		margin: 0;
		font-size: 24px;
		font-weight: 700;
		color: #1f2328;
	}

	.pipeline-name {
		margin: 4px 0 8px;
		font-size: 14px;
		color: #6b7280;
	}

	.phase-badge {
		display: inline-block;
		background: #eaf1fb;
		color: #1e5c9c;
		font-size: 13px;
		font-weight: 600;
		padding: 6px 14px;
		border-radius: 999px;
	}

	.counter {
		font-size: 14px;
		color: #6b7280;
		white-space: nowrap;
	}

	.question-box,
	.info-box {
		background: #ece7dc;
		border: 1px solid #d9d3c4;
		border-radius: 12px;
		padding: 16px 20px;
		margin-bottom: 16px;
	}

	.question-label {
		font-size: 13px;
		color: #6b7280;
		margin-bottom: 6px;
	}

	.question-text {
		margin: 0;
		font-size: 15px;
		color: #1f2328;
		line-height: 1.5;
	}

	.tool-name {
		margin: 0 0 4px;
		font-size: 15px;
		font-weight: 700;
		color: #1f2328;
	}

	.tool-params {
		margin: 0;
		font-size: 13px;
		color: #6b7280;
	}

	.section-label {
		display: block;
		margin: 0 0 12px;
		font-size: 14px;
		color: #6b7280;
	}

	.pair-row {
		display: flex;
		gap: 16px;
		margin-bottom: 8px;
	}

	.pair-card {
		flex: 1;
		background: #ffffff;
		border: 1px solid #d9d3c4;
		border-radius: 12px;
		padding: 20px;
		display: flex;
		flex-direction: column;
		gap: 12px;
	}

	.pair-card h3 {
		margin: 0;
		font-size: 15px;
		font-weight: 700;
		color: #1f2328;
	}

	.pair-card p {
		margin: 0;
		flex: 1;
		font-size: 14px;
		color: #1f2328;
		line-height: 1.5;
	}

	.yes-no-rows {
		display: flex;
		flex-direction: column;
		gap: 10px;
		margin-bottom: 20px;
	}

	.yes-no-row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		background: #ece7dc;
		border: 1px solid #d9d3c4;
		border-radius: 10px;
		padding: 12px 18px;
		font-size: 14px;
		color: #1f2328;
	}

	.yes-no-buttons {
		display: flex;
		gap: 8px;
	}

	.yn-btn {
		padding: 8px 20px;
		font-size: 14px;
		font-weight: 700;
		border: 1px solid #d9d3c4;
		border-radius: 8px;
		background: #ffffff;
		color: #1f2328;
		cursor: pointer;
	}

	.yn-btn.selected-yes {
		background: #1a7a4c;
		border-color: #1a7a4c;
		color: #ffffff;
	}

	.yn-btn.selected-no {
		background: #ffffff;
		border-color: #b91c1c;
		color: #b91c1c;
	}

	textarea {
		width: 100%;
		box-sizing: border-box;
		padding: 12px 14px;
		font-size: 15px;
		border: 1px solid #c9c3b4;
		border-radius: 8px;
		font-family: inherit;
		margin-bottom: 20px;
		resize: vertical;
	}

	.actions {
		display: flex;
		justify-content: flex-end;
		gap: 10px;
		margin-bottom: 8px;
	}

	.secondary-btn {
		padding: 12px 20px;
		font-size: 14px;
		font-weight: 600;
		color: #1f2328;
		background: #ffffff;
		border: 1px solid #d9d3c4;
		border-radius: 8px;
		cursor: pointer;
		flex: 1;
	}

	.primary-btn {
		padding: 12px 20px;
		font-size: 14px;
		font-weight: 700;
		color: #ffffff;
		background: #1e5c9c;
		border: none;
		border-radius: 8px;
		cursor: pointer;
		flex: 1;
	}

	.secondary-btn:disabled,
	.primary-btn:disabled {
		opacity: 0.6;
		cursor: not-allowed;
	}

	.footer-row {
		display: flex;
		justify-content: space-between;
		align-items: center;
		margin-top: 28px;
	}

	.skip-btn {
		padding: 10px 18px;
		font-size: 14px;
		color: #1f2328;
		background: #ffffff;
		border: 1px solid #d9d3c4;
		border-radius: 8px;
		cursor: pointer;
	}

	.reviewer-line {
		font-size: 13px;
		color: #6b7280;
	}

	.empty-state {
		text-align: center;
		padding: 40px 0;
	}

	.empty-state h2 {
		margin: 0 0 8px;
		font-size: 18px;
		color: #1f2328;
	}

	.empty-state p {
		margin: 0;
		font-size: 14px;
		color: #6b7280;
	}
</style>
