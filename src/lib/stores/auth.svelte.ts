export type AuthUser = {
	email: string;
	name: string;
	isAdmin: boolean;
	isReviewer: boolean;
};

type AuthState = {
	token: string | null;
	user: AuthUser | null;
	expiresAt: number | null; // epoch ms, decodificato dal claim "exp" del JWT
};

const STORAGE_KEY = 'auth';

// Rinnoviamo un po' prima della scadenza effettiva per non rischiare che una
// richiesta parta con un token appena scaduto.
const RENEW_BUFFER_MS = 60 * 1000;
// Se il rinnovo fallisce per un problema di rete (non per sessione invalida),
// ritentiamo dopo un breve intervallo invece di sloggare subito l'utente.
const RENEW_RETRY_DELAY_MS = 30 * 1000;

// Decodifica il claim "exp" di un JWT senza verificarne la firma (la verifica
// è compito del backend): ci serve solo per sapere quando schedulare il rinnovo.
// I token finti usati dai mock di sviluppo non sono JWT validi: in quel caso
// torniamo null e semplicemente non pianifichiamo un rinnovo proattivo.
function decodeExpiry(token: string): number | null {
	try {
		const payload = token.split('.')[1];
		if (!payload) return null;
		const json = atob(payload.replace(/-/g, '+').replace(/_/g, '/'));
		const decoded = JSON.parse(json) as { exp?: number };
		return typeof decoded.exp === 'number' ? decoded.exp * 1000 : null;
	} catch {
		return null;
	}
}

function loadInitial(): AuthState {
	if (typeof sessionStorage === 'undefined') return { token: null, user: null, expiresAt: null };
	const raw = sessionStorage.getItem(STORAGE_KEY);
	if (!raw) return { token: null, user: null, expiresAt: null };
	try {
		const parsed = JSON.parse(raw);
		return {
			token: parsed.token ?? null,
			user: parsed.user ?? null,
			expiresAt: parsed.expiresAt ?? (parsed.token ? decodeExpiry(parsed.token) : null)
		};
	} catch {
		return { token: null, user: null, expiresAt: null };
	}
}

let state = $state<AuthState>(loadInitial());

function persist() {
	if (typeof sessionStorage === 'undefined') return;
	sessionStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

let renewTimer: ReturnType<typeof setTimeout> | null = null;
let renewInFlight: Promise<boolean> | null = null;

function clearRenewTimer() {
	if (renewTimer) {
		clearTimeout(renewTimer);
		renewTimer = null;
	}
}

function scheduleRenew(delayOverrideMs?: number) {
	clearRenewTimer();
	if (typeof window === 'undefined' || !state.token) return;

	let delay = delayOverrideMs;
	if (delay === undefined) {
		if (state.expiresAt === null) return; // token non decodificabile: niente rinnovo proattivo
		delay = state.expiresAt - Date.now() - RENEW_BUFFER_MS;
	}

	renewTimer = setTimeout(
		() => {
			renew();
		},
		Math.max(delay, 0)
	);
}

function logout() {
	clearRenewTimer();
	state.token = null;
	state.user = null;
	state.expiresAt = null;
	persist();
}

function setToken(token: string) {
	state.token = token;
	state.expiresAt = decodeExpiry(token);
	persist();
	scheduleRenew();
}

async function doRenew(): Promise<boolean> {
	const currentToken = state.token;
	if (!currentToken) return false;

	try {
		const res = await fetch('/api/renew', {
			method: 'POST',
			headers: { Authorization: `Bearer ${currentToken}` }
		});

		if (!res.ok) {
			logout();
			return false;
		}

		const data = await res.json();
		setToken(data.token);
		return true;
	} catch {
		// errore di rete: la sessione potrebbe essere ancora valida, si ritenta
		// più tardi invece di sloggare l'utente per un problema temporaneo.
		scheduleRenew(RENEW_RETRY_DELAY_MS);
		return false;
	}
}

function renew(): Promise<boolean> {
	if (!renewInFlight) {
		renewInFlight = doRenew().finally(() => {
			renewInFlight = null;
		});
	}
	return renewInFlight;
}

// Logout esplicito dell'utente: la pulizia locale è immediata e non dipende
// dall'esito della chiamata al backend (l'utente non deve restare "bloccato"
// loggato per un problema di rete). La chiamata a /api/logout è best-effort e
// serve a invalidare il token lato server (bump di tokenVersion) così che non
// possa più essere riusato, ad es. se era stato intercettato.
async function endSession() {
	const token = state.token;
	logout();
	if (!token) return;
	try {
		await fetch('/api/logout', {
			method: 'POST',
			headers: { Authorization: `Bearer ${token}` }
		});
	} catch {
		// best-effort: la sessione locale è comunque già stata invalidata
	}
}

export const auth = {
	get token() {
		return state.token;
	},
	get user() {
		return state.user;
	},
	get isLoggedIn() {
		return state.token !== null;
	},
	login(token: string, user: AuthUser) {
		state.user = user;
		setToken(token);
	},
	logout,
	endSession,
	// Da chiamare all'avvio dell'app (mount del layout autenticato): rischedula il
	// rinnovo per una sessione ripristinata da sessionStorage, dato che il timer
	// in memoria non sopravvive a un reload della pagina.
	startSession() {
		if (!state.token) return;
		scheduleRenew();
	},
	// Rinnovo esplicito con deduplica: usato sia dallo scheduler interno sia dal
	// client HTTP quando una richiesta riceve 401. Ritorna true se il token è
	// stato rinnovato con successo.
	renew
};
