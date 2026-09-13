import type { ReviewQueueType } from './pipeline';

// Fase 2 · Fine-tuning — correzione del dataset (annotazione/validazione dei casi)
export type DatasetReviewTask = {
	kind: 'dataset_correction';
	question: string; // testo libero, NON tradotto — è contenuto del dataset
	originalAnswer: string; // testo libero, NON tradotto
};

// Fase 3 · RLHF/DPO — preferenza, confronto a coppie
export type PreferenceReviewTask = {
	kind: 'preference_dpo';
	question: string; // testo libero, NON tradotto
	responseA: string; // testo libero, NON tradotto
	responseB: string; // testo libero, NON tradotto
};

// Fase 4 · Tool use — validazione semi-automatica (il sistema pre-compila un
// giudizio, il revisore conferma o corregge)
export type ToolReviewTask = {
	kind: 'tool_validation';
	question: string; // testo libero, NON tradotto
	toolName: string; // testo libero, NON tradotto (nome funzione)
	toolParams: Record<string, string | number>; // NON tradotto
	finalAnswer: string; // testo libero, NON tradotto
	suggestedToolCorrect: boolean; // pre-giudizio del sistema, il revisore può cambiarlo
	suggestedParamsCorrect: boolean;
	suggestedAnswerFaithful: boolean;
};

// Fase 5 · Valutazione — validazione del benchmark di dominio prima del deployment
export type BenchmarkReviewTask = {
	kind: 'benchmark_validation';
	scenario: string; // testo libero, NON tradotto
	expectedOutcome: string; // testo libero, NON tradotto
	modelOutcome: string; // testo libero, NON tradotto
};

export type ReviewTask =
	| DatasetReviewTask
	| PreferenceReviewTask
	| ToolReviewTask
	| BenchmarkReviewTask;

export type ReviewQueueDetail = {
	pipelineId: string;
	pipelineName: string;
	phaseIndex: number;
	queueType: ReviewQueueType;
	reviewerName: string;
	reviewerRoleLabel: string; // testo libero, NON tradotto
	totalTasks: number;
	completedTasks: number;
	currentTask: ReviewTask | null; // null quando la coda è vuota
};
