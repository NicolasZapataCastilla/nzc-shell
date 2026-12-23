import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import { Text } from "@earendil-works/pi-tui";
import { acciones } from "../lib/acciones.ts";
import { enEspanol } from "../lib/herramientas.ts";
import { elegirConMouse } from "../lib/selector.ts";
import {
	applyTodo, cambiarPorPersona, emptyTodo, replayTodo, STATUS_GLYPH, TODO_CLOSED_STATE, TODO_DETAILS_KEY, TODO_PERSON_ENTRY, TODO_TOOL_NAME, todoPromptBlock, todoStateMessage,
	todoSummary, type TodoParams, type TodoState,
} from "../lib/tareas.ts";

const STATUS_ENUM = ["pending", "in_progress", "blocked", "done", "dropped"];
const RECORDAR_TRAS = 4;
const RECORDATORIO = "The todo plan has not been reviewed during several tool-use turns. Check whether it still matches the work performed and update tasks where needed. Do not mark work done without verification.";
const ACCION: Record<string, string> = { write: "escribir", add: "agregar", update: "actualizar", clear: "limpiar", list: "ver" };

const PARAMETROS = {
	type: "object",
	additionalProperties: false,
	required: ["action"],
	properties: {
		action: { type: "string", enum: ["write", "add", "update", "clear", "list"], description: "write replaces the whole list; add appends one task; update changes one task by id; clear empties the list; list reports it." },
		tasks: {
			type: "array",
			description: "For write: the complete ordered list. Keep the id of tasks that already exist so their history survives; omit it for new ones.",
			items: {
				type: "object",
				additionalProperties: false,
				required: ["title"],
				properties: {
					id: { type: "integer", description: "Existing task id to keep." },
					title: { type: "string", description: "Short imperative title, e.g. 'Write the parser'." },
					status: { type: "string", enum: STATUS_ENUM, description: "Defaults to pending. blocked: open but waiting on something outside the list; dropped: will not be done, on purpose." },
					note: { type: "string", description: "What is happening right now, shown while in_progress; required for blocked, naming what it waits for." },
				},
			},
		},
		id: { type: "integer", description: "Task id for update." },
		title: { type: "string", description: "Title for add, or a new title for update." },
		status: { type: "string", enum: STATUS_ENUM, description: "Status for add or update." },
		note: { type: "string", description: "Note for add or update; required for blocked." },
	},
} as const;

let estado: TodoState = emptyTodo();
let turno = 0;
let turnosSinRevisar = 0;
let recordado = false;
let escribioEsteTurno = false;
let limpiarAlSiguiente = false;
let ultimoEnviado: string | undefined;
let pendiente: string | undefined;
let ctxActual: ExtensionContext | undefined;

function publicar(): void {
	acciones().tareas = () => ({
		lista: estado.tasks.map((t) => ({ id: t.id, titulo: t.title, estado: t.status, nota: t.note })),
		hechas: todoSummary(estado).done,
	});
	acciones().redibujarPanel?.();
}

export default function tareas(pi: ExtensionAPI): void {
	if (process.env.GENTLE_PI_AGENTS_CHILD === "1") return;

	const guardarFoto = (texto: string) => {
		pi.sendMessage({ customType: "tareas-estado", content: texto, display: false }, { triggerTurn: false });
		ultimoEnviado = texto;
		pendiente = texto;
	};

	acciones().cambiarTarea = (id, cambio) => {
		const nuevo = cambiarPorPersona(estado, id, cambio);
		if (nuevo === estado) return;
		estado = nuevo;
		pi.appendEntry(TODO_PERSON_ENTRY, { [TODO_DETAILS_KEY]: estado });
		publicar();
	};
	acciones().menuTarea = async (id) => {
		const ctx = ctxActual;
		const t = estado.tasks.find((x) => x.id === id);
		if (!ctx?.hasUI || !t || t.status === "done" || t.status === "dropped") return;
		const i = estado.tasks.indexOf(t);
		const opciones = ["Saltar esta tarea", ...(i > 0 ? ["Subir un lugar"] : []), ...(i < estado.tasks.length - 1 ? ["Bajar un lugar"] : []), "Cancelar"];
		const elegido = await elegirConMouse(ctx, t.title, opciones, "Cancelar", { ancho: 50, detalle: ["El agente recibe la lista nueva en su próximo paso."] });
		const cambio = elegido === "Saltar esta tarea" ? "saltar" : elegido === "Subir un lugar" ? "subir" : elegido === "Bajar un lugar" ? "bajar" : undefined;
		if (cambio) acciones().cambiarTarea?.(id, cambio);
	};

	pi.registerTool({
		name: TODO_TOOL_NAME,
		exposure: "deferred",
		label: "Tareas",
		description: enEspanol("tareas, lista de pendientes", "Plan and track multi-step work. Use write to set the whole list, update to move one task, add for a new one, clear to reset, list to read it back."),
		promptSnippet: "Track multi-step work; rewrite the whole list as the plan changes",
		promptGuidelines: [
			"Use todo for work with three or more steps or when the user hands you a list. Skip it for single trivial requests.",
			"Mark a task in_progress before starting it and done right after finishing it; keep exactly one task in_progress.",
			"Prefer write with the complete list whenever the plan changes; keep ids of tasks that already exist.",
			"Never mark a task done while tests fail or the work is partial; add a task for the blocker instead.",
			"Mark a task blocked with a note naming what it waits for only when that is outside the list (a person, another team, an authorization); a prerequisite in the list is ordering, so keep the task pending.",
			"When the plan changes, mark tasks it made obsolete dropped, never done; dropped tasks no longer count as open.",
		],
		parameters: PARAMETROS,
		executionMode: "sequential",
		renderCall(args, theme) {
			const p = args as TodoParams;
			return new Text(theme.fg("toolTitle", `${STATUS_GLYPH.in_progress} tareas · ${ACCION[p.action] ?? p.action}`), 0, 0);
		},
		renderResult(resultado, opciones, theme) {
			const texto = resultado.content.map((p) => (p.type === "text" ? p.text : "")).join("\n");
			return new Text(opciones.expanded ? texto : theme.fg("muted", texto.split("\n")[0] ?? ""), 0, 0);
		},
		async execute(_id, params) {
			const r = applyTodo(estado, params as TodoParams, turno);
			if (!r.error) {
				estado = r.state;
				limpiarAlSiguiente = false;
				if ((params as TodoParams).action !== "list") {
					turnosSinRevisar = 0;
					recordado = false;
					escribioEsteTurno = true;
					const foto = todoStateMessage(estado) ?? (ultimoEnviado === undefined ? undefined : TODO_CLOSED_STATE);
					if (foto !== undefined && foto !== ultimoEnviado) guardarFoto(foto);
				}
				publicar();
			}
			return { content: [{ type: "text", text: r.text }], details: { [TODO_DETAILS_KEY]: r.state, ...(r.error ? { error: r.error } : {}) } };
		},
	});

	pi.on("session_shutdown", () => {
		ctxActual = undefined;
	});
	pi.on("session_start", (_e, ctx: ExtensionContext) => {
		ctxActual = ctx;
		const rama = ctx.sessionManager.getBranch();
		const recuperada = replayTodo(rama);
		estado = recuperada.tasks.length > 0 && todoSummary(recuperada).open === 0 ? { ...recuperada, tasks: [] } : recuperada;
		turno = rama.filter((e) => (e as { type?: string }).type === "message" && (e as { message?: { role?: string } }).message?.role === "user").length;
		turnosSinRevisar = 0;
		recordado = false;
		escribioEsteTurno = false;
		ultimoEnviado = undefined;
		pendiente = undefined;
		publicar();
	});

	pi.on("before_agent_start", (evento) => {
		turno += 1;
		if (limpiarAlSiguiente) {
			estado = { ...estado, tasks: [] };
			limpiarAlSiguiente = false;
			publicar();
		}
		const opciones = evento.systemPromptOptions as { appendSystemPrompt?: string };
		const bloque = todoPromptBlock();
		if (!(opciones.appendSystemPrompt ?? "").includes(bloque)) opciones.appendSystemPrompt = opciones.appendSystemPrompt ? `${opciones.appendSystemPrompt}\n\n${bloque}` : bloque;
		return undefined;
	});

	pi.on("turn_end", (evento) => {
		const m = evento.message as { role?: string; content?: { type?: string }[] };
		if (!escribioEsteTurno && m.role === "assistant" && m.content?.some((p) => p.type === "toolCall")) turnosSinRevisar += 1;
		escribioEsteTurno = false;
		pendiente = undefined;
	});

	pi.on("context", (evento) => {
		const extra: { role: "custom"; customType: string; content: string; display: false; timestamp: number }[] = [];
		const ultima = [...evento.messages].reverse().find((m) => (m as { customType?: string }).customType === "tareas-estado") as { content?: unknown } | undefined;
		const vista = typeof ultima?.content === "string" ? ultima.content : undefined;
		const foto = todoStateMessage(estado) ?? (vista === undefined || vista === TODO_CLOSED_STATE ? undefined : TODO_CLOSED_STATE);
		if (foto !== undefined && vista !== foto) {
			extra.push({ role: "custom", customType: "tareas-estado", content: foto, display: false, timestamp: Date.now() });
			if (pendiente !== foto) guardarFoto(foto);
		}
		const accionable = estado.tasks.some((t) => t.status === "pending" || t.status === "in_progress");
		if (!recordado && turnosSinRevisar >= RECORDAR_TRAS && accionable) {
			recordado = true;
			extra.push({ role: "custom", customType: "tareas-recordatorio", content: RECORDATORIO, display: false, timestamp: Date.now() });
		}
		if (!extra.length) return undefined;
		return { messages: [...evento.messages, ...extra] as typeof evento.messages };
	});

	pi.on("agent_end", () => {
		if (estado.tasks.length > 0 && todoSummary(estado).open === 0) limpiarAlSiguiente = true;
		publicar();
	});
}
