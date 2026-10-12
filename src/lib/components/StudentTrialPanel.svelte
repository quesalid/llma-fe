<script lang="ts">
	import { onDestroy, onMount } from 'svelte';
	import * as m from '$lib/paraglide/messages.js';
	import { apiErrorMessage, apiFetch } from '$lib/api/client';
	import type { ComputeEstimate, ComputeLocation } from '$lib/domain/pipeline';
	import { costLabel } from '$lib/domain/labels';
	import ComputeChoiceModal from '$lib/components/ComputeChoiceModal.svelte';

	// Analisi preliminare (backend lib/student_trial.py): prova rapida di più
	// taglie dello student sul benchmark, con RAG e senza addestramento, prima
	// della distillazione. È la "fase" di indice -1: si stima, si avvia e si
	// segue con gli stessi endpoint delle fasi.
	const TRIAL_INDEX = -1;

	type Candidate = { id: string; paramsBillion?: number; params_billion?: number };
	type CandidateResult = {
		id: string;
		paramsBillion: number;
		accuracy: number;
		faithfulness: number | null;
		abstention: number | null;
		falseAbstention: number | null;
		ece: number;
		failed: string[];
		passed: boolean;
	};
	type TrialState = {
		currentStudent: string;
		studentChangeable: boolean;
		proposedCandidates: Candidate[];
		trial: null | {
			status: string;
			candidates: Candidate[];
			report: null | { candidates: CandidateResult[]; recommended: string; reason: string; judged: boolean };
			cloudCostIncurred: number | null;
			jobStatus: string | null;
			progressPercent: number | null;
			errorMessage: string | null;
		};
	};

	let {
		pipelineId,
		gpuType,
		onStudentChanged
	}: { pipelineId: string; gpuType: string; onStudentChanged: () => void } = $props();

	let trialState = $state<TrialState | null>(null);
	let error = $state('');
	let busy = $state(false);
	let estimate = $state<ComputeEstimate | null>(null);
	let timer: ReturnType<typeof setInterval> | null = null;

	let running = $derived(
		trialState?.trial?.jobStatus === 'waiting' ||
			trialState?.trial?.jobStatus === 'ready' ||
			trialState?.trial?.jobStatus === 'in_progress'
	);
	let report = $derived(trialState?.trial?.report ?? null);
	let candidates = $derived(trialState?.trial?.candidates ?? trialState?.proposedCandidates ?? []);
	let visible = $derived(!!trialState && (trialState.studentChangeable || !!trialState.trial));

	function size(c: Candidate): number {
		return c.paramsBillion ?? c.params_billion ?? 0;
	}

	function pct(value: number | null): string {
		return value === null ? '—' : `${Math.round(value * 100)}%`;
	}

	function metricLabel(name: string): string {
		switch (name) {
			case 'accuracy':
				return m.student_trial_col_accuracy();
			case 'faithfulness':
				return m.student_trial_col_faithfulness();
			case 'abstention':
				return m.student_trial_col_abstention();
			case 'falseAbstention':
				return m.student_trial_col_false_abstention();
			default:
				return name;
		}
	}

	async function detailMessage(res: Response, fallback: string): Promise<string> {
		// Il backend spiega i 409 con una stringa (es. "la distillazione è già partita").
		try {
			const body = await res.clone().json();
			if (typeof body?.detail === 'string' && res.status === 409) return body.detail;
		} catch {
			// corpo non JSON
		}
		return apiErrorMessage(res, fallback);
	}

	async function load() {
		try {
			const res = await apiFetch(`/api/pipelines/${pipelineId}/student-trial`);
			if (res.ok) trialState = await res.json();
		} catch {
			// riprova al prossimo giro
		}
	}

	async function startTrial() {
		busy = true;
		error = '';
		try {
			const prepared = await apiFetch(`/api/pipelines/${pipelineId}/student-trial/prepare`, {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ candidates: candidates.map((c) => c.id) })
			});
			if (!prepared.ok) {
				error = await detailMessage(prepared, m.student_trial_error_generic());
				return;
			}
			trialState = await prepared.json();
			const res = await apiFetch(`/api/pipelines/${pipelineId}/phases/${TRIAL_INDEX}/compute-estimate`);
			if (!res.ok) {
				error = await apiErrorMessage(res, m.student_trial_error_generic());
				return;
			}
			estimate = await res.json();
		} finally {
			busy = false;
		}
	}

	async function confirmLocation(location: ComputeLocation) {
		estimate = null;
		busy = true;
		try {
			const res = await apiFetch(`/api/pipelines/${pipelineId}/phases/${TRIAL_INDEX}/start`, {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ location })
			});
			if (!res.ok) error = await apiErrorMessage(res, m.student_trial_error_generic());
			await load();
		} finally {
			busy = false;
		}
	}

	async function choose(modelId: string) {
		busy = true;
		error = '';
		try {
			const res = await apiFetch(`/api/pipelines/${pipelineId}/student-trial/choose`, {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ modelId })
			});
			if (!res.ok) {
				error = await detailMessage(res, m.student_trial_error_generic());
				return;
			}
			trialState = await res.json();
			onStudentChanged();
		} finally {
			busy = false;
		}
	}

	onMount(() => {
		load();
		timer = setInterval(() => {
			if (running) load();
		}, 5000);
	});
	onDestroy(() => timer && clearInterval(timer));
</script>

{#if visible && trialState}
	<section class="trial" aria-labelledby="trial-title">
		<h2 id="trial-title">{m.student_trial_title()}</h2>
		<p class="intro">{m.student_trial_intro()}</p>
		<p class="current">{m.student_trial_current({ model: trialState.currentStudent })}</p>

		{#if error}
			<p class="error" role="alert">⚠ {error}</p>
		{/if}

		{#if running}
			<div class="progress" role="status">
				{#if trialState.trial?.jobStatus === 'in_progress'}
					<span>{m.student_trial_running({ percent: trialState.trial?.progressPercent ?? 0 })}</span>
					<div class="bar"><div style="width:{trialState.trial?.progressPercent ?? 0}%"></div></div>
				{:else}
					<span>{m.student_trial_waiting()}</span>
				{/if}
			</div>
		{:else if report}
			<table>
				<thead>
					<tr>
						<th>{m.student_trial_col_model()}</th>
						<th>{m.student_trial_col_size()}</th>
						<th>{m.student_trial_col_accuracy()}</th>
						<th>{m.student_trial_col_faithfulness()}</th>
						<th>{m.student_trial_col_abstention()}</th>
						<th>{m.student_trial_col_false_abstention()}</th>
						<th>{m.student_trial_col_outcome()}</th>
						<th></th>
					</tr>
				</thead>
				<tbody>
					{#each report.candidates as r (r.id)}
						<tr class:recommended={r.id === report.recommended}>
							<td>
								{r.id}
								{#if r.id === report.recommended}<span class="badge">{m.student_trial_recommended()}</span>{/if}
							</td>
							<td>{r.paramsBillion}B</td>
							<td>{pct(r.accuracy)}</td>
							<td>{pct(r.faithfulness)}</td>
							<td>{pct(r.abstention)}</td>
							<td>{pct(r.falseAbstention)}</td>
							<td class:ok={r.passed} class:ko={!r.passed}>
								{r.passed
									? m.student_trial_passed()
									: m.student_trial_not_passed({ metrics: r.failed.map(metricLabel).join(', ') })}
							</td>
							<td>
								{#if r.id === trialState.currentStudent}
									<span class="in-use">{m.student_trial_in_use()}</span>
								{:else if trialState.studentChangeable}
									<button type="button" class="link-btn" disabled={busy} onclick={() => choose(r.id)}>
										{m.student_trial_use()}
									</button>
								{/if}
							</td>
						</tr>
					{/each}
				</tbody>
			</table>
			<p class="reason">{report.reason}</p>
			{#if !report.judged}<p class="note">{m.student_trial_no_judge()}</p>{/if}
			{#if trialState.trial?.cloudCostIncurred}
				<p class="note">{m.student_trial_cost({ cost: costLabel(trialState.trial.cloudCostIncurred) })}</p>
			{/if}
		{:else if trialState.trial?.jobStatus === 'errored'}
			<p class="error">{m.student_trial_failed({ message: trialState.trial.errorMessage ?? '' })}</p>
		{:else}
			<p class="candidates">
				{m.student_trial_candidates()}: {candidates.map((c) => `${c.id} (${size(c)}B)`).join(' · ')}
			</p>
		{/if}

		{#if !trialState.studentChangeable}
			<p class="note">{m.student_trial_locked()}</p>
		{:else if !running}
			<div class="actions">
				<button type="button" class="primary-btn" disabled={busy || candidates.length === 0} onclick={startTrial}>
					{report || trialState.trial?.jobStatus === 'errored' ? m.student_trial_restart() : m.student_trial_start()}
				</button>
			</div>
		{/if}
	</section>
{/if}

{#if estimate}
	<ComputeChoiceModal
		phaseLabel={m.student_trial_title()}
		{estimate}
		{gpuType}
		onConfirm={confirmLocation}
		onCancel={() => (estimate = null)}
	/>
{/if}

<style>
	.trial {
		background: #ffffff;
		border: 1px solid #d9d3c4;
		border-radius: 12px;
		padding: 18px 20px;
		margin-bottom: 20px;
	}
	h2 {
		margin: 0 0 6px;
		font-size: 17px;
		color: #1f2328;
	}
	.intro,
	.current,
	.candidates,
	.reason,
	.note {
		margin: 4px 0;
		font-size: 14px;
		color: #4b5563;
	}
	.note {
		font-size: 13px;
		color: #6b7280;
	}
	.error {
		color: #b42318;
		font-size: 14px;
	}
	.progress {
		margin: 10px 0;
		font-size: 14px;
	}
	.bar {
		height: 8px;
		background: #ece7dc;
		border-radius: 4px;
		margin-top: 6px;
		overflow: hidden;
	}
	.bar div {
		height: 100%;
		background: #1e5c9c;
	}
	table {
		width: 100%;
		border-collapse: collapse;
		margin: 12px 0 8px;
		font-size: 13px;
	}
	th,
	td {
		text-align: left;
		padding: 6px 8px;
		border-bottom: 1px solid #ece7dc;
	}
	tr.recommended {
		background: #eaf1fb;
	}
	.badge {
		margin-left: 6px;
		font-size: 11px;
		font-weight: 700;
		color: #1e5c9c;
	}
	.ok {
		color: #1a7a4c;
	}
	.ko {
		color: #b42318;
	}
	.in-use {
		font-size: 12px;
		color: #6b7280;
	}
	.link-btn {
		background: none;
		border: none;
		color: #1e5c9c;
		font-weight: 600;
		cursor: pointer;
		padding: 0;
	}
	.actions {
		display: flex;
		justify-content: flex-end;
		margin-top: 10px;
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
	}
	.primary-btn:disabled {
		opacity: 0.6;
		cursor: not-allowed;
	}
	@media (max-width: 720px) {
		table {
			display: block;
			overflow-x: auto;
		}
	}
</style>
