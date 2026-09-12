import type { PipelineStatus } from './pipeline';

export type Criticality = 'low' | 'medium' | 'high';

// Sottoinsieme di PipelineStatus effettivamente usato per un membro della classe
// (le pipeline dei singoli membri coprono solo fine_tuning..guardrails, indici 1-6).
export type ClassMemberStatus = Extract<PipelineStatus, 'in_progress' | 'completed' | 'errored'>;

export type ClassMember = {
	id: string;
	index: number; // "Variante 1", "Variante 2", ... — 1-based
	status: ClassMemberStatus;
	currentPhaseIndex: number; // 1 (fine_tuning) .. 6 (guardrails)
	attempts: number;
};

export type ModelClass = {
	recommendedSize: number;
	size: number;
	members: ClassMember[];
	discardedCount: number;
	mergeStatus: 'pending' | 'completed';
};

// Range di fasi che ogni membro della classe attraversa nella propria pipeline
// (la distillazione del modello base è condivisa/già fatta, population/deployment
// sono a livello di pipeline, non di singolo membro).
export const CLASS_MEMBER_PHASE_RANGE: [number, number] = [1, 6];

export function recommendedClassSize(criticality: Criticality): number {
	switch (criticality) {
		case 'high':
			return 3;
		case 'medium':
			return 2;
		case 'low':
			return 1;
	}
}
