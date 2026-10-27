import type { Criticality, ModelClass } from './modelClass';

export type PopulationVariantCost = {
	index: number; // corrisponde a ClassMember.index ("Variante N")
	cost: number; // EUR — formattare con costLabel()
	discarded: boolean;
};

export type PopulationCostSummary = {
	totalCost: number;
	variants: PopulationVariantCost[];
};

// Fase Deployment: non ha soglie/gate, produce artefatti finali da rendere
// disponibili (modello ottimizzato, pacchetto distribuibile, certificato).
// merged_model: il modello finale del deployment reale (adapter fuso, 16 bit, non quantizzato).
export type ArtifactType = 'quantized_model' | 'merged_model' | 'package' | 'certificate';

export type PhaseArtifact = {
	type: ArtifactType;
	value: string; // es. nome file, dimensione, hash — testo libero, NON tradotto
};

export type DeploymentFormat = 'cloud_endpoint' | 'docker_container' | 'weights_only';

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
	| 'cancelled'
	| 'paused';

export type PipelinePhaseType =
	| 'distillation'
	| 'fine_tuning'
	| 'rag'
	| 'rlhf_dpo'
	| 'tool_use'
	| 'evaluation'
	| 'guardrails'
	| 'population'
	| 'deployment';

export type ReviewQueueType =
	| 'dataset_correction' // Fase 2 · Fine-tuning
	| 'preference_dpo' // Fase 3 · RLHF/DPO
	| 'tool_validation' // Fase 4 · Tool use (semi-automatica)
	| 'benchmark_validation'; // Fase 5 · Valutazione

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
	'population',
	'deployment'
];

export type ThresholdStatus = 'above' | 'at_limit' | 'below';

// Vocabolario fisso delle metriche mostrabili per fase (dipende dal tipo di fase,
// ma è comune a tutte le pipeline) — tradotto con metricTypeLabel() in domain/labels.ts.
export type MetricType =
	| 'model_compression'
	| 'accuracy_loss'
	| 'inference_latency'
	| 'win_rate_vs_baseline_sft'
	| 'expected_calibration_error'
	| 'correct_abstention_rate'
	| 'recall_at_10'
	| 'win_rate_vs_human_reference'
	| 'test_scenario_coverage'
	| 'variants_used'
	| 'variants_discarded'
	| 'faithfulness_rag'
	// Provvisorie, dal fine-tuning reale: in attesa della valutazione con
	// giudice che servirà per win rate, calibrazione e astensione corretta.
	| 'eval_loss'
	| 'perplexity_improvement'
	// Dalla fase di valutazione reale (risposte confrontate con quelle attese).
	| 'answer_accuracy'
	| 'win_rate_vs_base_model'
	// Dalla distillazione reale: coppie generate dal teacher e sua spesa stimata.
	| 'synthetic_pairs'
	| 'benchmark_recall'
	| 'fact_coverage'
	| 'adapter_gain'
	| 'tool_selection_accuracy'
	| 'tool_argument_validity'
	| 'tool_hallucinated_calls'
	| 'tool_task_completion'
	| 'tool_unsafe_actions'
	| 'guardrail_violation_rate'
	| 'guardrail_false_refusals'
	| 'guardrail_abstention'
	| 'teacher_cost';

export type PhaseMetric = {
	type: MetricType;
	value: string; // valore già formattato (es. "71%", "0.04"), NON tradotto
	thresholdStatus: ThresholdStatus;
};

export type PipelinePhaseDetail = {
	index: number;
	phaseType: PipelinePhaseType;
	status: PipelineStatus;
	// Il titolo NON è più un campo dati: si deriva sempre da phaseType con
	// phaseTitleLabel() in domain/labels.ts, così è tradotto automaticamente.
	// Quando status === 'in_progress', il progresso reale e lo stato "fine" (waiting/
	// ready/in_progress/paused) si ottengono dal job associato via GET
	// /api/pipelines/:id/phases/:index/job — non sono più campi di questo tipo.
	// Anche "backend" non è più qui: è un'informazione di sistema, vedi lo store
	// $lib/stores/backend.svelte.ts (endpoint /api/backend).
	description?: string; // testo libero, NON tradotto
	estimatedMinutes?: number;
	// Costo cloud effettivamente sostenuto per questa fase (somma di tutti i job
	// cloud eseguiti su di essa, anche attraverso più tentativi/rerun). In EUR,
	// NON tradotto in sé — va formattato con costLabel() in domain/labels.ts.
	cloudCostIncurred?: number;
	// Presente solo sulla fase Popolazione una volta concluso il merge: riepilogo
	// del costo totale della classe e del costo per singola variante (anche per
	// quelle eliminate prima del completamento).
	populationCostSummary?: PopulationCostSummary;
	// Presenti solo sulla fase Deployment una volta completata: non ci sono soglie
	// da superare, solo artefatti prodotti e resi disponibili.
	artifacts?: PhaseArtifact[];
	// Parametri di configurazione della fase (default all'avvio, modificabili
	// tramite il bottone "Impostazioni" finché la fase non è mai stata avviata).
	// Chiave/valore generici perché variano per tipo di fase.
	phaseConfig: Record<string, string | number>;
	// Bloccata SOLO mentre la fase è effettivamente in esecuzione (in_progress o
	// paused) — evita di cambiare i parametri a metà di un run. Un Riesegui la
	// riporta a 'todo' e sblocca di nuovo la configurazione, perché magari i
	// parametri precedenti hanno prodotto una metrica insoddisfacente e l'utente
	// vuole correggerli prima di ripartire.
	configLocked: boolean;
	// Formato di export scelto dall'utente prima di avviare il Deployment (vedi
	// DeploymentFormat sotto). Assente finché la scelta non è stata fatta.
	deploymentFormat?: DeploymentFormat;
	// presenti per fasi concluse (completed, gate_passed, errored, ecc.)
	metrics?: PhaseMetric[];
};

export type PipelineDetail = {
	id: string;
	name: string;
	description: string; // testo libero, NON tradotto — impostata nel wizard, fase Dominio
	currentPhaseIndex: number;
	phases: PipelinePhaseDetail[];
	// Criticità del dominio applicativo: determina il numero di varianti consigliato
	// in fase di Popolazione (vedi recommendedClassSize() in domain/modelClass.ts).
	criticality: Criticality;
	// Repo HF del modello student scelto nel wizard (es. "Qwen/Qwen3-8B"), tra
	// quelli del livello Veloce/Bilanciato/Massima qualità — vedi StudentModelCatalog
	// in domain/wizard.ts.
	agentModel: string;
	// Nome del modello teacher scelto nel wizard (le credenziali API non sono
	// esposte qui: restano solo lato mock/server).
	teacherModel: string;
	// Budget totale assegnato alla pipeline, in valuta locale — formattare con costLabel().
	budget: number;
	// Presente solo dopo aver avviato la fase Popolazione con più di una variante.
	modelClass?: ModelClass;
	// Profilo del compito (backend lib/task_profile.py), completo dei default.
	taskProfile?: TaskProfile;
};

// Profilo del compito: le fasi ne ricavano ciò che dipende dal compito
// (tipi di esempio, scenari degli strumenti). Testo libero, NON tradotto.
export type TaskProfile = {
	purpose: string;
	audience: string;
	language: TaskProfileLanguage;
	exampleRequests: string[];
};

export type TaskProfileLanguage = 'it' | 'en' | 'de' | 'es' | 'fr' | 'pt' | 'zh';

export const TASK_PROFILE_LANGUAGES: TaskProfileLanguage[] = ['it', 'en', 'de', 'es', 'fr', 'pt', 'zh'];

// Nomi delle lingue nella lingua stessa: uguali in tutte le traduzioni.
export const TASK_PROFILE_LANGUAGE_NAMES: Record<string, string> = {
	it: 'Italiano',
	en: 'English',
	de: 'Deutsch',
	es: 'Español',
	fr: 'Français',
	pt: 'Português',
	zh: '中文'
};

export const MAX_EXAMPLE_REQUESTS = 20;

// Una richiesta d'esempio per riga, senza righe vuote.
export function requestsFromText(text: string): string[] {
	return text
		.split('\n')
		.map((line) => line.trim())
		.filter(Boolean)
		.slice(0, MAX_EXAMPLE_REQUESTS);
}

// Fasi computazionalmente pesanti: prima di avviarle (rerun o avanzamento) si chiede
// all'utente dove eseguirle (locale vs cloud), mostrando tempo stimato e costo cloud.
export const HEAVY_PHASE_TYPES: PipelinePhaseType[] = ['fine_tuning', 'rlhf_dpo'];
// Fasi che richiedono una GPU: prima di avviarle si verifica la disponibilità locale.
// se il backend locale non ha una GPU disponibile, si forza l'esecuzione in cloud.
export const NEED_GPU_PHASE_TYPES: PipelinePhaseType[] = ['distillation','fine_tuning','rag', 'rlhf_dpo','tool_use','evaluation'];

export type ComputeLocation = 'local' | 'cloud';

// Perché una location non può eseguire la fase (detail dei 422 di .../start,
// e ...UnavailableReason di compute-estimate). `code` si traduce con
// computeUnavailableReasonLabel() in domain/labels.ts; `message` è la
// spiegazione del backend, solo in italiano: si usa per i codici non noti.
export type ComputeUnavailableReason = {
	code: string;
	message: string;
};

export type ComputeEstimate = {
	localAvailable: boolean; // false: modello troppo grande per la GPU, nessuna GPU, worker spento, ...
	localUnavailableReason?: ComputeUnavailableReason | null;
	// Strategia e VRAM stimata se la fase può girare in locale (es. "qlora_4bit", 46.3).
	localStrategy?: string | null;
	localEstimatedVramGb?: number | null;
	localEstimatedMinutes: number;
	// Assente con un backend che non lo calcola (es. i mock): cloud disponibile.
	cloudAvailable?: boolean;
	cloudUnavailableReason?: ComputeUnavailableReason | null;
	// La GPU cloud su cui girerebbe la fase (es. "NVIDIA L4"), se disponibile.
	cloudGpu?: string | null;
	cloudEstimatedMinutes: number;
	cloudCostEstimate: number; // in EUR — formattare con costLabel() in domain/labels.ts
};

// Vero se questa fase deve sempre mostrare il modale di scelta calcolo (fasi pesanti),
// indipendentemente dalla disponibilità di una GPU sul backend.
export function needsComputeModal(phaseType: PipelinePhaseType, gpuAvailable: boolean): boolean {
	if (HEAVY_PHASE_TYPES.includes(phaseType)) return true;
	if (NEED_GPU_PHASE_TYPES.includes(phaseType) && !gpuAvailable) return true;
	return false;
}

// Per il percorso "silenzioso" (nessun modale mostrato): dove va eseguita la fase.
// undefined = non serve GPU, non è né locale né cloud in senso rilevante.
export function decideComputeLocation(
	phaseType: PipelinePhaseType,
	gpuAvailable: boolean
): ComputeLocation | undefined {
	if (!NEED_GPU_PHASE_TYPES.includes(phaseType)) return undefined;
	return gpuAvailable ? 'local' : 'cloud';
}

// Riepilogo a fine pipeline (schermata pre-deploy e pannello di risultato del
// Deployment): win rate finale, faithfulness del RAG, costo totale sostenuto.
export type PipelineSummaryMetrics = {
	winRate: string | null;
	faithfulness: string | null;
	totalCost: number;
};

export function pipelineSummaryMetrics(phases: PipelinePhaseDetail[]): PipelineSummaryMetrics {
	function findMetric(phaseType: PipelinePhaseType, metricType: MetricType): string | null {
		const phase = phases.find((p) => p.phaseType === phaseType);
		return phase?.metrics?.find((mt) => mt.type === metricType)?.value ?? null;
	}

	// Con i runner reali win rate e faithfulness li misura la fase Valutazione
	// (teacher come giudice); nella simulazione stanno in Fine-tuning e RAG.
	const winRate =
		findMetric('rlhf_dpo', 'win_rate_vs_human_reference') ??
		findMetric('fine_tuning', 'win_rate_vs_baseline_sft') ??
		findMetric('evaluation', 'win_rate_vs_baseline_sft');
	const faithfulness = findMetric('rag', 'faithfulness_rag') ?? findMetric('evaluation', 'faithfulness_rag');
	const totalCost = phases.reduce(
		(sum, p) => sum + (p.cloudCostIncurred ?? 0) + (p.populationCostSummary?.totalCost ?? 0),
		0
	);

	return { winRate, faithfulness, totalCost };
}

// Fasi che seguono il flusso generico "Impostazioni + Avvia esplicito". Popolazione
// e Deployment ne restano fuori: hanno già una loro schermata dedicata prima
// dell'avvio (scelta varianti / formato di export).
export const SIMPLE_START_PHASE_TYPES: PipelinePhaseType[] = [
	'distillation',
	'fine_tuning',
	'rag',
	'rlhf_dpo',
	'tool_use',
	'evaluation',
	'guardrails'
];

// Definizione di un singolo parametro di fase: tipo di controllo UI, default,
// vincoli (min/max per i numerici, opzioni per i select). Descrizione e range
// mostrati in pagina sono tradotti tramite domain/labels.ts — qui ci sono solo
// dati, mai testo per l'utente.
export type PhaseParamType = 'number' | 'text' | 'select';

export type PhaseParamDef = {
	key: string;
	type: PhaseParamType;
	default: string | number;
	min?: number; // solo per 'number'
	max?: number; // solo per 'number'
	step?: number; // solo per 'number'
	options?: string[]; // solo per 'select' — valori NON tradotti, le etichette sì
};

// Schema completo per fase, da "Parametri di default per fase" (documento di
// lavoro separato da HLD/Specifica Tecnico-Funzionale, non ancora in baseline —
// stesso status delle soglie di gate in DEC-01: prima proposta plausibile, da
// confermare). Il documento numera le fasi con RAG=1 e Fine-tuning=2, invertito
// rispetto al nostro PHASE_ORDER (fine_tuning=1, rag=2) — i parametri sono
// assegnati per TIPO di fase (contenuto della tabella), non per il numero scritto
// nel documento. "Modello student" (fase 0) non è qui: è già deciso dal
// modello scelto nel wizard (livello Veloce/Bilanciato/Massima qualità).
export const PHASE_PARAM_SCHEMA: Record<PipelinePhaseType, PhaseParamDef[]> = {
	distillation: [
		{ key: 'generation_mode', type: 'select', default: 'piano', options: ['piano', 'libero'] },
		// "auto" = tipi di domanda proposti dal teacher; altrimenti "nome: descrizione; ..." (vedi il report).
		{ key: 'example_types', type: 'text', default: 'auto' },
		{ key: 'hyperparameters', type: 'select', default: 'auto', options: ['auto', 'manual'] },
		{ key: 'num_synthetic_prompts', type: 'number', default: 3000, min: 1000, max: 10000 },
		{ key: 'teacher_temperature', type: 'number', default: 0.9, min: 0.7, max: 1.1, step: 0.1 },
		{ key: 'learning_rate', type: 'number', default: 0.00002, min: 0.00001, max: 0.00005 },
		{ key: 'epochs', type: 'number', default: 3, min: 1, max: 5 },
		{ key: 'batch_size', type: 'text', default: 'auto' }, // range "tipicamente 4-32" è solo indicativo: il default è auto-rilevato, non un numero fisso
		{ key: 'seed', type: 'text', default: 'random' } // range "intero qualsiasi": nessun vincolo sensato da applicare
	],
	rag: [
		{ key: 'chunk_mode', type: 'select', default: 'sezioni', options: ['sezioni', 'finestra'] },
		{ key: 'chunk_size', type: 'number', default: 512, min: 256, max: 1024 },
		{ key: 'chunk_overlap', type: 'number', default: 50, min: 0, max: 100 },
		{ key: 'top_k', type: 'number', default: 5, min: 3, max: 10 },
		{ key: 'reranking_enabled', type: 'select', default: 'active', options: ['active', 'inactive'] },
		{ key: 'hybrid_search', type: 'select', default: 'active', options: ['active', 'inactive'] },
		{ key: 'section_expansion', type: 'select', default: 'active', options: ['active', 'inactive'] },
		{ key: 'min_similarity_threshold', type: 'number', default: 0.7, min: 0.5, max: 0.85, step: 0.05 }
	],
	fine_tuning: [
		{ key: 'lora_rank', type: 'number', default: 16, min: 8, max: 64 },
		{ key: 'lora_alpha', type: 'number', default: 32, min: 16, max: 64 },
		{ key: 'learning_rate', type: 'number', default: 0.0001, min: 0.00005, max: 0.0003 },
		{ key: 'epochs', type: 'number', default: 3, min: 2, max: 5 },
		{
			key: 'target_layers',
			type: 'select',
			default: 'attention_only',
			options: ['attention_only', 'attention_mlp']
		},
		{ key: 'case_answers', type: 'select', default: 'complete', options: ['complete', 'originali'] }
	],
	rlhf_dpo: [
		{ key: 'beta', type: 'number', default: 0.1, min: 0.05, max: 0.3, step: 0.01 },
		{ key: 'learning_rate', type: 'number', default: 0.000005, min: 0.000001, max: 0.00001 },
		{ key: 'min_pairs_before_training', type: 'number', default: 150, min: 50, max: 300 },
		{
			key: 'judge',
			type: 'select',
			default: 'mixed',
			options: ['teacher_as_judge', 'human_reviewer', 'mixed']
		},
		{ key: 'epochs', type: 'number', default: 1, min: 1, max: 2 }
	],
	tool_use: [
		{ key: 'test_prompts_per_tool', type: 'number', default: 30, min: 15, max: 50 },
		{
			key: 'review_confidence_threshold',
			type: 'number',
			default: 0.7,
			min: 0.6,
			max: 0.8,
			step: 0.05
		},
		{ key: 'teacher_budget_eur', type: 'number', default: 2.5, min: 0.5, max: 10, step: 0.5 }
	],
	evaluation: [
		{ key: 'benchmark_size', type: 'number', default: 150, min: 80, max: 300 },
		{ key: 'benchmark_split', type: 'select', default: 'sviluppo', options: ['sviluppo', 'verifica', 'tutto'] },
		{ key: 'tool_benchmark_per_tool', type: 'number', default: 10, min: 2, max: 20 },
		{ key: 'min_improvement_over_baseline_pct', type: 'number', default: 10, min: 5, max: 15 }
	],
	guardrails: [
		{
			key: 'abstention_confidence_threshold',
			type: 'number',
			default: 0.65,
			min: 0.55,
			max: 0.75,
			step: 0.05
		},
		{ key: 'sensitive_categories', type: 'text', default: 'harmful_content,personal_data,prompt_injection' }, // "Set base, estendibile per dominio": elenco libero, non un range numerico
		{
			key: 'violation_behavior',
			type: 'select',
			default: 'human_escalation',
			options: ['human_escalation', 'block', 'auto_correct']
		}
	],
	population: [],
	deployment: []
};

// Derivati dallo schema sopra: { chiave: default } per fase, usato alla
// creazione della pipeline (vedi GLOBAL_PHASE_DEFAULTS in handlers.ts).
export const DEFAULT_PHASE_CONFIG: Record<PipelinePhaseType, Record<string, string | number>> =
	Object.fromEntries(
		Object.entries(PHASE_PARAM_SCHEMA).map(([phaseType, params]) => [
			phaseType,
			Object.fromEntries(params.map((p) => [p.key, p.default]))
		])
	) as Record<PipelinePhaseType, Record<string, string | number>>;
