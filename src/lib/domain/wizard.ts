import type { Criticality } from './modelClass';

export type AgentModelTier = 'fast' | 'balanced' | 'max_quality';

export const AGENT_MODEL_TIERS: AgentModelTier[] = ['fast', 'balanced', 'max_quality'];

// Mappatura interna livello -> modello specifico. Non viene mai mostrata
// all'utente: sceglie solo "Veloce/Bilanciato/Massima qualità".
export const AGENT_MODEL_BY_TIER: Record<AgentModelTier, string> = {
	fast: 'phi-mini-instruct',
	balanced: 'llama-70b-instruct',
	max_quality: 'llama-405b-instruct'
};

// Nomi di modelli/brand: non tradotti, restano uguali in tutte le lingue.
export type TeacherModelOption = 'gpt-4o' | 'claude-opus' | 'gemini-1-5-pro';

export const TEACHER_MODEL_OPTIONS: TeacherModelOption[] = [
	'gpt-4o',
	'claude-opus',
	'gemini-1-5-pro'
];

export const TEACHER_MODEL_DISPLAY_NAME: Record<TeacherModelOption, string> = {
	'gpt-4o': 'GPT-4o',
	'claude-opus': 'Claude Opus',
	'gemini-1-5-pro': 'Gemini 1.5 Pro'
};

export type WizardCorpusFile = {
	name: string;
	progressPercent: number; // 0-100, simulato lato client
};

export type NewPipelineDraft = {
	name: string;
	description: string;
	criticality: Criticality;
	modelTier: AgentModelTier;
	corpusFileNames: string[];
	teacherModel: TeacherModelOption;
	teacherApiKey: string;
	budget: number; // in valuta locale (EUR)
};

export function emptyDraft(): NewPipelineDraft {
	return {
		name: '',
		description: '',
		criticality: 'medium',
		modelTier: 'balanced',
		corpusFileNames: [],
		teacherModel: 'gpt-4o',
		teacherApiKey: '',
		budget: 100
	};
}
