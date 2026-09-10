export type BackendInfo = {
	version: string;
	status: string;
	gpuAvailable: boolean;
	gpuType: string;
	gpuMemorySize: string;
	ramSize: string;
	diskSize: string;
};

type BackendState = {
	info: BackendInfo | null;
	loading: boolean;
	error: string | null;
};

let state = $state<BackendState>({ info: null, loading: false, error: null });

// Evita richieste duplicate se più componenti chiamano load() prima che la prima finisca.
let inFlight: Promise<void> | null = null;

async function load(token: string | null): Promise<void> {
	if (state.info || inFlight) return inFlight ?? Promise.resolve();

	state.loading = true;
	state.error = null;

	inFlight = (async () => {
		try {
			const res = await fetch('/api/backend', {
				headers: token ? { Authorization: `Bearer ${token}` } : {}
			});

			if (!res.ok) {
				state.error = 'BACKEND_INFO_LOAD_FAILED';
				return;
			}

			const data = await res.json();
			state.info = {
				version: data.version,
				status: data.status,
				gpuAvailable: data.GPU === 'available',
				gpuType: data.GPU_type,
				gpuMemorySize: data.GPU_memory_size,
				ramSize: data.RAM_size,
				diskSize: data.Disk_size
			};
		} catch {
			state.error = 'BACKEND_INFO_LOAD_FAILED';
		} finally {
			state.loading = false;
			inFlight = null;
		}
	})();

	return inFlight;
}

export const backend = {
	get info() {
		return state.info;
	},
	get loading() {
		return state.loading;
	},
	get error() {
		return state.error;
	},
	load
};
