export type PipelineStatus =
	| 'invalidated'
	| 'in_progress'
	| 'errored'
	| 'todo'
	| 'completed'
	| 'in_review_queue'
	| 'gate_passed'
	| 'to_rerun'
	| 'skipped'
	| 'cancelled';

export type PipelinePhaseType =
	| 'distillation'
	| 'fine_tuning'
	| 'rag'
	| 'rlhf_dpo'
	| 'tool_use'
	| 'evaluation'
	| 'guardrails'
	| 'population';

export type ReviewQueueType = 'preference_dpo' | 'benchmark_validation';

// Ordine fisso delle fasi in ogni pipeline: l'indice nell'array corrisponde
// all'indice mostrato nella UI (0 · Distillazione, 1 · Fine-tuning, ecc.)
export const PHASE_ORDER: PipelinePhaseType[] = [
	'distillation',
	'fine_tuning',
	'rag',
	'rlhf_dpo',
	'tool_use',
	'evaluation',
	'guardrails',
	'population'
];

export type ThresholdStatus = 'above' | 'at_limit' | 'below';

export type PhaseMetric = {
	label: string; // nome della metrica, testo libero, NON tradotto (dominio-specifico)
	value: string; // valore già formattato (es. "71%", "0.04"), NON tradotto
	thresholdStatus: ThresholdStatus;
};

export type PipelinePhaseDetail = {
	index: number;
	phaseType: PipelinePhaseType;
	status: PipelineStatus;
	title: string; // es. "Fine-tuning su casi reali" — testo libero, NON tradotto
	// presenti solo quando status === 'in_progress'
	description?: string; // testo libero, NON tradotto
	progressPercent?: number;
	backend?: string; // testo libero, NON tradotto
	estimatedMinutes?: number;
	// presenti per fasi concluse (completed, gate_passed, errored, ecc.)
	metrics?: PhaseMetric[];
};

export type PipelineDetail = {
	id: string;
	name: string;
	currentPhaseIndex: number;
	phases: PipelinePhaseDetail[];
};
