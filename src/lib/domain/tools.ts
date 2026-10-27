// Strumenti dell'agente (backend lib/tools): formato unico, catalogo,
// importazione da OpenAPI e MCP, altri agenti come strumenti.
import * as m from '$lib/paraglide/messages.js';

export type ToolEffect = 'read' | 'write' | 'irreversible';
export type ToolSource = 'catalog' | 'openapi' | 'mcp' | 'manual' | 'agent';
export type AgentToolStatus = 'ok' | 'revoked' | 'unavailable';

// Il formato unico (lib/tools/spec.py ToolSpec). Testi liberi NON tradotti.
export type ToolSpec = {
	name: string;
	description: string;
	parameters: Record<string, unknown>;
	result?: Record<string, unknown> | null;
	effect: ToolEffect;
	executor: { kind: 'catalog' | 'http' | 'mcp' | 'agent'; [key: string]: unknown };
	credentials: string[];
	source: ToolSource;
};

export type Tool = ToolSpec & {
	id: string;
	version: number;
	createdAt: string;
	updatedAt: string;
	// Solo per gli strumenti che chiedono a un altro agente.
	agentStatus?: AgentToolStatus;
	// query_sql: database d'esempio caricato (nome del file), null = dati generati dal teacher.
	sample?: string | null;
	// Solo nella risposta del caricamento: tabelle senza dati, che genererà il teacher.
	emptyTables?: string[];
};

export function isSqlTool(tool: ToolSpec): boolean {
	return tool.executor.kind === 'catalog' && tool.executor.catalogId === 'query_sql';
}

// Una voce del catalogo standard: configSchema è un JSON Schema "object".
export type CatalogEntry = {
	id: string;
	title: string;
	summary: string;
	configSchema: JsonSchema;
	defaults: Record<string, unknown>;
};

export type JsonSchema = {
	type?: string;
	properties?: Record<string, JsonSchema>;
	required?: string[];
	enum?: string[];
	items?: JsonSchema;
	minimum?: number;
	maximum?: number;
	pattern?: string;
	description?: string;
};

// Esito della prova manuale (POST /api/tools/{id}/try, backend lib/tools/trial.py):
// executed false con preview = azione di scrittura non inviata.
export type ToolTryResult = {
	executed: boolean;
	ok: boolean;
	result?: unknown;
	error?: string;
	preview?: Record<string, unknown>;
	durationMs?: number;
};

// Argomenti d'esempio da completare per la prova: i parametri dello schema
// con un valore vuoto del loro tipo (o il default, o la prima opzione).
export function argumentsSkeleton(parameters: Record<string, unknown>): Record<string, unknown> {
	const properties = ((parameters as JsonSchema).properties ?? {}) as Record<string, JsonSchema & { default?: unknown }>;
	const out: Record<string, unknown> = {};
	for (const [name, schema] of Object.entries(properties)) {
		if (schema.default !== undefined) out[name] = schema.default;
		else if (schema.enum?.length) out[name] = schema.enum[0];
		else if (schema.type === 'integer' || schema.type === 'number') out[name] = 0;
		else if (schema.type === 'boolean') out[name] = false;
		else if (schema.type === 'array') out[name] = [];
		else if (schema.type === 'object') out[name] = {};
		else out[name] = '';
	}
	return out;
}

// Un candidato dell'anteprima OpenAPI/MCP: uno strumento o un errore.
export type ImportCandidate = { operation: string; tool?: ToolSpec; error?: string };

export type AgentAccessStatus = 'own' | 'pending' | 'approved' | 'rejected' | 'revoked' | null;

export type PublishedAgent = {
	pipelineId: string;
	name: string;
	owner: string | null;
	purpose: string;
	audience: string;
	language: string;
	version: string;
	publishedAt: string;
	access: AgentAccessStatus;
};

export type AccessRequest = {
	id: string;
	agentPipeline: string;
	agentName: string | null;
	version: string;
	requester: string | null;
	requesterEmail: string | null;
	status: 'pending' | 'approved' | 'rejected' | 'revoked';
	message: string;
	requestedAt: string;
	decidedAt: string | null;
};

export const TOOL_EFFECTS: ToolEffect[] = ['read', 'write', 'irreversible'];
export const ENV_NAME_PATTERN = /^[A-Z][A-Z0-9_]{1,127}$/;
export const TOOL_NAME_PATTERN = /^[a-z][a-z0-9_]{1,63}$/;

export function effectLabel(effect: ToolEffect): string {
	switch (effect) {
		case 'read':
			return m.tools_effect_read();
		case 'write':
			return m.tools_effect_write();
		case 'irreversible':
			return m.tools_effect_irreversible();
	}
}

export function sourceLabel(source: ToolSource): string {
	switch (source) {
		case 'catalog':
			return m.tools_source_catalog();
		case 'openapi':
			return 'OpenAPI';
		case 'mcp':
			return 'MCP';
		case 'manual':
			return m.tools_source_manual();
		case 'agent':
			return m.tools_source_agent();
	}
}

export function agentStatusLabel(status: AgentToolStatus): string {
	switch (status) {
		case 'ok':
			return m.tools_agent_status_ok();
		case 'revoked':
			return m.tools_agent_status_revoked();
		case 'unavailable':
			return m.tools_agent_status_unavailable();
	}
}

export function accessStatusLabel(status: AgentAccessStatus | 'cancelled'): string {
	switch (status) {
		case 'own':
			return m.tools_access_own();
		case 'pending':
			return m.tools_access_pending();
		case 'approved':
			return m.tools_access_approved();
		case 'rejected':
			return m.tools_access_rejected();
		case 'revoked':
			return m.tools_access_revoked();
		default:
			return m.tools_access_none();
	}
}

// Valori di un campo di configurazione da testo: le liste si scrivono
// separate da virgole.
export function configValue(schema: JsonSchema, text: string): unknown {
	const trimmed = text.trim();
	if (schema.type === 'array') return trimmed ? trimmed.split(',').map((s) => s.trim()).filter(Boolean) : [];
	if (schema.type === 'integer' || schema.type === 'number') return trimmed === '' ? undefined : Number(trimmed);
	return trimmed === '' ? undefined : trimmed;
}

export function configText(value: unknown): string {
	if (Array.isArray(value)) return value.join(', ');
	return value === undefined || value === null ? '' : String(value);
}
