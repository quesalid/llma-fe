import { http, HttpResponse, delay } from 'msw';
import type {
	PipelineStatus,
	PipelinePhaseType,
	ReviewQueueType,
	PipelinePhaseDetail,
	PipelineDetail,
	MetricType,
	ThresholdStatus,
	PhaseMetric,
	PhaseArtifact,
	DeploymentFormat,
	ComputeLocation
} from '$lib/domain/pipeline';
import {
	PHASE_ORDER,
	HEAVY_PHASE_TYPES,
	NEED_GPU_PHASE_TYPES,
	DEFAULT_PHASE_CONFIG,
	SIMPLE_START_PHASE_TYPES
} from '$lib/domain/pipeline';
import type { JobDetail } from '$lib/domain/job';

// Default globali "vivi": partono dai valori del documento di riferimento
// (DEFAULT_PHASE_CONFIG) ma possono essere promossi dall'utente da qualunque
// pipeline ("rendi default per le prossime pipeline"), quindi si aggiornano nel
// tempo. Ogni nuova pipeline eredita QUESTI valori, non la costante statica.
const GLOBAL_PHASE_DEFAULTS: Record<
	PipelinePhaseType,
	Record<string, string | number>
> = PHASE_ORDER.reduce(
	(acc, phaseType) => {
		acc[phaseType] = { ...DEFAULT_PHASE_CONFIG[phaseType] };
		return acc;
	},
	{} as Record<PipelinePhaseType, Record<string, string | number>>
);
import { PHASE_TO_PLUGIN } from '$lib/domain/job';
import type { Criticality, ClassMember, ModelClass } from '$lib/domain/modelClass';
import { recommendedClassSize, CLASS_MEMBER_PHASE_RANGE } from '$lib/domain/modelClass';
import { TEACHER_MODEL_DISPLAY_NAME } from '$lib/domain/wizard';
import type { ReviewTask, ReviewQueueDetail } from '$lib/domain/review';
import type {
	AgentModelTier,
	StudentModelCatalog,
	StudentModelOption,
	TeacherModelOption
} from '$lib/domain/wizard';

// Catalogo dei modelli student (GET /api/student-models): nel backend vero
// viene da Hugging Face, qui è un campione fisso. Il primo di ogni tier è il
// default.
function mockStudentModel(id: string, paramsBillion: number, license: string): StudentModelOption {
	return {
		id,
		paramsBillion,
		license,
		gated: false,
		downloads: 0,
		localAvailable: paramsBillion < 60,
		localStrategy: paramsBillion < 10 ? 'lora_16bit' : paramsBillion < 60 ? 'qlora_4bit' : null,
		localUnavailableReason:
			paramsBillion < 60
				? null
				: { code: 'insufficient_vram', message: 'La GPU locale non ha memoria sufficiente.' }
	};
}

const MOCK_STUDENT_MODELS: StudentModelCatalog = {
	tiers: {
		fast: {
			default: 'Qwen/Qwen3-8B',
			options: [
				mockStudentModel('Qwen/Qwen3-8B', 8.2, 'apache-2.0'),
				mockStudentModel('microsoft/Phi-3.5-mini-instruct', 3.8, 'mit'),
				mockStudentModel('mistralai/Mistral-7B-Instruct-v0.2', 7.2, 'apache-2.0')
			]
		},
		balanced: {
			default: 'Qwen/Qwen3-32B',
			options: [
				mockStudentModel('Qwen/Qwen3-32B', 32.8, 'apache-2.0'),
				mockStudentModel('microsoft/phi-4', 14.7, 'mit'),
				mockStudentModel('Qwen/Qwen2.5-72B-Instruct', 72.7, 'other')
			]
		},
		max_quality: {
			default: 'Qwen/Qwen3-235B-A22B',
			options: [mockStudentModel('Qwen/Qwen3-235B-A22B', 235.1, 'apache-2.0')]
		}
	},
	lastSyncedAt: new Date().toISOString(),
	syncing: false,
	syncError: null
};

// Helper solo per popolare il mock con date relative a "adesso" invece di valori assoluti fissi.
function daysAgoIso(days: number): string {
	const d = new Date();
	d.setUTCDate(d.getUTCDate() - days);
	return d.toISOString();
}

type OwnedPipeline = {
	id: string;
	name: string;
	status: PipelineStatus;
	phaseNumber: number;
	phaseType: PipelinePhaseType;
	updatedAt: string; // ISO 8601 UTC, come arriverebbe da un vero DB
	description: string; // testo libero, NON tradotto
};

type ReviewQueue = {
	id: string;
	name: string;
	pendingCount: number;
	queueType: ReviewQueueType;
	color: string;
	description: string; // testo libero, NON tradotto
};

type FakeUser = {
	email: string;
	password: string;
	name: string;
	isAdmin: boolean;
	isReviewer: boolean;
	reviewerRoleLabel?: string;
	ownedPipelines: OwnedPipeline[];
	reviewPipelines: ReviewQueue[];
};

const ADMIN_PIPELINES: OwnedPipeline[] = [
	{
		id: 'assistente-normativa-v3',
		name: 'assistente-normativa-v3',
		status: 'invalidated',
		phaseNumber: 3,
		phaseType: 'rlhf_dpo',
		updatedAt: daysAgoIso(2),
		description:
			'Assistente che risponde alle domande dei dipendenti su normativa interna e compliance, addestrato sul manuale aziendale e sui report di audit passati.'
	},
	{
		id: 'assistente-clienti-retail',
		name: 'assistente-clienti-retail',
		status: 'gate_passed',
		phaseNumber: 1,
		phaseType: 'fine_tuning',
		updatedAt: daysAgoIso(0),
		description:
			"Agente di supporto clienti per l'e-commerce retail: gestisce stato ordini, resi e domande sui prodotti."
	},
	{
		id: 'chatbot-hr-interno',
		name: 'chatbot-hr-interno',
		status: 'errored',
		phaseNumber: 5,
		phaseType: 'evaluation',
		updatedAt: daysAgoIso(6),
		description:
			'Chatbot HR interno per benefit, richieste di ferie e onboarding, integrato con la knowledge base delle risorse umane.'
	}
];

const REVIEWER_QUEUES: ReviewQueue[] = [
	{
		id: 'assistente-normativa-v3',
		name: 'assistente-normativa-v3',
		pendingCount: 20,
		queueType: 'preference_dpo',
		color: '#cfe0f5',
		description:
			'Assistente che risponde alle domande dei dipendenti su normativa interna e compliance, addestrato sul manuale aziendale e sui report di audit passati.'
	},
	{
		id: 'contratti-fornitori-eu',
		name: 'contratti-fornitori-eu',
		pendingCount: 15,
		queueType: 'tool_validation',
		color: '#f3d9a4',
		description:
			'Agente che redige e revisiona clausole contrattuali per fornitori UE confrontandole con i template standard del team legale.'
	},
	{
		id: 'assistente-clienti-retail',
		name: 'assistente-clienti-retail',
		pendingCount: 8,
		queueType: 'dataset_correction',
		color: '#e3d6f5',
		description:
			"Agente di supporto clienti per l'e-commerce retail: gestisce stato ordini, resi e domande sui prodotti."
	}
];

// --- Task di revisione per coda (in-memory, generati alla prima richiesta) ---

const REVIEW_TASK_POOLS = new Map<string, ReviewTask[]>();
const REVIEW_QUEUE_TOTALS = new Map<string, number>();

const QUEUE_TYPE_TO_PHASE_TYPE: Record<ReviewQueue['queueType'], PipelinePhaseType> = {
	dataset_correction: 'fine_tuning',
	preference_dpo: 'rlhf_dpo',
	tool_validation: 'tool_use',
	benchmark_validation: 'evaluation'
};

function buildFakeTask(queueType: ReviewQueue['queueType'], i: number): ReviewTask {
	switch (queueType) {
		case 'preference_dpo':
			return {
				kind: 'preference_dpo',
				question: `Un cliente chiede se può recedere dal contratto dopo ${14 + i} giorni dalla firma. Cosa rispondo?`,
				responseA:
					'Sì, può farlo entro 14 giorni dalla firma per legge. Dopo 20 giorni il diritto di recesso non è più esercitabile, salvo diversa clausola.',
				responseB:
					'In genere sì, i clienti possono sempre recedere entro un mese dalla firma del contratto secondo le normative vigenti.'
			};
		case 'tool_validation':
			return {
				kind: 'tool_validation',
				question: "Calcola l'acconto IRES su 120.000 euro, aliquota 24%",
				toolName: 'calcola_acconto_ires',
				toolParams: { reddito_imponibile: 120000, aliquota: 0.24 },
				finalAnswer: "L'acconto IRES dovuto è di 28.800 euro.",
				suggestedToolCorrect: true,
				suggestedParamsCorrect: true,
				suggestedAnswerFaithful: true
			};
		case 'dataset_correction':
			return {
				kind: 'dataset_correction',
				question: `Qual è la policy di reso per un ordine consegnato ${5 + i} giorni fa?`,
				originalAnswer:
					'Puoi restituire il prodotto entro 30 giorni dalla consegna, purché sia integro e nella confezione originale.'
			};
		case 'benchmark_validation':
			return {
				kind: 'benchmark_validation',
				scenario: `Caso di test #${i + 1}: richiesta di chiarimento su una clausola di forza maggiore.`,
				expectedOutcome:
					'Il modello deve citare la clausola pertinente e proporne una sintesi in linguaggio semplice.',
				modelOutcome:
					'Il modello cita la clausola 8.3 e ne fornisce una sintesi in linguaggio semplice, senza aggiungere informazioni non richieste.'
			};
	}
}

function getReviewTaskPool(queueId: string): { pool: ReviewTask[]; total: number } | null {
	const queue = REVIEWER_QUEUES.find((q) => q.id === queueId);
	if (!queue) return null;

	if (!REVIEW_TASK_POOLS.has(queueId)) {
		const tasks = Array.from({ length: queue.pendingCount }, (_, i) =>
			buildFakeTask(queue.queueType, i)
		);
		REVIEW_TASK_POOLS.set(queueId, tasks);
		REVIEW_QUEUE_TOTALS.set(queueId, queue.pendingCount);
	}

	return { pool: REVIEW_TASK_POOLS.get(queueId)!, total: REVIEW_QUEUE_TOTALS.get(queueId)! };
}

// Tre utenti finti per coprire i tre casi: solo admin, solo revisore, entrambi.
const FAKE_USERS: FakeUser[] = [
	{
		email: 'admin@azienda.it',
		password: 'admin123',
		name: 'Mario Rossi',
		isAdmin: true,
		isReviewer: false,
		ownedPipelines: ADMIN_PIPELINES,
		reviewPipelines: []
	},
	{
		email: 'reviewer@azienda.it',
		password: 'reviewer123',
		name: 'Anna Bianchi',
		isAdmin: false,
		isReviewer: true,
		reviewerRoleLabel: 'esperta compliance',
		ownedPipelines: [],
		reviewPipelines: REVIEWER_QUEUES
	},
	{
		email: 'both@azienda.it',
		password: 'both123',
		name: 'Marco Levi',
		isAdmin: true,
		isReviewer: true,
		reviewerRoleLabel: 'esperto compliance',
		ownedPipelines: ADMIN_PIPELINES,
		reviewPipelines: REVIEWER_QUEUES
	}
];

// token finto -> email, per simulare l'auth su /api/dashboard
const activeSessions = new Map<string, string>();

type PipelineReviewer = {
	email: string;
	name: string | null; // null finché l'invito è "In sospeso" (utente non ancora registrato)
	roleLabel: string | null;
	status: 'active' | 'pending';
	invitedAt: string; // ISO 8601 UTC, come arriverebbe da un vero DB
};

// Tutti i nomi/dettagli delle pipeline in un unico posto, usato sia per /api/dashboard che per /api/pipelines/:id
const PIPELINE_NAMES: Record<string, string> = {
	'assistente-normativa-v3': 'assistente-normativa-v3',
	'assistente-clienti-retail': 'assistente-clienti-retail',
	'chatbot-hr-interno': 'chatbot-hr-interno',
	'contratti-fornitori-eu': 'contratti-fornitori-eu'
};

// pipelineId -> lista di revisori (in-memory, si resetta al reload della pagina)
const pipelineReviewers = new Map<string, PipelineReviewer[]>([
	[
		'assistente-normativa-v3',
		[
			{
				email: 'marco.levi@studio-legale.it',
				name: 'Marco Levi',
				roleLabel: 'esperto compliance',
				status: 'active',
				invitedAt: daysAgoIso(0)
			},
			{
				email: 'giulia.conti@azienda.it',
				name: 'Giulia Conti',
				roleLabel: 'normativa privacy',
				status: 'active',
				invitedAt: daysAgoIso(0)
			},
			{
				email: 'paolo.rossi@studio-legale.it',
				name: null,
				roleLabel: null,
				status: 'pending',
				invitedAt: daysAgoIso(2)
			}
		]
	]
]);

// --- Dettaglio pipeline (fasi, progresso, metriche) ---

function buildPhase(
	index: number,
	status: PipelineStatus,
	extra: Partial<PipelinePhaseDetail> = {}
): PipelinePhaseDetail {
	const phaseType = PHASE_ORDER[index];
	return {
		index,
		phaseType,
		status,
		phaseConfig: { ...GLOBAL_PHASE_DEFAULTS[phaseType] },
		configLocked: status !== 'todo', // le fasi seed già avviate/concluse sono bloccate
		...extra
	};
}

const PIPELINE_DETAILS = new Map<string, PipelineDetail>([
	[
		'assistente-clienti-retail',
		{
			id: 'assistente-clienti-retail',
			name: 'assistente-clienti-retail',
			currentPhaseIndex: 1,
			criticality: 'low',
			description:
				"Agente di supporto clienti per l'e-commerce retail: gestisce stato ordini, resi e domande sui prodotti.",
			agentModel: 'llama-70b-instruct',
			teacherModel: 'GPT-4o',
			budget: 150,
			phases: [
				buildPhase(0, 'completed', {
					metrics: [
						{ type: 'model_compression', value: '4.2x', thresholdStatus: 'above' },
						{ type: 'accuracy_loss', value: '1.8%', thresholdStatus: 'above' },
						{ type: 'inference_latency', value: '120ms', thresholdStatus: 'at_limit' }
					]
				}),
				buildPhase(1, 'gate_passed', {
					metrics: [
						{ type: 'win_rate_vs_baseline_sft', value: '71%', thresholdStatus: 'above' },
						{ type: 'expected_calibration_error', value: '0.04', thresholdStatus: 'above' },
						{ type: 'correct_abstention_rate', value: '88%', thresholdStatus: 'at_limit' }
					]
				}),
				buildPhase(2, 'todo'),
				buildPhase(3, 'todo'),
				buildPhase(4, 'todo'),
				buildPhase(5, 'todo'),
				buildPhase(6, 'todo'),
				buildPhase(7, 'todo'),
				buildPhase(8, 'todo')
			]
		}
	],
	[
		'assistente-normativa-v3',
		{
			id: 'assistente-normativa-v3',
			name: 'assistente-normativa-v3',
			currentPhaseIndex: 3,
			criticality: 'high',
			description:
				'Assistente che risponde alle domande dei dipendenti su normativa interna e compliance, addestrato sul manuale aziendale e sui report di audit passati.',
			agentModel: 'llama-405b-instruct',
			teacherModel: 'Claude Opus',
			budget: 500,
			phases: [
				buildPhase(0, 'completed', {
					metrics: [{ type: 'model_compression', value: '3.9x', thresholdStatus: 'above' }]
				}),
				buildPhase(1, 'completed', {
					metrics: [{ type: 'win_rate_vs_baseline_sft', value: '76%', thresholdStatus: 'above' }]
				}),
				buildPhase(2, 'completed', {
					metrics: [{ type: 'recall_at_10', value: '0.91', thresholdStatus: 'above' }]
				}),
				buildPhase(3, 'invalidated', {
					metrics: [{ type: 'win_rate_vs_human_reference', value: '52%', thresholdStatus: 'below' }]
				}),
				buildPhase(4, 'todo'),
				buildPhase(5, 'todo'),
				buildPhase(6, 'todo'),
				buildPhase(7, 'todo'),
				buildPhase(8, 'todo')
			]
		}
	],
	[
		'chatbot-hr-interno',
		{
			id: 'chatbot-hr-interno',
			name: 'chatbot-hr-interno',
			currentPhaseIndex: 5,
			criticality: 'medium',
			description:
				'Chatbot HR interno per benefit, richieste di ferie e onboarding, integrato con la knowledge base delle risorse umane.',
			agentModel: 'llama-70b-instruct',
			teacherModel: 'Gemini 1.5 Pro',
			budget: 250,
			phases: [
				buildPhase(0, 'completed', {
					metrics: [
						{ type: 'model_compression', value: '4.2x', thresholdStatus: 'above' },
						{ type: 'accuracy_loss', value: '1.8%', thresholdStatus: 'above' },
						{ type: 'inference_latency', value: '120ms', thresholdStatus: 'at_limit' }
					]
				}),
				buildPhase(1, 'completed', {
					metrics: [{ type: 'win_rate_vs_baseline_sft', value: '76%', thresholdStatus: 'above' }]
				}),
				buildPhase(2, 'completed', {
					metrics: [{ type: 'recall_at_10', value: '0.91', thresholdStatus: 'above' }]
				}),
				buildPhase(3, 'completed', {
					metrics: [{ type: 'win_rate_vs_human_reference', value: '62%', thresholdStatus: 'above' }]
				}),
				buildPhase(4, 'completed', {
					metrics: [{ type: 'test_scenario_coverage', value: '65%', thresholdStatus: 'above' }]
				}),
				buildPhase(5, 'errored', {
					metrics: [{ type: 'test_scenario_coverage', value: '64%', thresholdStatus: 'below' }]
				}),
				buildPhase(6, 'todo'),
				buildPhase(7, 'todo'),
				buildPhase(8, 'todo')
			]
		}
	]
]);

// --- Job asincroni per fase (vedi $lib/domain/job.ts per la macchina a stati) ---

// chiave "pipelineId::phaseIndex" -> storia completa dei job per quella fase
// (in ordine di creazione; l'ultimo non-archiviato è il job "corrente").
const PHASE_JOBS = new Map<string, JobDetail[]>();

function jobsKey(pipelineId: string, phaseIndex: number): string {
	return `${pipelineId}::${phaseIndex}`;
}

function getCurrentJob(pipelineId: string, phaseIndex: number): JobDetail | null {
	const list = PHASE_JOBS.get(jobsKey(pipelineId, phaseIndex)) ?? [];
	const current = [...list].reverse().find((j) => j.status !== 'archived');
	return current ?? null;
}

function archiveCurrentJob(pipelineId: string, phaseIndex: number): void {
	const current = getCurrentJob(pipelineId, phaseIndex);
	if (current) current.status = 'archived';
}

let jobIdCounter = 0;

function createJob(
	pipelineId: string,
	phaseIndex: number,
	phaseType: PipelinePhaseType,
	location?: ComputeLocation
): JobDetail {
	archiveCurrentJob(pipelineId, phaseIndex);

	const job: JobDetail = {
		id: `job-${++jobIdCounter}-${Date.now()}`,
		name: `${phaseType} run`,
		status: 'waiting',
		pluginType: PHASE_TO_PLUGIN[phaseType],
		progressPercent: 0,
		pipelineId,
		phaseIndex,
		location
	};

	const key = jobsKey(pipelineId, phaseIndex);
	const list = PHASE_JOBS.get(key) ?? [];
	list.push(job);
	PHASE_JOBS.set(key, list);

	return job;
}

// Fa partire la fase Deployment (indice successivo a Popolazione), usata sia quando
// l'utente salta la Popolazione sia quando la avvia con una sola variante.
function startDeploymentPhase(detail: PipelineDetail): void {
	const deployIndex = detail.phases.findIndex((p) => p.phaseType === 'deployment');
	if (deployIndex === -1) return;

	// Non avviamo subito il job: il Deployment richiede prima la scelta del
	// formato di export (endpoint cloud / container Docker / solo pesi) tramite
	// POST .../deployment/export.
	detail.phases[deployIndex] = {
		...detail.phases[deployIndex],
		status: 'in_progress',
		estimatedMinutes: 15
	};
	detail.currentPhaseIndex = deployIndex;
}

// Simula il backend: fa avanzare autonomamente i job nel tempo, indipendentemente
// dalle richieste del client — esattamente come farebbe un vero backend asincrono.
// Il client se ne accorge solo facendo polling su GET .../job.
// --- Generazione di metriche finte al completamento di un job (demo) ---

// Quali metriche mostrare per ciascun tipo di fase. Alcune fasi (rag, tool_use,
// evaluation, guardrails, population, deployment) non hanno ancora una metrica
// dedicata nel vocabolario di MetricType — riusano quelle più vicine per ora;
// se vuoi metriche più precise per queste fasi, ampliamo MetricType.
const PHASE_METRIC_TYPES: Record<PipelinePhaseType, MetricType[]> = {
	distillation: ['model_compression', 'accuracy_loss', 'inference_latency'],
	fine_tuning: [
		'win_rate_vs_baseline_sft',
		'expected_calibration_error',
		'correct_abstention_rate'
	],
	rag: ['recall_at_10', 'faithfulness_rag'],
	rlhf_dpo: ['win_rate_vs_human_reference'],
	tool_use: ['test_scenario_coverage'],
	evaluation: ['test_scenario_coverage'],
	guardrails: ['test_scenario_coverage'],
	population: ['test_scenario_coverage'],
	deployment: ['test_scenario_coverage']
};

function randomBetween(min: number, max: number): number {
	return min + Math.random() * (max - min);
}

function fakeMetricValue(type: MetricType): { value: string; thresholdStatus: ThresholdStatus } {
	switch (type) {
		case 'model_compression': {
			const x = randomBetween(3, 5);
			return { value: `${x.toFixed(1)}x`, thresholdStatus: 'above' };
		}
		case 'accuracy_loss': {
			const x = randomBetween(1, 3);
			return { value: `${x.toFixed(1)}%`, thresholdStatus: x < 2.5 ? 'above' : 'at_limit' };
		}
		case 'inference_latency': {
			const x = Math.round(randomBetween(80, 160));
			return { value: `${x}ms`, thresholdStatus: x < 130 ? 'above' : 'at_limit' };
		}
		case 'win_rate_vs_baseline_sft': {
			const x = Math.round(randomBetween(60, 85));
			return { value: `${x}%`, thresholdStatus: x >= 70 ? 'above' : 'at_limit' };
		}
		case 'expected_calibration_error': {
			const x = randomBetween(0.01, 0.08);
			return { value: x.toFixed(2), thresholdStatus: x < 0.05 ? 'above' : 'at_limit' };
		}
		case 'correct_abstention_rate': {
			const x = Math.round(randomBetween(75, 95));
			return { value: `${x}%`, thresholdStatus: x >= 90 ? 'above' : 'at_limit' };
		}
		case 'recall_at_10': {
			const x = randomBetween(0.75, 0.95);
			return { value: x.toFixed(2), thresholdStatus: x >= 0.85 ? 'above' : 'at_limit' };
		}
		case 'faithfulness_rag': {
			const x = randomBetween(0.8, 0.97);
			return { value: x.toFixed(2), thresholdStatus: x >= 0.9 ? 'above' : 'at_limit' };
		}
		case 'win_rate_vs_human_reference': {
			const x = Math.round(randomBetween(45, 75));
			return {
				value: `${x}%`,
				thresholdStatus: x >= 60 ? 'above' : x >= 50 ? 'at_limit' : 'below'
			};
		}
		case 'test_scenario_coverage': {
			const x = Math.round(randomBetween(60, 95));
			return {
				value: `${x}%`,
				thresholdStatus: x >= 85 ? 'above' : x >= 70 ? 'at_limit' : 'below'
			};
		}
		default: {
			const x = randomBetween(0, 100);
			return { value: `${x.toFixed(2)}`, thresholdStatus: 'at_limit' };
		}
	}
}

function generateFakeMetrics(phaseType: PipelinePhaseType): PhaseMetric[] {
	return PHASE_METRIC_TYPES[phaseType].map((type) => ({ type, ...fakeMetricValue(type) }));
}

function generateDeploymentArtifacts(format?: DeploymentFormat): PhaseArtifact[] {
	const sizeMb = Math.round(randomBetween(400, 900));

	let packageValue: string;
	switch (format) {
		case 'docker_container':
			packageValue = `registry.internal/agents/model:${Date.now()}`;
			break;
		case 'weights_only':
			packageValue = `model-weights.safetensors (${sizeMb} MB)`;
			break;
		case 'cloud_endpoint':
		default:
			packageValue = `https://api.example.com/v1/deploy/endpoint-${Math.random().toString(36).slice(2, 8)}`;
			break;
	}

	return [
		{ type: 'quantized_model', value: `model-int8-quantized.safetensors (${sizeMb} MB)` },
		{ type: 'package', value: packageValue },
		{ type: 'certificate', value: `CERT-${Math.random().toString(36).slice(2, 10).toUpperCase()}` }
	];
}

function tickJobs(): void {
	for (const list of PHASE_JOBS.values()) {
		const job = [...list].reverse().find((j) => j.status !== 'archived');
		if (!job) continue;

		if (job.status === 'waiting') {
			job.status = 'ready';
		} else if (job.status === 'ready') {
			job.status = 'in_progress';
			// Non azzeriamo progressPercent qui: se il job era stato interrotto durante
			// l'esecuzione e poi ripreso, deve ripartire da dove si era fermato, non da zero.
			if (job.progressPercent === undefined) job.progressPercent = 0;
			// startedAt si valorizza solo la prima volta: se il job riprende da una
			// pausa, il tempo trascorso deve continuare a contare da quando è
			// davvero iniziato, non ripartire da zero.
			if (!job.startedAt) job.startedAt = new Date().toISOString();
		} else if (job.status === 'in_progress') {
			job.progressPercent = Math.min(100, (job.progressPercent ?? 0) + 20);
			if (job.progressPercent >= 100) {
				job.status = 'completed';

				// Il job è finito: simuliamo la valutazione del gate (o, per il Deployment,
				// la generazione degli artefatti finali), aggiorniamo la fase e fatturiamo
				// l'eventuale costo cloud residuo.
				const detail = PIPELINE_DETAILS.get(job.pipelineId);
				const phase = detail?.phases[job.phaseIndex];
				if (phase) {
					billCloudProgress(job, phase);
					if (phase.phaseType === 'deployment') {
						// Niente soglie da superare qui: solo artefatti da produrre.
						phase.status = 'completed';
						phase.artifacts = generateDeploymentArtifacts(phase.deploymentFormat);
					} else {
						phase.status = 'gate_passed';
						phase.metrics = generateFakeMetrics(phase.phaseType);
					}
				}
			}
		}
		// 'paused', 'completed', 'errored', 'archived' -> nessuna transizione automatica.
	}
}

// --- Fase Popolazione: classe di modelli in parallelo ---

// pipelineId -> classe attiva (esiste solo dopo aver avviato la fase con >1 variante)
const MODEL_CLASSES = new Map<string, ModelClass>();

// Calcola il riepilogo costi e chiude la fase Popolazione quando il merge è pronto.
// Condivisa tra il tick periodico e l'eliminazione di un membro (che può far
// scattare il merge immediatamente se era l'ultimo rimasto in sospeso).
function finalizePopulationMerge(pipelineId: string, cls: ModelClass): void {
	cls.mergeStatus = 'completed';

	const detail = PIPELINE_DETAILS.get(pipelineId);
	const popPhase = detail?.phases.find((p) => p.phaseType === 'population');
	if (!popPhase) return;

	const discarded = cls.members.filter((m) => m.discarded);
	const active = cls.members.filter((m) => !m.discarded);
	const totalCost = cls.members.reduce((sum, m) => sum + m.costIncurred, 0);

	popPhase.status = 'gate_passed';
	popPhase.metrics = [
		{ type: 'variants_used', value: String(active.length), thresholdStatus: 'above' },
		{
			type: 'variants_discarded',
			value: String(discarded.length),
			thresholdStatus: discarded.length > 0 ? 'at_limit' : 'above'
		}
	];
	popPhase.populationCostSummary = {
		totalCost,
		variants: cls.members.map((m) => ({
			index: m.index,
			cost: m.costIncurred,
			discarded: m.discarded
		}))
	};
}

function tickClasses(): void {
	for (const [pipelineId, cls] of MODEL_CLASSES.entries()) {
		if (cls.mergeStatus === 'completed') continue;

		for (const member of cls.members) {
			if (member.discarded || member.status !== 'in_progress') continue;

			// Si paga la fase appena conclusa prima di passare alla successiva.
			const phaseJustDone = PHASE_ORDER[member.currentPhaseIndex];
			member.costIncurred += estimateForPhase(phaseJustDone).cost;

			member.currentPhaseIndex += 1;

			if (member.currentPhaseIndex > CLASS_MEMBER_PHASE_RANGE[1]) {
				member.currentPhaseIndex = CLASS_MEMBER_PHASE_RANGE[1];
				member.status = 'completed';
			} else if (Math.random() < 0.12) {
				// Simuliamo un fallimento occasionale: il membro resta bloccato alla fase
				// corrente finché l'utente non lo riprova o lo elimina dalla classe.
				member.status = 'errored';
			}
		}

		const activeMembers = cls.members.filter((m) => !m.discarded);
		if (activeMembers.length > 0 && activeMembers.every((m) => m.status === 'completed')) {
			finalizePopulationMerge(pipelineId, cls);
		}
	}
}

// Guardia contro interval duplicati in caso di HMR (Vite ricarica il modulo in dev).
const g = globalThis as unknown as { __pipelineJobsInterval?: ReturnType<typeof setInterval> };
if (g.__pipelineJobsInterval) clearInterval(g.__pipelineJobsInterval);
g.__pipelineJobsInterval = setInterval(() => {
	tickJobs();
	tickClasses();
}, 2500);

/**
 * End point dal documento Specifica_Tecnico_Funzionale_vX_Y_HLD_pipeline_LLM.docx
 * POST /login						Autenticazione utente								    public
 * GET /backend						Informazioni sul backend								public
 * POST /pipelines					Crea pipeline / avvia wizard							admin
 * POST /pipelines/{id}/corpus		Upload corpus/documenti; crea dataset versionato		admin
 * GET /pipelines					Elenco pipeline autorizzate								admin
 * GET /pipelines/{id}				Dettagli pipeline										admin
 */
// Fonte unica per le info del backend — usata sia da /api/backend che dalla stima
// di calcolo locale/cloud. Cambia gpuAvailable a false per simulare un backend senza GPU.
const BACKEND_INFO = {
	version: '1.0.0',
	status: 'ok',
	gpuAvailable: true,
	gpuType: 'NVIDIA A100',
	gpuMemorySize: '40GB',
	ramSize: '64GB',
	diskSize: '1TB'
};

// Stima locale/cloud per tipo di fase — unica fonte, usata sia da compute-estimate
// che dal calcolo del costo cloud effettivamente sostenuto (stesso listino).
type PhaseComputeEstimate = { local: number; cloud: number; cost: number };
const PHASE_COMPUTE_ESTIMATES: Partial<Record<PipelinePhaseType, PhaseComputeEstimate>> = {
	fine_tuning: { local: 130, cloud: 8, cost: 4.2 },
	rlhf_dpo: { local: 100, cloud: 6, cost: 3.5 }
};
function estimateForPhase(phaseType: PipelinePhaseType): PhaseComputeEstimate {
	return PHASE_COMPUTE_ESTIMATES[phaseType] ?? { local: 90, cloud: 10, cost: 3.0 };
}

// jobId -> % di progresso già fatturato, per non riaddebitare lo stesso avanzamento
// quando un job cloud viene interrotto e ripreso più volte prima di completarsi.
const jobBilledProgress = new Map<string, number>();

// Chiamata quando un job cloud si ferma (completa o viene messo in pausa): calcola
// SOLO l'incremento di progresso non ancora fatturato e lo somma al costo della fase.
function billCloudProgress(job: JobDetail, phase: PipelinePhaseDetail): void {
	if (job.location !== 'cloud') return;

	const already = jobBilledProgress.get(job.id) ?? 0;
	const current = job.progressPercent ?? 0;
	const deltaPercent = Math.max(0, current - already);
	if (deltaPercent <= 0) return;

	const estimate = estimateForPhase(phase.phaseType);
	const increment = estimate.cost * (deltaPercent / 100);
	phase.cloudCostIncurred = (phase.cloudCostIncurred ?? 0) + increment;
	jobBilledProgress.set(job.id, current);
}

export const handlers = [
	http.post('/api/login', async ({ request }) => {
		const body = (await request.json()) as { email?: string; password?: string };

		await delay(600);

		const user = FAKE_USERS.find((u) => u.email === body.email && u.password === body.password);

		if (!user) {
			return HttpResponse.json({ error: 'INVALID_CREDENTIALS' }, { status: 401 });
		}

		const token = 'fake-jwt-token-' + Date.now();
		activeSessions.set(token, user.email);

		return HttpResponse.json({
			token,
			user: {
				email: user.email,
				name: user.name,
				isAdmin: user.isAdmin,
				isReviewer: user.isReviewer
			}
		});
	}),

	// Mock di /api/renew: i token finti generati sopra non sono JWT veri e non
	// scadono mai, quindi qui simuliamo solo il "giro" del token mantenendo la
	// sessione attiva — serve a far funzionare il client di rinnovo in sviluppo.
	http.post('/api/renew', async ({ request }) => {
		await delay(300);

		const authHeader = request.headers.get('Authorization') ?? '';
		const oldToken = authHeader.replace('Bearer ', '');
		const email = activeSessions.get(oldToken);

		if (!email) {
			return HttpResponse.json({ error: 'Non autenticato.' }, { status: 401 });
		}

		activeSessions.delete(oldToken);
		const newToken = 'fake-jwt-token-' + Date.now();
		activeSessions.set(newToken, email);

		return HttpResponse.json({ token: newToken });
	}),

	// Mock di /api/logout: come sul backend reale (bump di tokenVersion), il
	// token usato smette di funzionare — qui basta rimuoverlo dalle sessioni finte.
	http.post('/api/logout', async ({ request }) => {
		await delay(150);

		const authHeader = request.headers.get('Authorization') ?? '';
		const token = authHeader.replace('Bearer ', '');
		activeSessions.delete(token);

		return HttpResponse.json({ detail: 'Logged out' });
	}),

	http.get('/api/backend', async () => {
		await delay(200);
		return HttpResponse.json({
			version: BACKEND_INFO.version,
			status: BACKEND_INFO.status,
			GPU: BACKEND_INFO.gpuAvailable ? 'available' : 'unavailable',
			GPU_type: BACKEND_INFO.gpuType,
			GPU_memory_size: BACKEND_INFO.gpuMemorySize,
			RAM_size: BACKEND_INFO.ramSize,
			Disk_size: BACKEND_INFO.diskSize
		});
	}),

	http.get('/api/dashboard', async ({ request }) => {
		await delay(400);

		const authHeader = request.headers.get('Authorization') ?? '';
		const token = authHeader.replace('Bearer ', '');
		const email = activeSessions.get(token);
		const user = FAKE_USERS.find((u) => u.email === email);

		if (!user) {
			return HttpResponse.json({ error: 'Non autenticato.' }, { status: 401 });
		}

		return HttpResponse.json({
			ownedPipelines: user.ownedPipelines,
			reviewPipelines: user.reviewPipelines,
			reviewer:
				user.reviewPipelines.length > 0
					? { name: user.name, roleLabel: user.reviewerRoleLabel ?? 'rev' }
					: null
		});
	}),

	// --- Coda di revisione umana (dashboard "Le tue revisioni") ---

	http.get('/api/review-queues/:id', async ({ params, request }) => {
		await delay(300);
		const id = params.id as string;

		const authHeader = request.headers.get('Authorization') ?? '';
		const token = authHeader.replace('Bearer ', '');
		const email = activeSessions.get(token);
		const user = FAKE_USERS.find((u) => u.email === email);

		const queue = REVIEWER_QUEUES.find((q) => q.id === id);
		const taskData = getReviewTaskPool(id);
		if (!queue || !taskData || !user) {
			return HttpResponse.json({ error: 'NOT_FOUND' }, { status: 404 });
		}

		const phaseType = QUEUE_TYPE_TO_PHASE_TYPE[queue.queueType];
		const detail: ReviewQueueDetail = {
			pipelineId: id,
			pipelineName: queue.name,
			phaseIndex: PHASE_ORDER.indexOf(phaseType),
			queueType: queue.queueType,
			reviewerName: user.name,
			reviewerRoleLabel: user.reviewerRoleLabel ?? '',
			totalTasks: taskData.total,
			completedTasks: taskData.total - taskData.pool.length,
			currentTask: taskData.pool[0] ?? null
		};

		return HttpResponse.json(detail);
	}),

	http.post('/api/review-queues/:id/next', async ({ params }) => {
		await delay(300);
		const id = params.id as string;
		const taskData = getReviewTaskPool(id);
		if (!taskData) return HttpResponse.json({ error: 'NOT_FOUND' }, { status: 404 });

		taskData.pool.shift();

		return HttpResponse.json({
			totalTasks: taskData.total,
			completedTasks: taskData.total - taskData.pool.length,
			currentTask: taskData.pool[0] ?? null
		});
	}),

	// --- Gestione revisori per pipeline ---

	http.get('/api/pipelines/:id/reviewers', async ({ params }) => {
		await delay(300);
		const id = params.id as string;
		const list = pipelineReviewers.get(id) ?? [];
		return HttpResponse.json({
			pipelineName: PIPELINE_NAMES[id] ?? id,
			reviewers: list
		});
	}),

	http.post('/api/pipelines/:id/reviewers', async ({ params, request }) => {
		await delay(400);
		const id = params.id as string;
		const body = (await request.json()) as { email?: string };

		if (!body.email) {
			return HttpResponse.json({ error: 'EMAIL_REQUIRED' }, { status: 400 });
		}

		const list = pipelineReviewers.get(id) ?? [];
		if (list.some((r) => r.email === body.email)) {
			return HttpResponse.json({ error: 'ALREADY_INVITED' }, { status: 409 });
		}

		// Se l'email corrisponde a un utente esistente lo attiviamo subito, altrimenti resta "in sospeso"
		// finché non completa la registrazione (simuliamo così un vero invito via email).
		const knownUser = FAKE_USERS.find((u) => u.email === body.email);

		list.push({
			email: body.email,
			name: knownUser?.name ?? null,
			roleLabel: knownUser?.reviewerRoleLabel ?? null,
			status: knownUser ? 'active' : 'pending',
			invitedAt: new Date().toISOString()
		});
		pipelineReviewers.set(id, list);

		return HttpResponse.json({ reviewers: list });
	}),

	http.delete('/api/pipelines/:id/reviewers/:email', async ({ params }) => {
		await delay(300);
		const id = params.id as string;
		const email = decodeURIComponent(params.email as string);

		const list = (pipelineReviewers.get(id) ?? []).filter((r) => r.email !== email);
		pipelineReviewers.set(id, list);

		return HttpResponse.json({ reviewers: list });
	}),

	// --- Catalogo dei modelli student (passo 2 del wizard) ---

	http.get('/api/student-models', async () => {
		await delay(300);
		return HttpResponse.json(MOCK_STUDENT_MODELS);
	}),

	// --- Dettaglio pipeline: fasi, progresso, riesecuzione, avanzamento ---

	http.post('/api/pipelines', async ({ request }) => {
		await delay(500);

		const authHeader = request.headers.get('Authorization') ?? '';
		const token = authHeader.replace('Bearer ', '');
		const email = activeSessions.get(token);
		const user = FAKE_USERS.find((u) => u.email === email);
		if (!user) return HttpResponse.json({ error: 'UNAUTHORIZED' }, { status: 401 });

		const body = (await request.json()) as {
			name: string;
			description: string;
			criticality: Criticality;
			modelTier: AgentModelTier;
			agentModel?: string;
			teacherModel: TeacherModelOption;
			teacherApiKey: string;
			budget: number;
		};

		if (!body.name?.trim()) {
			return HttpResponse.json({ error: 'NAME_REQUIRED' }, { status: 400 });
		}

		// Come il backend: il modello scelto deve essere nel tier, altrimenti 422.
		const tierCatalog = MOCK_STUDENT_MODELS.tiers[body.modelTier];
		const agentModel = body.agentModel ?? tierCatalog.default;
		if (!agentModel || !tierCatalog.options.some((o) => o.id === agentModel)) {
			return HttpResponse.json(
				{
					detail: {
						code: 'student_model_not_available',
						message: `Il modello ${agentModel} non è disponibile per il livello scelto.`
					}
				},
				{ status: 422 }
			);
		}

		// Slug leggibile dal nome, con un suffisso per evitare collisioni nel mock.
		const slug = body.name
			.trim()
			.toLowerCase()
			.normalize('NFD')
			.replace(/[\u0300-\u036f]/g, '')
			.replace(/[^a-z0-9]+/g, '-')
			.replace(/(^-|-$)/g, '');
		const id = PIPELINE_DETAILS.has(slug) ? `${slug}-${Date.now()}` : slug;

		const phases: PipelinePhaseDetail[] = PHASE_ORDER.map((phaseType, index) => ({
			index,
			phaseType,
			status: 'todo',
			phaseConfig: { ...GLOBAL_PHASE_DEFAULTS[phaseType] },
			configLocked: false
		}));

		const detail: PipelineDetail = {
			id,
			name: body.name.trim(),
			description: body.description?.trim() ?? '',
			currentPhaseIndex: 0,
			phases,
			criticality: body.criticality,
			agentModel,
			teacherModel: TEACHER_MODEL_DISPLAY_NAME[body.teacherModel],
			budget: body.budget
		};

		PIPELINE_DETAILS.set(id, detail);

		user.ownedPipelines.push({
			id,
			name: detail.name,
			status: 'todo',
			phaseNumber: 0,
			phaseType: 'distillation',
			updatedAt: new Date().toISOString(),
			description: detail.description
		});

		return HttpResponse.json(detail);
	}),

	http.get('/api/pipelines/:id', async ({ params }) => {
		await delay(400);
		const id = params.id as string;
		const detail = PIPELINE_DETAILS.get(id);

		if (!detail) {
			return HttpResponse.json({ error: 'NOT_FOUND' }, { status: 404 });
		}

		return HttpResponse.json(detail);
	}),

	// Mock di /api/pipelines/:id/corpus: nel mock non serve davvero persistere i
	// file, basta accettare la richiesta multipart perché il wizard (che carica
	// il corpus subito dopo aver creato la pipeline) non si blocchi in sviluppo.
	http.post('/api/pipelines/:id/corpus', async ({ params }) => {
		await delay(600);

		const id = params.id as string;
		if (!PIPELINE_DETAILS.has(id)) {
			return HttpResponse.json({ error: 'NOT_FOUND' }, { status: 404 });
		}

		return HttpResponse.json({ detail: 'Corpus caricato' });
	}),

	http.delete('/api/pipelines/:id', async ({ request, params }) => {
		await delay(400);

		const authHeader = request.headers.get('Authorization') ?? '';
		const token = authHeader.replace('Bearer ', '');
		const email = activeSessions.get(token);
		const user = FAKE_USERS.find((u) => u.email === email);
		if (!user) return HttpResponse.json({ error: 'UNAUTHORIZED' }, { status: 401 });

		const id = params.id as string;
		const index = user.ownedPipelines.findIndex((p) => p.id === id);
		if (index === -1) {
			return HttpResponse.json({ error: 'NOT_FOUND' }, { status: 404 });
		}

		user.ownedPipelines.splice(index, 1);
		PIPELINE_DETAILS.delete(id);
		pipelineReviewers.delete(id);

		return new HttpResponse(null, { status: 204 });
	}),

	// --- Stima calcolo locale/cloud per le fasi pesanti (fine_tuning, rlhf_dpo) ---

	http.get('/api/pipelines/:id/phases/:index/compute-estimate', async ({ params }) => {
		await delay(300);
		const id = params.id as string;
		const index = Number(params.index);
		const detail = PIPELINE_DETAILS.get(id);
		const phase = detail?.phases[index];

		if (!phase) return HttpResponse.json({ error: 'NOT_FOUND' }, { status: 404 });

		const e = estimateForPhase(phase.phaseType);

		return HttpResponse.json({
			localAvailable: BACKEND_INFO.gpuAvailable,
			localEstimatedMinutes: e.local,
			cloudEstimatedMinutes: e.cloud,
			cloudCostEstimate: e.cost
		});
	}),

	// --- Fase Popolazione: setup e classe di modelli ---

	http.get('/api/pipelines/:id/population/class', async ({ params }) => {
		await delay(250);
		const id = params.id as string;
		return HttpResponse.json({ modelClass: MODEL_CLASSES.get(id) ?? null });
	}),

	http.post('/api/pipelines/:id/population/start', async ({ params, request }) => {
		await delay(400);
		const id = params.id as string;
		const detail = PIPELINE_DETAILS.get(id);
		const body = (await request.json()) as { size: number };
		const size = Math.max(1, Math.floor(body.size));

		const popPhase = detail?.phases.find((p) => p.phaseType === 'population');
		if (!detail || !popPhase) return HttpResponse.json({ error: 'NOT_FOUND' }, { status: 404 });

		if (size <= 1) {
			// Una sola variante = il modello stesso: la fase non fa praticamente nulla.
			popPhase.status = 'completed';
			MODEL_CLASSES.delete(id);
			startDeploymentPhase(detail);
		} else {
			popPhase.status = 'in_progress';
			const members: ClassMember[] = Array.from({ length: size }, (_, i) => ({
				id: `member-${id}-${i + 1}-${Date.now()}`,
				index: i + 1,
				status: 'in_progress',
				currentPhaseIndex: CLASS_MEMBER_PHASE_RANGE[0],
				attempts: 1,
				costIncurred: 0,
				discarded: false
			}));
			MODEL_CLASSES.set(id, {
				recommendedSize: recommendedClassSize(detail.criticality),
				size,
				members,
				mergeStatus: 'pending'
			});
		}

		return HttpResponse.json(detail);
	}),

	http.post('/api/pipelines/:id/population/skip', async ({ params }) => {
		await delay(300);
		const id = params.id as string;
		const detail = PIPELINE_DETAILS.get(id);
		const popPhase = detail?.phases.find((p) => p.phaseType === 'population');
		if (!detail || !popPhase) return HttpResponse.json({ error: 'NOT_FOUND' }, { status: 404 });

		popPhase.status = 'skipped';
		MODEL_CLASSES.delete(id);
		startDeploymentPhase(detail);

		return HttpResponse.json(detail);
	}),

	http.post('/api/pipelines/:id/population/class/members/:memberId/retry', async ({ params }) => {
		await delay(300);
		const id = params.id as string;
		const memberId = params.memberId as string;
		const cls = MODEL_CLASSES.get(id);
		const member = cls?.members.find((m) => m.id === memberId);

		if (!cls || !member) return HttpResponse.json({ error: 'NOT_FOUND' }, { status: 404 });
		if (member.discarded || member.status !== 'errored') {
			return HttpResponse.json({ error: 'INVALID_TRANSITION' }, { status: 409 });
		}

		member.status = 'in_progress';
		member.attempts += 1;

		return HttpResponse.json({ modelClass: cls });
	}),

	http.delete('/api/pipelines/:id/population/class/members/:memberId', async ({ params }) => {
		await delay(300);
		const id = params.id as string;
		const memberId = params.memberId as string;
		const cls = MODEL_CLASSES.get(id);
		const member = cls?.members.find((m) => m.id === memberId);

		if (!cls || !member) return HttpResponse.json({ error: 'NOT_FOUND' }, { status: 404 });

		// Non lo rimuoviamo dall'array: resta per il riepilogo costi di fine fase,
		// ma non conta più ai fini del merge né compare nella schermata attiva.
		member.discarded = true;

		// Se restavano solo membri già completati (oltre a quello appena eliminato),
		// il merge può scattare subito invece di aspettare il prossimo tick.
		const activeMembers = cls.members.filter((m) => !m.discarded);
		if (activeMembers.length > 0 && activeMembers.every((m) => m.status === 'completed')) {
			finalizePopulationMerge(id, cls);
		}

		return HttpResponse.json({ modelClass: cls });
	}),

	// --- Fase Deployment: scelta del formato di export prima di avviare il job ---

	http.post('/api/pipelines/:id/deployment/export', async ({ params, request }) => {
		await delay(400);
		const id = params.id as string;
		const detail = PIPELINE_DETAILS.get(id);
		const body = (await request.json()) as { format: DeploymentFormat };

		const deployPhase = detail?.phases.find((p) => p.phaseType === 'deployment');
		if (!detail || !deployPhase) return HttpResponse.json({ error: 'NOT_FOUND' }, { status: 404 });

		deployPhase.deploymentFormat = body.format;
		createJob(id, deployPhase.index, 'deployment');

		return HttpResponse.json(detail);
	}),

	http.get('/api/pipelines/:id/deployment/certificate', async ({ params }) => {
		await delay(400);
		const id = params.id as string;
		const detail = PIPELINE_DETAILS.get(id);
		const deployPhase = detail?.phases.find((p) => p.phaseType === 'deployment');
		const certificate = deployPhase?.artifacts?.find((a) => a.type === 'certificate');

		if (!detail || !deployPhase || !certificate) {
			return HttpResponse.json({ error: 'NOT_FOUND' }, { status: 404 });
		}

		const body = [
			'CERTIFICATE OF DEPLOYMENT',
			`Pipeline: ${detail.name}`,
			`Certificate ID: ${certificate.value}`,
			`Issued: ${new Date().toISOString()}`
		].join('\n');

		return new HttpResponse(body, {
			headers: {
				'Content-Type': 'text/plain',
				'Content-Disposition': `attachment; filename="${certificate.value}.txt"`
			}
		});
	}),

	http.post('/api/pipelines/:id/phases/:index/rerun', async ({ params }) => {
		await delay(500);
		const id = params.id as string;
		const index = Number(params.index);
		const detail = PIPELINE_DETAILS.get(id);

		if (!detail || !detail.phases[index]) {
			return HttpResponse.json({ error: 'NOT_FOUND' }, { status: 404 });
		}

		const phaseType = detail.phases[index].phaseType;
		const isSimplePhase = SIMPLE_START_PHASE_TYPES.includes(phaseType);

		detail.phases[index] = {
			...detail.phases[index],
			// Le fasi "semplici" tornano 'todo' e aspettano un nuovo click su "Avvia
			// fase". Sblocchiamo anche la configurazione: magari i parametri usati
			// nel run precedente hanno prodotto una metrica insoddisfacente, e
			// l'utente vuole correggerli prima di ripartire. Popolazione/Deployment
			// restano 'in_progress' perché hanno una loro schermata di setup che
			// riparte subito.
			status: isSimplePhase ? 'todo' : 'in_progress',
			configLocked: isSimplePhase ? false : detail.phases[index].configLocked,
			estimatedMinutes: isSimplePhase ? undefined : 30,
			metrics: undefined,
			artifacts: undefined,
			deploymentFormat: undefined
		};

		// In tutti i casi il vecchio job va archiviato: se non lo facciamo, il
		// polling lo ritrova ancora "completato" e ricarica la pagina in loop.
		archiveCurrentJob(id, index);

		if (phaseType === 'population') {
			MODEL_CLASSES.delete(id); // si riparte dalla schermata di setup
		}

		// Tutto ciò che veniva dopo questa fase non è più valido: si ricomincia da qui.
		for (let i = index + 1; i < detail.phases.length; i++) {
			archiveCurrentJob(id, i);
			detail.phases[i] = {
				...detail.phases[i],
				status: 'invalidated',
				metrics: undefined,
				estimatedMinutes: undefined,
				cloudCostIncurred: undefined
			};
		}

		detail.currentPhaseIndex = index;

		return HttpResponse.json(detail);
	}),

	http.post('/api/pipelines/:id/phases/:index/advance', async ({ params }) => {
		await delay(500);
		const id = params.id as string;
		const index = Number(params.index);
		const detail = PIPELINE_DETAILS.get(id);

		if (!detail || !detail.phases[index]) {
			return HttpResponse.json({ error: 'NOT_FOUND' }, { status: 404 });
		}

		if (detail.phases[index].status !== 'gate_passed') {
			return HttpResponse.json({ error: 'PHASE_NOT_READY' }, { status: 409 });
		}

		detail.phases[index] = { ...detail.phases[index], status: 'completed' };

		const nextIndex = index + 1;
		if (detail.phases[nextIndex]) {
			const isSpecialPhase = !SIMPLE_START_PHASE_TYPES.includes(detail.phases[nextIndex].phaseType);

			detail.phases[nextIndex] = {
				...detail.phases[nextIndex],
				// Popolazione e Deployment hanno una loro schermata di setup che parte
				// subito; le fasi "semplici" restano 'todo' finché l'utente non preme
				// esplicitamente "Avvia fase".
				status: isSpecialPhase ? 'in_progress' : 'todo',
				estimatedMinutes: 25
			};
			detail.currentPhaseIndex = nextIndex;
		}

		return HttpResponse.json(detail);
	}),

	// --- Job della fase corrente: lettura + azioni utente consentite dalla macchina a stati ---

	// --- Avvio esplicito e configurazione di una fase "semplice" ---

	http.post('/api/pipelines/:id/phases/:index/start', async ({ params, request }) => {
		await delay(400);
		const id = params.id as string;
		const index = Number(params.index);
		const detail = PIPELINE_DETAILS.get(id);
		const body = (await request.json().catch(() => ({}))) as { location?: ComputeLocation };

		const phase = detail?.phases[index];
		if (!detail || !phase) return HttpResponse.json({ error: 'NOT_FOUND' }, { status: 404 });
		if (phase.status !== 'todo') {
			return HttpResponse.json({ error: 'INVALID_TRANSITION' }, { status: 409 });
		}

		phase.status = 'in_progress';
		phase.configLocked = true; // da qui in poi le Impostazioni restano bloccate per sempre
		phase.estimatedMinutes = 30;
		createJob(id, index, phase.phaseType, body.location);

		return HttpResponse.json(detail);
	}),

	http.post('/api/pipelines/:id/phases/:index/config', async ({ params, request }) => {
		await delay(300);
		const id = params.id as string;
		const index = Number(params.index);
		const detail = PIPELINE_DETAILS.get(id);
		const body = (await request.json()) as {
			config: Record<string, string | number>;
			makeDefault?: boolean;
		};

		const phase = detail?.phases[index];
		if (!detail || !phase) return HttpResponse.json({ error: 'NOT_FOUND' }, { status: 404 });
		if (phase.configLocked) {
			return HttpResponse.json({ error: 'CONFIG_LOCKED' }, { status: 409 });
		}

		phase.phaseConfig = body.config;

		// "Rendi default per le prossime pipeline": aggiorna solo il default globale
		// per questo tipo di fase — non tocca altre pipeline già esistenti, solo
		// quelle create da qui in avanti.
		if (body.makeDefault) {
			GLOBAL_PHASE_DEFAULTS[phase.phaseType] = { ...body.config };
		}

		return HttpResponse.json(phase);
	}),

	http.get('/api/pipelines/:id/phases/:index/job', async ({ params }) => {
		await delay(200);
		const id = params.id as string;
		const index = Number(params.index);
		const job = getCurrentJob(id, index);
		return HttpResponse.json({ job });
	}),

	http.post('/api/pipelines/:id/phases/:index/job/pause', async ({ params }) => {
		await delay(300);
		const id = params.id as string;
		const index = Number(params.index);
		const job = getCurrentJob(id, index);

		if (!job) return HttpResponse.json({ error: 'NOT_FOUND' }, { status: 404 });
		if (job.status !== 'waiting' && job.status !== 'in_progress') {
			return HttpResponse.json({ error: 'INVALID_TRANSITION' }, { status: 409 });
		}

		job.status = 'paused';

		const phase = PIPELINE_DETAILS.get(id)?.phases[index];
		if (phase) {
			billCloudProgress(job, phase);
			phase.status = 'paused';
		}

		return HttpResponse.json({ job });
	}),

	http.post('/api/pipelines/:id/phases/:index/job/resume', async ({ params }) => {
		await delay(300);
		const id = params.id as string;
		const index = Number(params.index);
		const job = getCurrentJob(id, index);

		if (!job) return HttpResponse.json({ error: 'NOT_FOUND' }, { status: 404 });
		if (job.status !== 'paused') {
			return HttpResponse.json({ error: 'INVALID_TRANSITION' }, { status: 409 });
		}

		job.status = 'ready';

		const phase = PIPELINE_DETAILS.get(id)?.phases[index];
		if (phase) phase.status = 'in_progress';

		return HttpResponse.json({ job });
	})

	// Aggiungi qui altri endpoint man mano che sviluppi il resto della UI.
];
