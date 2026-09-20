import { goto } from '$app/navigation';
import { auth } from '$lib/stores/auth.svelte';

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
