// Calcola i giorni trascorsi da una data ISO 8601 (UTC) rispetto ad "adesso".
// Unico punto dell'app che fa questo calcolo — così quando arriverà il backend
// vero, con timestamp reali dal DB, non c'è nient'altro da toccare.
export function daysSince(isoDate: string): number {
	const then = new Date(isoDate).getTime();
	const now = Date.now();
	return Math.max(0, Math.floor((now - then) / (1000 * 60 * 60 * 24)));
}
