import * as m from '$lib/paraglide/messages.js';
import type { PipelineStatus, PipelinePhaseType, ReviewQueueType } from './pipeline';

export function pipelineStatusLabel(status: PipelineStatus): string {
	switch (status) {
		case 'suspended':
			return m.home_status_suspended();
		case 'in_progress':
			return m.home_status_in_progress();
		case 'errored':
			return m.home_status_errored();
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

export function updatedDaysAgoLabel(daysAgo: number): string {
	return daysAgo === 0 ? m.home_updated_today() : m.home_updated_days_ago({ days: daysAgo });
}
