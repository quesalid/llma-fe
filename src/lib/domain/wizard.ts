import type { Criticality } from './modelClass';
import type { ComputeUnavailableReason, TaskProfileLanguage } from './pipeline';

export type AgentModelTier = 'fast' | 'balanced' | 'max_quality';

export const AGENT_MODEL_TIERS: AgentModelTier[] = ['fast', 'balanced', 'max_quality'];

// Un modello student del catalogo (GET /api/student-models), sincronizzato
// dal backend con Hugging Face. id = repo HF, es. "Qwen/Qwen3-8B".
export type StudentModelOption = {
	id: string;
	paramsBillion: number;
	license: string | null;
	gated: boolean;
	downloads: number;
	// Se il fine-tuning di questo modello può girare sulla GPU del worker locale.
	localAvailable: boolean;
	localStrategy: string | null;
	localUnavailableReason: ComputeUnavailableReason | null;
};

export type StudentModelTierCatalog = {
	default: string | null; // null = nessun modello disponibile per il tier
	options: StudentModelOption[]; // i più scaricati prima
};

export type StudentModelCatalog = {
	tiers: Record<AgentModelTier, StudentModelTierCatalog>;
	lastSyncedAt: string | null;
	syncing: boolean; // sincronizzazione con Hugging Face in corso
	syncError: string | null;
};

// Nomi di modelli/brand: non tradotti, restano uguali in tutte le lingue.
export type TeacherModelOption =
	| 'gpt-4o'
	| 'claude-opus'
	| 'gemini-1-5-pro'
	| 'deepseek-v3'
	| 'mistral-large'
	| 'kimi-k2';

export const TEACHER_MODEL_OPTIONS: TeacherModelOption[] = [
	'gpt-4o',
	'claude-opus',
	'gemini-1-5-pro',
	'deepseek-v3',
	'mistral-large',
	'kimi-k2'
];

export const TEACHER_MODEL_DISPLAY_NAME: Record<TeacherModelOption, string> = {
	'gpt-4o': 'GPT-4o',
	'claude-opus': 'Claude Opus',
	'gemini-1-5-pro': 'Gemini 1.5 Pro',
	'deepseek-v3': 'DeepSeek V3',
	'mistral-large': 'Mistral Large',
	'kimi-k2': 'Kimi K2'
};

export type WizardCorpusFile = {
	name: string;
	sizeBytes: number;
};

export type NewPipelineDraft = {
	name: string;
	description: string; // scopo dell'agente nel profilo del compito
	audience: string;
	language: TaskProfileLanguage;
	exampleRequestsText: string; // una richiesta d'esempio per riga
	criticality: Criticality;
	modelTier: AgentModelTier;
	// Modello student scelto per ciascun tier: si ricorda la scelta anche
	// passando da un tier all'altro. Si invia solo quello del tier selezionato.
	agentModelByTier: Partial<Record<AgentModelTier, string>>;
	corpusFileNames: string[];
	teacherModel: TeacherModelOption;
	teacherApiKey: string;
	budget: number; // in valuta locale (EUR)
};

export function emptyDraft(): NewPipelineDraft {
	return {
		name: '',
		description: '',
		audience: '',
		language: 'it',
		exampleRequestsText: '',
		criticality: 'medium',
		modelTier: 'balanced',
		agentModelByTier: {},
		corpusFileNames: [],
		teacherModel: 'gpt-4o',
		teacherApiKey: '',
		budget: 100
	};
}
