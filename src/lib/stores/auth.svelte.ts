export type AuthUser = {
	email: string;
	name: string;
	isAdmin: boolean;
	isReviewer: boolean;
};

type AuthState = {
	token: string | null;
	user: AuthUser | null;
};

const STORAGE_KEY = 'auth';

function loadInitial(): AuthState {
	if (typeof sessionStorage === 'undefined') return { token: null, user: null };
	const raw = sessionStorage.getItem(STORAGE_KEY);
	if (!raw) return { token: null, user: null };
	try {
		return JSON.parse(raw);
	} catch {
		return { token: null, user: null };
	}
}

let state = $state<AuthState>(loadInitial());

function persist() {
	if (typeof sessionStorage === 'undefined') return;
	sessionStorage.setItem(STORAGE_KEY, JSON.stringify(state));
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
		state.token = token;
		state.user = user;
		persist();
	},
	logout() {
		state.token = null;
		state.user = null;
		persist();
	}
};
