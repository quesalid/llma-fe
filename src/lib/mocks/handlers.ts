import { http, HttpResponse, delay } from 'msw';
import type {
	PipelineStatus,
	PipelinePhaseType,
	ReviewQueueType,
	PipelinePhaseDetail,
	PipelineDetail
} from '$lib/domain/pipeline';
import { PHASE_ORDER } from '$lib/domain/pipeline';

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
			'Agente di supporto clienti per l\'e-commerce retail: gestisce stato ordini, resi e domande sui prodotti.'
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
		pendingCount: 12,
		queueType: 'preference_dpo',
		color: '#cfe0f5',
		description:
			'Assistente che risponde alle domande dei dipendenti su normativa interna e compliance, addestrato sul manuale aziendale e sui report di audit passati.'
	},
	{
		id: 'contratti-fornitori-eu',
		name: 'contratti-fornitori-eu',
		pendingCount: 3,
		queueType: 'benchmark_validation',
		color: '#f3d9a4',
		description:
			'Agente che redige e revisiona clausole contrattuali per fornitori UE confrontandole con i template standard del team legale.'
	}
];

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
	title: string,
	extra: Partial<PipelinePhaseDetail> = {}
): PipelinePhaseDetail {
	return { index, phaseType: PHASE_ORDER[index], status, title, ...extra };
}

const PIPELINE_DETAILS = new Map<string, PipelineDetail>([
	[
		'assistente-clienti-retail',
		{
			id: 'assistente-clienti-retail',
			name: 'assistente-clienti-retail',
			currentPhaseIndex: 1,
			phases: [
				buildPhase(0, 'completed', 'Distillazione del modello base', {
					metrics: [
						{ label: 'Compressione dimensione modello', value: '4.2x', thresholdStatus: 'above' },
						{ label: 'Perdita di accuratezza', value: '1.8%', thresholdStatus: 'above' },
						{ label: 'Latenza di inferenza', value: '120ms', thresholdStatus: 'at_limit' }
					]
				}),
				buildPhase(1, 'gate_passed', 'Fine-tuning su casi reali', {
					metrics: [
						{ label: 'Win rate vs baseline SFT', value: '71%', thresholdStatus: 'above' },
						{ label: 'Expected calibration error', value: '0.04', thresholdStatus: 'above' },
						{ label: 'Tasso di astensione corretta', value: '88%', thresholdStatus: 'at_limit' }
					]
				}),
				buildPhase(2, 'todo', 'Retrieval augmented generation'),
				buildPhase(3, 'todo', 'Ottimizzazione delle preferenze'),
				buildPhase(4, 'todo', 'Uso di strumenti esterni'),
				buildPhase(5, 'todo', 'Valutazione su benchmark'),
				buildPhase(6, 'todo', 'Guardrail di sicurezza'),
				buildPhase(7, 'todo', 'Popolazione in produzione')
			]
		}
	],
	[
		'assistente-normativa-v3',
		{
			id: 'assistente-normativa-v3',
			name: 'assistente-normativa-v3',
			currentPhaseIndex: 3,
			phases: [
				buildPhase(0, 'completed', 'Distillazione del modello base', {
					metrics: [{ label: 'Compressione dimensione modello', value: '3.9x', thresholdStatus: 'above' }]
				}),
				buildPhase(1, 'completed', 'Fine-tuning su documenti normativi', {
					metrics: [{ label: 'Win rate vs baseline SFT', value: '76%', thresholdStatus: 'above' }]
				}),
				buildPhase(2, 'completed', 'Retrieval su corpus normativo', {
					metrics: [{ label: 'Recall@10', value: '0.91', thresholdStatus: 'above' }]
				}),
				buildPhase(3, 'invalidated', 'Ottimizzazione delle preferenze (DPO)', {
					metrics: [{ label: 'Win rate vs riferimento umano', value: '52%', thresholdStatus: 'below' }]
				}),
				buildPhase(4, 'todo', 'Uso di strumenti esterni'),
				buildPhase(5, 'todo', 'Valutazione su benchmark'),
				buildPhase(6, 'todo', 'Guardrail di sicurezza'),
				buildPhase(7, 'todo', 'Popolazione in produzione')
			]
		}
	],
	[
		'chatbot-hr-interno',
		{
			id: 'chatbot-hr-interno',
			name: 'chatbot-hr-interno',
			currentPhaseIndex: 5,
			phases: [
				buildPhase(0, 'completed', 'Distillazione del modello base'),
				buildPhase(1, 'completed', 'Fine-tuning su documenti HR'),
				buildPhase(2, 'completed', 'Retrieval sulla knowledge base HR'),
				buildPhase(3, 'completed', 'Ottimizzazione delle preferenze'),
				buildPhase(4, 'completed', 'Uso di strumenti esterni'),
				buildPhase(5, 'errored', 'Valutazione su benchmark interno', {
					metrics: [{ label: 'Copertura scenari di test', value: '64%', thresholdStatus: 'below' }]
				}),
				buildPhase(6, 'todo', 'Guardrail di sicurezza'),
				buildPhase(7, 'todo', 'Popolazione in produzione')
			]
		}
	]
]);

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
					? { name: user.name, roleLabel: user.reviewerRoleLabel ?? 'revisore' }
					: null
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
			return HttpResponse.json(
				{ error: 'ALREADY_INVITED' },
				{ status: 409 }
			);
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

	// --- Dettaglio pipeline: fasi, progresso, riesecuzione, avanzamento ---

	http.get('/api/pipelines/:id', async ({ params }) => {
		await delay(400);
		const id = params.id as string;
		const detail = PIPELINE_DETAILS.get(id);

		if (!detail) {
			return HttpResponse.json({ error: 'NOT_FOUND' }, { status: 404 });
		}

		return HttpResponse.json(detail);
	}),

	http.post('/api/pipelines/:id/phases/:index/rerun', async ({ params }) => {
		await delay(500);
		const id = params.id as string;
		const index = Number(params.index);
		const detail = PIPELINE_DETAILS.get(id);

		if (!detail || !detail.phases[index]) {
			return HttpResponse.json({ error: 'NOT_FOUND' }, { status: 404 });
		}

		detail.phases[index] = {
			...detail.phases[index],
			status: 'in_progress',
			progressPercent: 5,
			backend: 'Cloud · GPU A100',
			estimatedMinutes: 30,
			metrics: undefined
		};

		// Tutto ciò che veniva dopo questa fase non è più valido: si ricomincia da qui.
		for (let i = index + 1; i < detail.phases.length; i++) {
			detail.phases[i] = {
				...detail.phases[i],
				status: 'invalidated',
				metrics: undefined,
				progressPercent: undefined,
				backend: undefined,
				estimatedMinutes: undefined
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
			detail.phases[nextIndex] = {
				...detail.phases[nextIndex],
				status: 'in_progress',
				progressPercent: 5,
				backend: 'Cloud · GPU A100',
				estimatedMinutes: 25
			};
			detail.currentPhaseIndex = nextIndex;
		}

		return HttpResponse.json(detail);
	})

	// Aggiungi qui altri endpoint man mano che sviluppi il resto della UI.
];
