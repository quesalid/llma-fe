import { http, HttpResponse, delay } from 'msw';
import type { PipelineStatus, PipelinePhaseType, ReviewQueueType } from '$lib/domain/pipeline';

type OwnedPipeline = {
	id: string;
	name: string;
	status: PipelineStatus;
	phaseNumber: number;
	phaseType: PipelinePhaseType;
	updatedDaysAgo: number; // 0 = oggi
	color: string;
};

type ReviewQueue = {
	id: string;
	name: string;
	pendingCount: number;
	queueType: ReviewQueueType;
	color: string;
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
		status: 'suspended',
		phaseNumber: 3,
		phaseType: 'rlhf_dpo',
		updatedDaysAgo: 2,
		color: '#f3d9a4'
	},
	{
		id: 'assistente-clienti-retail',
		name: 'assistente-clienti-retail',
		status: 'in_progress',
		phaseNumber: 1,
		phaseType: 'fine_tuning',
		updatedDaysAgo: 0,
		color: '#cfe0f5'
	},
	{
		id: 'chatbot-hr-interno',
		name: 'chatbot-hr-interno',
		status: 'errored',
		phaseNumber: 5,
		phaseType: 'evaluation',
		updatedDaysAgo: 6,
		color: '#f5d4d9'
	}
];

const REVIEWER_QUEUES: ReviewQueue[] = [
	{
		id: 'assistente-normativa-v3',
		name: 'assistente-normativa-v3',
		pendingCount: 12,
		queueType: 'preference_dpo',
		color: '#cfe0f5'
	},
	{
		id: 'contratti-fornitori-eu',
		name: 'contratti-fornitori-eu',
		pendingCount: 3,
		queueType: 'benchmark_validation',
		color: '#f3d9a4'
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

export const handlers = [
	http.post('/api/login', async ({ request }) => {
		const body = (await request.json()) as { email?: string; password?: string };

		await delay(600);

		const user = FAKE_USERS.find((u) => u.email === body.email && u.password === body.password);

		if (!user) {
			return HttpResponse.json({ error: 'Email o password non corretti.' }, { status: 401 });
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
	})

	// Aggiungi qui altri endpoint man mano che sviluppi il resto della UI.
];
