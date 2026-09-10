import type { PipelineStatus, ThresholdStatus } from './pipeline';
import type { JobStatus } from './job';

// Colori NON tradotti (non passano da Paraglide) — sono presentazione, non testo.
// Raggruppati per famiglia semantica: verde = successo, rosso = fallimento/scarto,
// ambra = richiede attenzione, blu = attività in corso, grigio = inattivo/neutro.
export function pipelineStatusColor(status: PipelineStatus): string {
	switch (status) {
		case 'todo':
			return '#e2ded2';
		case 'in_progress':
			return '#cfe0f5';
		case 'in_review_queue':
			return '#e3d6f5';
		case 'gate_passed':
			return '#d6ead9';
		case 'completed':
			return '#a8dab5';
		case 'to_rerun':
			return '#f3d9a4';
		case 'skipped':
			return '#d9d3c4';
		case 'cancelled':
			return '#c9c3b4';
		case 'errored':
			return '#f5d4d9';
		case 'invalidated':
			return '#eab0ba';
		case 'paused':
			return '#f3d9a4';
	}
}

// Stessa palette semantica applicata alle soglie delle metriche di fase.
export function thresholdStatusColor(status: ThresholdStatus): string {
	switch (status) {
		case 'above':
			return '#d6ead9';
		case 'at_limit':
			return '#f3d9a4';
		case 'below':
			return '#f5d4d9';
	}
}

export function thresholdStatusTextColor(status: ThresholdStatus): string {
	switch (status) {
		case 'above':
			return '#1a7a4c';
		case 'at_limit':
			return '#8a5a1f';
		case 'below':
			return '#b91c1c';
	}
}

// Stessa palette semantica applicata allo stato dei job asincroni.
export function jobStatusColor(status: JobStatus): string {
	switch (status) {
		case 'waiting':
			return '#e2ded2';
		case 'ready':
			return '#e3d6f5';
		case 'in_progress':
			return '#cfe0f5';
		case 'paused':
			return '#f3d9a4';
		case 'completed':
			return '#a8dab5';
		case 'errored':
			return '#f5d4d9';
		case 'archived':
			return '#d9d3c4';
	}
}
