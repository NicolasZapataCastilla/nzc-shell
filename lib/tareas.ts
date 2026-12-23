export const TODO_STATUS = {
	PENDING: "pending",
	IN_PROGRESS: "in_progress",
	BLOCKED: "blocked",
	DONE: "done",
	DROPPED: "dropped",
} as const;

export type TodoStatus = (typeof TODO_STATUS)[keyof typeof TODO_STATUS];

export interface TodoTask {
	id: number;
	title: string;
	status: TodoStatus;
	note?: string;
}

export interface TodoState {
	tasks: TodoTask[];
	nextId: number;
	updatedTurn: number | null;
}

export interface TodoTaskInput {
	id?: number;
	title?: string;
	status?: string;
	note?: string;
}

export interface TodoParams {
	action: string;
	tasks?: TodoTaskInput[];
	id?: number;
	title?: string;
	status?: string;
	note?: string;
}

export interface TodoResult {
	state: TodoState;
	text: string;
	error?: string;
}

export const TODO_DETAILS_KEY = "gentleTodo";
export const TODO_TOOL_NAME = "todo";
export const STATUS_GLYPH: Record<TodoStatus, string> = { pending: "○", in_progress: "◐", blocked: "⊘", done: "✓", dropped: "✕" };

const STATUS_ALIASES: Record<string, TodoStatus> = {
	completed: "done",
	complete: "done",
	doing: "in_progress",
	todo: "pending",
	cancelled: "dropped",
	canceled: "dropped",
	abandoned: "dropped",
};
const STATUS_LIST = "pending, in_progress, blocked, done, or dropped";
const BLOCKED_NEEDS_NOTE = "blocked needs a note naming what it waits for";

export function emptyTodo(): TodoState {
	return { tasks: [], nextId: 1, updatedTurn: null };
}

function limpiarTerminal(texto: string): string {
	return Array.from(texto)
		.filter((c) => {
			const n = c.charCodeAt(0);
			return n >= 32 && n !== 127;
		})
		.join("");
}

function cleanText(value: unknown): string {
	return typeof value === "string" ? limpiarTerminal(value).replace(/\s+/g, " ").trim() : "";
}

function parseStatus(value: unknown): TodoStatus | undefined {
	if (value === undefined || value === null || value === "") return "pending";
	if (typeof value !== "string") return undefined;
	const normalized = value.trim().toLowerCase().replace(/[\s-]+/g, "_");
	if ((Object.values(TODO_STATUS) as string[]).includes(normalized)) return normalized as TodoStatus;
	return STATUS_ALIASES[normalized];
}

const countStatus = (state: TodoState, status: TodoStatus) => state.tasks.filter((t) => t.status === status).length;

export function todoSummary(state: TodoState): { done: number; total: number; open: number } {
	const done = countStatus(state, "done");
	return { done, total: state.tasks.length, open: state.tasks.length - done - countStatus(state, "dropped") };
}

function summaryText(state: TodoState): string {
	const { done, total } = todoSummary(state);
	const inProgress = countStatus(state, "in_progress");
	const blocked = countStatus(state, "blocked");
	const dropped = countStatus(state, "dropped");
	return `${total} ${total === 1 ? "task" : "tasks"} · ${done} done · ${inProgress} in progress${blocked ? ` · ${blocked} blocked` : ""}${dropped ? ` · ${dropped} dropped` : ""}`;
}

const taskLine = (t: TodoTask) => `[${t.status}] #${t.id} ${t.title}${t.note ? ` — ${t.note}` : ""}`;

function buildTask(input: TodoTaskInput, id: number): TodoTask | string {
	const title = cleanText(input.title);
	if (title.length === 0) return "title is required";
	const status = parseStatus(input.status);
	if (status === undefined) return `unknown status "${input.status}" (use ${STATUS_LIST})`;
	const note = cleanText(input.note);
	if (status === "blocked" && note.length === 0) return BLOCKED_NEEDS_NOTE;
	return { id, title, status, ...(note ? { note } : {}) };
}

function write(state: TodoState, inputs: TodoTaskInput[], turn: number): TodoResult {
	const tasks: TodoTask[] = [];
	let nextId = state.nextId;
	for (const input of inputs) {
		const keepId = typeof input.id === "number" && Number.isInteger(input.id) && input.id > 0 && !tasks.some((t) => t.id === input.id);
		const id = keepId ? (input.id as number) : nextId++;
		nextId = Math.max(nextId, id + 1);
		const built = buildTask(input, id);
		if (typeof built === "string") return { state, text: `Error: ${built}`, error: built };
		tasks.push(built);
	}
	const next = { tasks, nextId, updatedTurn: turn };
	return { state: next, text: `Todo list written: ${summaryText(next)}` };
}

function update(state: TodoState, params: TodoParams, turn: number): TodoResult {
	const task = state.tasks.find((t) => t.id === params.id);
	if (!task) return { state, text: `Error: no task #${params.id}`, error: `no task #${params.id}` };
	if (params.status === undefined && params.title === undefined && params.note === undefined) {
		const error = "nothing to update: pass status, title, or note";
		return { state, text: `Error: ${error}`, error };
	}
	const built = buildTask({ id: task.id, title: params.title ?? task.title, status: params.status ?? task.status, note: params.note ?? task.note }, task.id);
	if (typeof built === "string") return { state, text: `Error: ${built}`, error: built };
	const next = { ...state, tasks: state.tasks.map((t) => (t.id === task.id ? built : t)), updatedTurn: turn };
	return { state: next, text: `#${built.id} ${built.title} ${task.status === built.status ? "updated" : `→ ${built.status}`}` };
}

export function applyTodo(state: TodoState, params: TodoParams, turn: number): TodoResult {
	switch (params.action) {
		case "write":
			return write(state, Array.isArray(params.tasks) ? params.tasks : [], turn);
		case "add": {
			const built = buildTask({ title: params.title, status: params.status, note: params.note }, state.nextId);
			if (typeof built === "string") return { state, text: `Error: ${built}`, error: built };
			const next = { tasks: [...state.tasks, built], nextId: state.nextId + 1, updatedTurn: turn };
			return { state: next, text: `Added #${built.id} ${built.title} (${built.status})` };
		}
		case "update":
			return update(state, params, turn);
		case "clear":
			return { state: { ...emptyTodo(), updatedTurn: turn }, text: `Cleared ${state.tasks.length} ${state.tasks.length === 1 ? "task" : "tasks"}` };
		case "list":
			return { state, text: state.tasks.length === 0 ? "No tasks." : state.tasks.map(taskLine).join("\n") };
		default: {
			const error = `unknown action "${params.action}" (use write, add, update, clear, or list)`;
			return { state, text: `Error: ${error}`, error };
		}
	}
}

export const TODO_PERSON_ENTRY = "tareas-persona";
export type CambioDePersona = "saltar" | "subir" | "bajar";

export function cambiarPorPersona(state: TodoState, id: number, cambio: CambioDePersona): TodoState {
	const i = state.tasks.findIndex((t) => t.id === id);
	if (i < 0) return state;
	if (cambio === "saltar") {
		const t = state.tasks[i];
		if (t.status === "done" || t.status === "dropped") return state;
		return { ...state, tasks: state.tasks.map((x) => (x.id === id ? { ...x, status: "dropped", note: "la persona la saltó" } : x)) };
	}
	const j = cambio === "subir" ? i - 1 : i + 1;
	if (j < 0 || j >= state.tasks.length) return state;
	const tasks = [...state.tasks];
	[tasks[i], tasks[j]] = [tasks[j], tasks[i]];
	return { ...state, tasks };
}

export function replayTodo(entries: readonly unknown[]): TodoState {
	let state = emptyTodo();
	for (const entry of entries as { type?: string; customType?: string; data?: Record<string, unknown>; message?: { role?: string; toolName?: string; isError?: boolean; details?: unknown } }[]) {
		const dePersona = entry?.type === "custom" && entry.customType === TODO_PERSON_ENTRY ? (entry.data?.[TODO_DETAILS_KEY] as TodoState | undefined) : undefined;
		if (dePersona && Array.isArray(dePersona.tasks)) {
			state = { tasks: dePersona.tasks, nextId: dePersona.nextId, updatedTurn: dePersona.updatedTurn ?? null };
			continue;
		}
		const m = entry?.message;
		if (entry?.type !== "message" || m?.role !== "toolResult" || m.toolName !== TODO_TOOL_NAME || m.isError === true) continue;
		const ours = (m.details as Record<string, unknown> | undefined)?.[TODO_DETAILS_KEY] as TodoState | undefined;
		if (ours && Array.isArray(ours.tasks)) state = { tasks: ours.tasks, nextId: ours.nextId, updatedTurn: ours.updatedTurn ?? null };
	}
	return state;
}

const TODO_PROMPT_BLOCK = [
	"## Todo list",
	"A small task (Task Size) uses no todo list: do it and report. For tracked or multi-step work, keep it current with the `todo` tool: mark a task in_progress before starting it, done right after finishing it, and rewrite the whole list with `write` whenever the plan changes. Update it before you end the turn.",
	"A blocked task waits on something outside the list: do not work on it until its condition holds. When the plan changes, mark the tasks it made obsolete dropped instead of leaving them pending or marking them done.",
	"While tasks stay open, the current list arrives as a hidden conversation message whenever it changes; the latest one is current, and it is not repeated here.",
].join("\n");

export const todoPromptBlock = () => TODO_PROMPT_BLOCK;

export const TODO_CLOSED_STATE = "Current todo list: no open tasks.";

export function todoStateMessage(state: TodoState): string | undefined {
	if (todoSummary(state).open === 0) return undefined;
	return ["Current todo list:", ...state.tasks.map((t, i) => `${i + 1}. [${t.status}] ${t.title}${t.note ? ` — ${t.note}` : ""}`)].join("\n");
}
