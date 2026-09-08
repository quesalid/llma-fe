// Avvia i mock MSW solo in sviluppo, prima che qualsiasi componente parta a fare fetch.
export const init = async () => {
	if (import.meta.env.DEV) {
		const { worker } = await import('$lib/mocks/browser');
		await worker.start({
			onUnhandledRequest: 'bypass' // richieste non mockate passano al di fuori (es. verso Paraglide, asset, ecc.)
		});
	}
};

await init();
