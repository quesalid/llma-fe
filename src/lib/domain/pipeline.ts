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
export type ArtifactType = 'quantized_model' | 'package' | 'certificate';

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
	| 'faithfulness_rag';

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
	// Modello agente interno, derivato dal livello scelto nel wizard (Veloce/
	// Bilanciato/Massima qualità) — vedi AGENT_MODEL_BY_TIER in domain/wizard.ts.
	agentModel: string;
	// Nome del modello teacher scelto nel wizard (le credenziali API non sono
	// esposte qui: restano solo lato mock/server).
	teacherModel: string;
	// Budget totale assegnato alla pipeline, in valuta locale — formattare con costLabel().
	budget: number;
	// Presente solo dopo aver avviato la fase Popolazione con più di una variante.
	modelClass?: ModelClass;
};

// Fasi computazionalmente pesanti: prima di avviarle (rerun o avanzamento) si chiede
// all'utente dove eseguirle (locale vs cloud), mostrando tempo stimato e costo cloud.
export const HEAVY_PHASE_TYPES: PipelinePhaseType[] = ['fine_tuning', 'rlhf_dpo'];
// Fasi che richiedono una GPU: prima di avviarle si verifica la disponibilità locale.
// se il backend locale non ha una GPU disponibile, si forza l'esecuzione in cloud.
export const NEED_GPU_PHASE_TYPES: PipelinePhaseType[] = ['distillation','fine_tuning','rag', 'rlhf_dpo','tool_use','evaluation'];

export type ComputeLocation = 'local' | 'cloud';

export type ComputeEstimate = {
	localAvailable: boolean; // false se il backend non ha una GPU: si forza il cloud
	localEstimatedMinutes: number;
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

	const winRate =
		findMetric('rlhf_dpo', 'win_rate_vs_human_reference') ??
		findMetric('fine_tuning', 'win_rate_vs_baseline_sft');
	const faithfulness = findMetric('rag', 'faithfulness_rag');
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

// Parametri di default per fase, popolati alla creazione della pipeline. Solo
// presentazione/demo — nomi e valori NON tradotti (sono chiavi tecniche).
// Valori da "Parametri di default per fase" (documento di lavoro separato da HLD/
// Specifica Tecnico-Funzionale, non ancora in baseline — stesso status delle
// soglie di gate in DEC-01: prima proposta plausibile, da confermare).
// Nota: il documento numera le fasi con RAG=1 e Fine-tuning=2, invertito rispetto
// al nostro PHASE_ORDER (fine_tuning=1, rag=2) — i parametri sono assegnati per
// TIPO di fase (contenuto della tabella), non per il numero scritto nel documento.
// Alcuni campi del documento sono descrittivi/compositi (es. "modello student",
// "categorie sensibili monitorate") e non semplici valori numerici/testuali: sono
// stati omessi o semplificati in una singola stringa per restare compatibili con
// l'editor generico chiave/valore.
export const DEFAULT_PHASE_CONFIG: Record<PipelinePhaseType, Record<string, string | number>> = {
	distillation: {
		num_synthetic_prompts: 3000,
		teacher_temperature: 0.9,
		learning_rate: 0.00002,
		epochs: 3,
		batch_size: 'auto',
		seed: 'random'
	},
	rag: {
		chunk_size: 512,
		chunk_overlap: 50,
		top_k: 5,
		reranking_enabled: 'true',
		min_similarity_threshold: 0.7
	},
	fine_tuning: {
		lora_rank: 16,
		lora_alpha: 32,
		learning_rate: 0.0001,
		epochs: 3,
		target_layers: 'q_proj,v_proj'
	},
	rlhf_dpo: {
		beta: 0.1,
		learning_rate: 0.000005,
		min_pairs_before_training: 150,
		judge: 'teacher_as_judge_with_human_sampling',
		epochs: 1
	},
	tool_use: {
		test_prompts_per_tool: 30,
		review_confidence_threshold: 0.7
	},
	evaluation: {
		benchmark_size: 150,
		min_improvement_over_baseline_pct: 10
	},
	guardrails: {
		abstention_confidence_threshold: 0.65,
		sensitive_categories: 'harmful_content,personal_data',
		violation_behavior: 'human_escalation'
	},
	population: {},
	deployment: {}
};
