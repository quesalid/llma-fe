export type PipelineStatus = 'suspended' | 'in_progress' | 'errored';

export type PipelinePhaseType = 'fine_tuning' | 'rlhf_dpo' | 'evaluation';

export type ReviewQueueType = 'preference_dpo' | 'benchmark_validation';
