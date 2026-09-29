import { goto } from '$app/navigation';
import { auth } from '$lib/stores/auth.svelte';
import { computeUnavailableReasonLabel } from '$lib/domain/labels';

// Wrapper attorno a fetch che allega l'header Authorization e reagisce a un
// 401: prova prima a rinnovare il token (può capitare che sia scaduto proprio
// mentre la richiesta era in volo) e ripete la chiamata una sola volta; se il
// rinnovo fallisce (sessione scaduta, tokenVersion invalidata da logout/cambio
// password su un altro device, ecc.) fa logout e reindirizza al login.
export async function apiFetch(input: string, init: RequestInit = {}): Promise<Response> {
	const doFetch = () =>
		fetch(input, {
			...init,
			headers: {
				...init.headers,
				...(auth.token ? { Authorization: `Bearer ${auth.token}` } : {})
			}
		});

	let res = await doFetch();

	if (res.status === 401 && auth.isLoggedIn) {
		const renewed = await auth.renew();
		res = renewed ? await doFetch() : res;
	}

	if (res.status === 401 && !auth.isLoggedIn) {
		goto('/login?expired=1');
	}

	return res;
}

// Messaggio da mostrare all'utente per una risposta non ok. Il backend manda
// `detail` come oggetto {code, message} quando l'errore è spiegabile
// all'utente (es. 422 "la fase non può girare in locale"): si traduce il
// codice, e solo per un codice non noto si mostra message (in italiano).
// Altrimenti detail è una stringa tecnica in inglese ("Invalid transition"):
// in quel caso meglio il messaggio generico del chiamante.
export async function apiErrorMessage(res: Response, fallback: string): Promise<string> {
	try {
		const body = await res.json();
		const detail = body?.detail;
		if (typeof detail?.code === 'string' && typeof detail?.message === 'string') {
			return computeUnavailableReasonLabel(detail);
		}
	} catch {
		// corpo non JSON: si usa il fallback
	}
	return fallback;
}
