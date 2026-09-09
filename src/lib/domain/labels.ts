import * as m from '$lib/paraglide/messages.js';
import type {
	PipelineStatus,
	PipelinePhaseType,
	ReviewQueueType,
	ThresholdStatus
} from './pipeline';
import { daysSince } from '$lib/utils/time';

export function pipelineStatusLabel(status: PipelineStatus): string {
	switch (status) {
		case 'invalidated':
			return m.home_status_invalidated();
		case 'in_progress':
			return m.home_status_in_progress();
		case 'errored':
			return m.home_status_errored();
		case 'todo':
			return m.home_status_todo();
		case 'completed':
			return m.home_status_completed();
		case 'in_review_queue':
			return m.home_status_in_review_queue();
		case 'gate_passed':
			return m.home_status_gate_passed();
		case 'to_rerun':
			return m.home_status_to_rerun();
		case 'skipped':
			return m.home_status_skipped();
		case 'cancelled':
			return m.home_status_cancelled();
	}
}

export function pipelinePhaseLabel(phase: PipelinePhaseType): string {
	switch (phase) {
		case 'fine_tuning':
			return m.phase_fine_tuning();
		case 'rlhf_dpo':
			return m.phase_rlhf_dpo();
		case 'evaluation':
			return m.phase_evaluation();
		case 'distillation':
			return m.phase_distillation();
		case 'rag':
			return m.phase_rag();
		case 'tool_use':
			return m.phase_tool_use();
		case 'guardrails':
			return m.phase_guardrails();
		case 'population':
			return m.phase_population();
	}
}

export function reviewQueueLabel(queue: ReviewQueueType): string {
	switch (queue) {
		case 'preference_dpo':
			return m.queue_preference_dpo();
		case 'benchmark_validation':
			return m.queue_benchmark_validation();
	}
}

// "Fase 3" con il numero interpolato — il numero non cambia tra lingue, solo la parola "Fase".
export function phaseNumberLabel(number: number): string {
	return m.phase_number({ number });
}

// "0 · Distillazione" — per la sidebar della pagina di dettaglio pipeline.
export function phaseIndexLabel(index: number, phaseType: PipelinePhaseType): string {
	return `${index} · ${pipelinePhaseLabel(phaseType)}`;
}

export function updatedAtLabel(isoDate: string): string {
	const days = daysSince(isoDate);
	return days === 0 ? m.home_updated_today() : m.home_updated_days_ago({ days });
}

export function estimatedTimeLabel(minutes: number): string {
	return m.pipeline_estimated_time({ minutes });
}

export function thresholdStatusLabel(status: ThresholdStatus): string {
	switch (status) {
		case 'above':
			return m.threshold_above();
		case 'at_limit':
			return m.threshold_at_limit();
		case 'below':
			return m.threshold_below();
	}
}

// Titolo del pannello di riepilogo per una fase conclusa (tutti gli stati tranne 'todo' e 'in_progress').
export function phaseResultTitle(status: PipelineStatus): string {
	switch (status) {
		case 'completed':
			return m.phase_result_title_completed();
		case 'gate_passed':
			return m.phase_result_title_gate_passed();
		case 'errored':
			return m.phase_result_title_errored();
		case 'to_rerun':
			return m.phase_result_title_to_rerun();
		case 'skipped':
			return m.phase_result_title_skipped();
		case 'cancelled':
			return m.phase_result_title_cancelled();
		case 'invalidated':
			return m.phase_result_title_invalidated();
		case 'in_review_queue':
			return m.phase_result_title_in_review_queue();
		default:
			return pipelineStatusLabel(status);
	}
}

// Messaggio descrittivo del pannello di riepilogo, coerente col titolo sopra.
export function phaseResultMessage(status: PipelineStatus): string {
	switch (status) {
		case 'completed':
			return m.phase_result_message_completed();
		case 'gate_passed':
			return m.phase_result_message_gate_passed();
		case 'errored':
			return m.phase_result_message_errored();
		case 'to_rerun':
			return m.phase_result_message_to_rerun();
		case 'skipped':
			return m.phase_result_message_skipped();
		case 'cancelled':
			return m.phase_result_message_cancelled();
		case 'invalidated':
			return m.phase_result_message_invalidated();
		case 'in_review_queue':
			return m.phase_result_message_in_review_queue();
		default:
			return '';
	}
}
