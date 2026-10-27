import * as m from '$lib/paraglide/messages.js';
import { getLocale } from '$lib/paraglide/runtime.js';
import type {
	PipelineStatus,
	PipelinePhaseType,
	ReviewQueueType,
	ThresholdStatus,
	MetricType,
	ArtifactType,
	DeploymentFormat,
	PhaseParamDef,
	ComputeUnavailableReason
} from './pipeline';
import type { JobStatus, PluginType } from './job';
import type { Criticality } from './modelClass';
import type { AgentModelTier, StudentModelOption } from './wizard';
import { daysSince } from '$lib/utils/time';

export function pipelineStatusLabel(status: PipelineStatus): string {
	switch (status) {
		case 'invalidated':
			return m.home_status_invalidated();
		case 'in_progress':
			return m.home_status_in_progress();
		case 'errored':
			return m.home_status_errored();
		case 'todo':
			return m.home_status_todo();
		case 'completed':
			return m.home_status_completed();
		case 'in_review_queue':
			return m.home_status_in_review_queue();
		case 'gate_passed':
			return m.home_status_gate_passed();
		case 'to_rerun':
			return m.home_status_to_rerun();
		case 'skipped':
			return m.home_status_skipped();
		case 'cancelled':
			return m.home_status_cancelled();
		case 'paused':
			return m.home_status_paused();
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
		case 'distillation':
			return m.phase_distillation();
		case 'rag':
			return m.phase_rag();
		case 'tool_use':
			return m.phase_tool_use();
		case 'guardrails':
			return m.phase_guardrails();
		case 'population':
			return m.phase_population();
		case 'deployment':
			return m.phase_deployment();
	}
}

// Didascalia estesa per l'intestazione del pannello di dettaglio (es. "Fine-tuning su casi reali").
// Deriva sempre da phaseType, quindi è tradotta automaticamente — non è più un campo dati.
export function phaseTitleLabel(phase: PipelinePhaseType): string {
	switch (phase) {
		case 'distillation':
			return m.phase_title_distillation();
		case 'fine_tuning':
			return m.phase_title_fine_tuning();
		case 'rag':
			return m.phase_title_rag();
		case 'rlhf_dpo':
			return m.phase_title_rlhf_dpo();
		case 'tool_use':
			return m.phase_title_tool_use();
		case 'evaluation':
			return m.phase_title_evaluation();
		case 'guardrails':
			return m.phase_title_guardrails();
		case 'population':
			return m.phase_title_population();
		case 'deployment':
			return m.phase_title_deployment();
	}
}

export function reviewQueueLabel(queue: ReviewQueueType): string {
	switch (queue) {
		case 'dataset_correction':
			return m.queue_dataset_correction();
		case 'preference_dpo':
			return m.queue_preference_dpo();
		case 'tool_validation':
			return m.queue_tool_validation();
		case 'benchmark_validation':
			return m.queue_benchmark_validation();
	}
}

// "Fase 3" con il numero interpolato — il numero non cambia tra lingue, solo la parola "Fase".
export function phaseNumberLabel(number: number): string {
	return m.phase_number({ number });
}

// "0 · Distillazione" — per la sidebar della pagina di dettaglio pipeline.
export function phaseIndexLabel(index: number, phaseType: PipelinePhaseType): string {
	return `${index} · ${pipelinePhaseLabel(phaseType)}`;
}

export function updatedAtLabel(isoDate: string): string {
	const days = daysSince(isoDate);
	return days === 0 ? m.home_updated_today() : m.home_updated_days_ago({ days });
}

export function estimatedTimeLabel(minutes: number): string {
	return m.pipeline_estimated_time({ minutes });
}

// "12s" oppure "2m 15s" — tempo effettivo trascorso dall'avvio del job, aggiornato
// lato client ogni secondo mentre la fase è in esecuzione.
export function elapsedTimeLabel(totalSeconds: number): string {
	const minutes = Math.floor(totalSeconds / 60);
	const seconds = totalSeconds % 60;
	if (minutes === 0) return m.pipeline_elapsed_seconds({ seconds });
	return m.pipeline_elapsed_minutes_seconds({ minutes, seconds });
}

// "~2h 10min" oppure "~8 min" — usata nel modale di scelta locale/cloud.
export function computeDurationLabel(minutes: number): string {
	if (minutes < 60) return m.compute_duration_minutes({ minutes });
	const hours = Math.floor(minutes / 60);
	const rest = minutes % 60;
	return m.compute_duration_hours_minutes({ hours, minutes: rest });
}

// Motivo per cui la fase non può girare in una location (JobErrorCode del
// backend). Un codice non ancora tradotto qui ripiega sul messaggio del
// backend, che è solo in italiano ma almeno spiega il problema.
export function computeUnavailableReasonLabel(reason: ComputeUnavailableReason): string {
	switch (reason.code) {
		case 'no_local_worker':
			return m.compute_reason_no_local_worker();
		case 'no_gpu':
			return m.compute_reason_no_gpu();
		case 'model_not_supported_locally':
			return m.compute_reason_model_not_supported_locally();
		case 'insufficient_vram':
			return m.compute_reason_insufficient_vram();
		case 'no_local_runner':
			return m.compute_reason_no_local_runner();
		case 'backend_not_available':
			return m.compute_reason_backend_not_available();
		case 'unknown_student_model':
			return m.compute_reason_unknown_student_model();
		case 'student_model_not_available':
			return m.compute_reason_student_model_not_available();
		default:
			return reason.message;
	}
}

// Formattazione valuta corretta per lingua (virgola/punto, posizione del simbolo)
// tramite Intl, invece di una stringa fissa — usata sia per la stima che per il
// costo cloud effettivamente sostenuto.
export function costLabel(amountEur: number): string {
	return new Intl.NumberFormat(getLocale(), { style: 'currency', currency: 'EUR' }).format(
		amountEur
	);
}

export function criticalityLabel(criticality: Criticality): string {
	switch (criticality) {
		case 'low':
			return m.criticality_low();
		case 'medium':
			return m.criticality_medium();
		case 'high':
			return m.criticality_high();
	}
}

export function artifactTypeLabel(type: ArtifactType): string {
	switch (type) {
		case 'quantized_model':
			return m.artifact_quantized_model();
		case 'merged_model':
			return m.artifact_merged_model();
		case 'package':
			return m.artifact_package();
		case 'certificate':
			return m.artifact_certificate();
	}
}

export function agentModelTierLabel(tier: AgentModelTier): string {
	switch (tier) {
		case 'fast':
			return m.wizard_tier_fast();
		case 'balanced':
			return m.wizard_tier_balanced();
		case 'max_quality':
			return m.wizard_tier_max_quality();
	}
}

// "Qwen/Qwen3-8B · 8,2B (predefinito)" — voce della select del modello
// student nel wizard. Il nome del repo HF non si traduce.
export function studentModelOptionLabel(option: StudentModelOption, isDefault: boolean): string {
	const params = new Intl.NumberFormat(getLocale(), { maximumFractionDigits: 1 }).format(option.paramsBillion);
	const label = `${option.id} · ${params}B`;
	return isDefault ? `${label} ${m.wizard_model_default_suffix()}` : label;
}

export function agentModelTierDescription(tier: AgentModelTier): string {
	switch (tier) {
		case 'fast':
			return m.wizard_tier_fast_description();
		case 'balanced':
			return m.wizard_tier_balanced_description();
		case 'max_quality':
			return m.wizard_tier_max_quality_description();
	}
}

// "Avvia con 1 variante" vs "Avvia con 3 varianti" — singolare/plurale gestito
// esplicitamente (il message-format plugin di Paraglide non fa pluralizzazione ICU).
export function populationStartButtonLabel(n: number): string {
	return n === 1 ? m.population_start_button_one() : m.population_start_button_other({ n });
}

// "Variante 2 — In corso — Fase 4 · Tool use" ecc., per la riga di un membro
// della classe nella schermata di popolazione.
export function classMemberStatusLabel(
	status: 'in_progress' | 'completed' | 'errored',
	phaseLabel: string,
	attempts: number
): string {
	switch (status) {
		case 'completed':
			return m.population_member_completed({ phaseLabel });
		case 'in_progress':
			return m.population_member_in_progress({ phaseLabel });
		case 'errored':
			return m.population_member_errored({ phaseLabel, attempts });
	}
}

export function thresholdStatusLabel(status: ThresholdStatus): string {
	switch (status) {
		case 'above':
			return m.threshold_above();
		case 'at_limit':
			return m.threshold_at_limit();
		case 'below':
			return m.threshold_below();
	}
}

export function metricTypeLabel(type: MetricType): string {
	switch (type) {
		case 'model_compression':
			return m.metric_model_compression();
		case 'accuracy_loss':
			return m.metric_accuracy_loss();
		case 'inference_latency':
			return m.metric_inference_latency();
		case 'win_rate_vs_baseline_sft':
			return m.metric_win_rate_vs_baseline_sft();
		case 'expected_calibration_error':
			return m.metric_expected_calibration_error();
		case 'correct_abstention_rate':
			return m.metric_correct_abstention_rate();
		case 'recall_at_10':
			return m.metric_recall_at_10();
		case 'win_rate_vs_human_reference':
			return m.metric_win_rate_vs_human_reference();
		case 'test_scenario_coverage':
			return m.metric_test_scenario_coverage();
		case 'variants_used':
			return m.metric_variants_used();
		case 'variants_discarded':
			return m.metric_variants_discarded();
		case 'faithfulness_rag':
			return m.metric_faithfulness_rag();
		case 'eval_loss':
			return m.metric_eval_loss();
		case 'perplexity_improvement':
			return m.metric_perplexity_improvement();
		case 'answer_accuracy':
			return m.metric_answer_accuracy();
		case 'win_rate_vs_base_model':
			return m.metric_win_rate_vs_base_model();
		case 'synthetic_pairs':
			return m.metric_synthetic_pairs();
		case 'benchmark_recall':
			return m.metric_benchmark_recall();
		case 'adapter_gain':
			return m.metric_adapter_gain();
		case 'tool_selection_accuracy':
			return m.metric_tool_selection_accuracy();
		case 'tool_argument_validity':
			return m.metric_tool_argument_validity();
		case 'tool_hallucinated_calls':
			return m.metric_tool_hallucinated_calls();
		case 'tool_task_completion':
			return m.metric_tool_task_completion();
		case 'tool_unsafe_actions':
			return m.metric_tool_unsafe_actions();
		case 'guardrail_violation_rate':
			return m.metric_guardrail_violation_rate();
		case 'guardrail_false_refusals':
			return m.metric_guardrail_false_refusals();
		case 'guardrail_abstention':
			return m.metric_guardrail_abstention();
		case 'fact_coverage':
			return m.metric_fact_coverage();
		case 'teacher_cost':
			return m.metric_teacher_cost();
	}
}

export function jobStatusLabel(status: JobStatus): string {
	switch (status) {
		case 'waiting':
			return m.job_status_waiting();
		case 'paused':
			return m.job_status_paused();
		case 'ready':
			return m.job_status_ready();
		case 'in_progress':
			return m.job_status_in_progress();
		case 'completed':
			return m.job_status_completed();
		case 'errored':
			return m.job_status_errored();
		case 'archived':
			return m.job_status_archived();
	}
}

export function pluginTypeLabel(type: PluginType): string {
	switch (type) {
		case 'distillation':
			return m.plugin_distillation();
		case 'rag':
			return m.plugin_rag();
		case 'finetune_lora':
			return m.plugin_finetune_lora();
		case 'dpo':
			return m.plugin_dpo();
		case 'tool_use':
			return m.plugin_tool_use();
		case 'evaluation':
			return m.plugin_evaluation();
		case 'guardrails':
			return m.plugin_guardrails();
		case 'population':
			return m.plugin_population();
		case 'deployment':
			return m.plugin_deployment();
	}
}

// Titolo del pannello di riepilogo per una fase conclusa (tutti gli stati tranne 'todo' e 'in_progress').
export function phaseResultTitle(status: PipelineStatus): string {
	switch (status) {
		case 'completed':
			return m.phase_result_title_completed();
		case 'gate_passed':
			return m.phase_result_title_gate_passed();
		case 'errored':
			return m.phase_result_title_errored();
		case 'to_rerun':
			return m.phase_result_title_to_rerun();
		case 'skipped':
			return m.phase_result_title_skipped();
		case 'cancelled':
			return m.phase_result_title_cancelled();
		case 'invalidated':
			return m.phase_result_title_invalidated();
		case 'in_review_queue':
			return m.phase_result_title_in_review_queue();
		default:
			return pipelineStatusLabel(status);
	}
}

// Messaggio descrittivo del pannello di riepilogo, coerente col titolo sopra.
export function phaseResultMessage(status: PipelineStatus): string {
	switch (status) {
		case 'completed':
			return m.phase_result_message_completed();
		case 'gate_passed':
			return m.phase_result_message_gate_passed();
		case 'errored':
			return m.phase_result_message_errored();
		case 'to_rerun':
			return m.phase_result_message_to_rerun();
		case 'skipped':
			return m.phase_result_message_skipped();
		case 'cancelled':
			return m.phase_result_message_cancelled();
		case 'invalidated':
			return m.phase_result_message_invalidated();
		case 'in_review_queue':
			return m.phase_result_message_in_review_queue();
		default:
			return '';
	}
}

export function deploymentFormatLabel(format: DeploymentFormat): string {
	switch (format) {
		case 'cloud_endpoint':
			return m.deployment_format_cloud_endpoint();
		case 'docker_container':
			return m.deployment_format_docker_container();
		case 'weights_only':
			return m.deployment_format_weights_only();
	}
}

// Accesso dinamico ai messaggi: con ~40 parametri su 7 fasi, scrivere uno switch
// per ciascuno sarebbe enorme e fragile. Le chiavi seguono una convenzione fissa
// (param_desc_<fase>_<parametro>, param_option_<fase>_<parametro>_<opzione>),
// generata comunque da Paraglide indipendentemente da come viene letta qui.
type MessageFn = (...args: any[]) => string;
function messageOrEmpty(key: string): string {
	const fn = (m as unknown as Record<string, MessageFn>)[key];
	return fn ? fn() : '';
}

// Descrizione del parametro (colonna "Descrizione" del documento di riferimento).
export function paramDescription(phaseType: PipelinePhaseType, key: string): string {
	return messageOrEmpty(`param_desc_${phaseType}_${key}`);
}

// Etichetta tradotta di un'opzione di un parametro 'select' (es. "active" -> "Attivo").
export function paramOptionLabel(phaseType: PipelinePhaseType, key: string, option: string): string {
	const label = messageOrEmpty(`param_option_${phaseType}_${key}_${option}`);
	return label || option;
}

// "Valori consigliati: 1.000–10.000" per i parametri numerici con min/max —
// i parametri 'select' non ne hanno bisogno (le opzioni stesse sono il vincolo).
export function paramRangeHint(def: PhaseParamDef): string {
	if (def.type !== 'number' || def.min === undefined || def.max === undefined) return '';
	return m.param_range_hint({ min: def.min, max: def.max });
}
