export type JobStatus =
	| 'waiting'
	| 'paused'
	| 'ready'
	| 'in_progress'
	| 'completed'
	| 'errored'
	| 'archived';

export type PluginType =
	| 'distillation'
	| 'rag'
	| 'finetune_lora'
	| 'dpo'
	| 'tool_use'
	| 'evaluation'
	| 'guardrails'
	| 'population'
	| 'deployment';

/**
 * Dettaglio di un job asincrono lanciato all'interno di una fase di una pipeline.
 * Tutti i job hanno uno stato e possono avere un progresso percentuale opzionale.
 * Non vengono mai cancellati ma restano in DB per consultazione futura e storia dei job.
 * Quando si fa un restart di una fase, i job precedenti restano in DB (status 'archived')
 * e ne viene creato uno nuovo.
 * I job sono asincroni lato backend: il loro stato può cambiare indipendentemente
 * dalle azioni dell'utente, quindi la UI deve fare polling per restare sincronizzata.
 *
 * Transizioni valide:
 * - waiting     -> ready      evento esterno (lato client o backend)
 * - waiting     -> paused     click "Interrompi" da parte dell'utente
 * - waiting     -> archived   restart della fase da parte dell'utente
 * - paused      -> ready      click "Riprendi" da parte dell'utente
 * - paused      -> archived   restart della fase da parte dell'utente
 * - ready       -> in_progress   avvio del job (backend)
 * - ready       -> archived   restart della fase da parte dell'utente
 * - in_progress -> paused     click "Interrompi" da parte dell'utente (conferma richiesta)
 * - in_progress -> completed  completamento del job (backend)
 * - in_progress -> errored    errore del job (backend)
 * - in_progress -> archived   restart della fase da parte dell'utente
 * - completed   -> archived   restart della fase da parte dell'utente
 * - errored     -> archived   restart della fase da parte dell'utente
 * - archived    -> (nessuna transizione)
 *
 * Nota: "Interrompi" è possibile da 'waiting' e da 'in_progress' (non da 'ready',
 * stato transitorio di dispatch). Riprendere un job interrotto durante l'esecuzione
 * lo riporta a 'ready' e poi 'in_progress' SENZA azzerare il progresso già fatto.
 */
export type JobDetail = {
	id: string;
	name: string;
	status: JobStatus;
	pluginType: PluginType;
	progressPercent?: number;
	pipelineId: string;
	phaseIndex: number;
	// Dove sta girando: valorizzato solo per fasi "pesanti" che hanno chiesto la scelta
	// locale/cloud all'avvio (vedi ComputeLocation in domain/pipeline.ts).
	location?: 'local' | 'cloud';
	// Quando il job è passato a 'in_progress' (ISO 8601 UTC) — per calcolare il
	// tempo effettivo trascorso lato client, in tempo reale.
	startedAt?: string;
};

// Mappa PipelinePhaseType -> PluginType per sapere quale plugin lanciare per ogni fase.
import type { PipelinePhaseType } from './pipeline';

export const PHASE_TO_PLUGIN: Record<PipelinePhaseType, PluginType> = {
	distillation: 'distillation',
	fine_tuning: 'finetune_lora',
	rag: 'rag',
	rlhf_dpo: 'dpo',
	tool_use: 'tool_use',
	evaluation: 'evaluation',
	guardrails: 'guardrails',
	population: 'population',
	deployment: 'deployment'
};
