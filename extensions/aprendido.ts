import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { type ExtensionAPI, type ExtensionContext, getAgentDir } from "@earendil-works/pi-coding-agent";
import { Text } from "@earendil-works/pi-tui";
import { acciones } from "../lib/acciones.ts";
import { abiertos, anotarAprendido, aprendidoEnMarkdown, bloqueAprendido, carpetaDeAprendido, cambiarEstado, listarAprendido, olvidarAprendido, paraProponer, pedidoDesdeAprendido } from "../lib/aprendido.ts";
import { enEspanol } from "../lib/herramientas.ts";
import { listarPerfiles } from "../lib/perfiles.ts";
import { proyectoDeCarpeta } from "../lib/proyectos.ts";
import { confirmar, elegirConMouse } from "../lib/selector.ts";
import { archivoDeUsos, contarUso, guardarVersionAnterior, mejorasDe, mismaRuta, nombreConocido, type Pieza, piezas, skillLeida } from "../lib/skills-y-hooks.ts";

const PAQUETE = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const VOLVER = "‹ Volver";
const SKILL = "Volverlo una skill";
const HOOK = "Volverlo un hook";
const DESPUES = "Ahora no";
const DEJAR = "No proponerlo más";
const REABRIR = "Volver a tenerlo en cuenta";
const OLVIDAR = "Olvidarlo";
const ESPERA_MS = 400;

const REGLA = [
	"<learning>",
	"When the person corrects you, rejects something you delivered, or your own check shows that work you had given as done was wrong, first fix it, then log it once with aprendido (action anotar): the general lesson, not the anecdote. Not for a change of mind, a typo or a failure you fixed before delivering.",
	"</learning>",
].join("\n");

const PARAMETROS = {
	type: "object",
	additionalProperties: false,
	required: ["accion"],
	properties: {
		accion: { type: "string", enum: ["anotar", "listar", "resuelto"] },
		tema: { type: "string", description: "anotar: the kind of mistake in 2 to 5 words, in the person's language, the same words if it is already in <learned>." },
		fallo: { type: "string", description: "anotar: what went wrong, one sentence." },
		causa: { type: "string", description: "anotar: why it happened, one sentence." },
		mejor: { type: "string", description: "anotar: what to do from now on, one sentence that works without this conversation." },
		alcance: { type: "string", enum: ["proyecto", "siempre"], description: "anotar: proyecto (default), or siempre when the lesson holds for any project; siempre carries no names or data of this one." },
		skill: { type: "string", description: "anotar: the skill that was in use and did not prevent it. resuelto: the skill or hook that now takes care of it." },
		id: { type: "string", description: "resuelto: the id of the mistake." },
	},
} as const;
type Params = { accion: "anotar" | "listar" | "resuelto"; tema?: string; fallo?: string; causa?: string; mejor?: string; alcance?: "proyecto" | "siempre"; skill?: string; id?: string };

export default function aprendido(pi: ExtensionAPI): void {
	if (process.env.OA_SUBAGENTE === "1") return;
	let ctxActual: ExtensionContext | undefined;
	let bloque: string | undefined;
	let porProponer: { carpeta: string; id: string } | undefined;
	const antes = new Map<string, { pieza: Pieza; texto: string }>();
	const conCopia = new Set<string>();

	const general = () => carpetaDeAprendido(undefined, join(getAgentDir(), ".."));
	const delProyecto = (cwd: string): string | undefined => {
		try {
			const carpeta = proyectoDeCarpeta(cwd)?.carpeta;
			return carpeta ? carpetaDeAprendido(carpeta, "") : undefined;
		} catch {
			return undefined;
		}
	};
	const carpetas = (cwd: string) => [delProyecto(cwd), general()].filter((c): c is string => !!c);
	const todos = (cwd: string) => carpetas(cwd).flatMap((carpeta) => listarAprendido(carpeta).map((a) => ({ a, carpeta })));
	const donde = (cwd: string, id: string) => todos(cwd).find((x) => x.a.id === id);
	const pedir = (texto: string) => pi.sendUserMessage(texto, ctxActual?.isIdle() ? undefined : { deliverAs: "followUp" });
	const existentes = (): Pieza[] => [...piezas(getAgentDir(), ctxActual?.cwd ?? process.cwd(), PAQUETE), ...listarPerfiles(getAgentDir()).flatMap((p) => [...p.skills, ...p.hooks])];
	const mejoras = (a: { skill?: string }) => mejorasDe(a.skill, existentes());
	const nombrada = (dicho: string | undefined) => {
		const cargadas = pi.getCommands().filter((c) => c.source === "skill").map((c) => c.name.replace(/^skill:/, ""));
		return nombreConocido(dicho, [...existentes().map((p) => p.nombre), ...cargadas]);
	};
	const releer = () => {
		if (ctxActual) bloque = bloqueAprendido(abiertos(todos(ctxActual.cwd).map((x) => x.a)));
	};
	const redibujar = () => acciones().redibujarPanel?.();

	const proponer = async () => {
		const ctx = ctxActual;
		const pendiente = porProponer;
		if (!ctx || !pendiente || ctx.mode !== "tui" || !ctx.isIdle()) return;
		porProponer = undefined;
		const a = listarAprendido(pendiente.carpeta).find((x) => x.id === pendiente.id);
		if (!a || !paraProponer(a)) return;
		const opciones = mejoras(a);
		const filas = [...(a.skill ? opciones.map((m) => m.fila) : [SKILL, HOOK]), DESPUES, DEJAR];
		const detalle = [`Ya pasó ${a.veces.length} veces: ${a.tema}.`, `Cómo hacerlo bien: ${a.mejor}`, "", ...(a.skill ? [] : ["Skill: la IA lo sabe y lo aplica con criterio.", "Hook: una regla que se cumple siempre, sin gastar tokens."])];
		acciones().avisar?.("pregunta");
		const elegido = await elegirConMouse(ctx, "Un error que se repite", filas, DESPUES, { ancho: Math.min(96, Math.max(56, ...detalle.map((d) => d.length + 6))), detalle, visibles: filas.length });
		if (elegido === DEJAR) cambiarEstado(pendiente.carpeta, a.id, "dejado");
		else if (elegido === SKILL) pedir(pedidoDesdeAprendido(a, "skill"));
		else if (elegido === HOOK) pedir(pedidoDesdeAprendido(a, "hook"));
		else {
			const mejora = opciones.find((m) => m.fila === elegido);
			if (mejora) pedir(pedidoDesdeAprendido(a, mejora.como));
		}
		releer();
		redibujar();
	};

	const ver = async (id: string): Promise<void> => {
		const ctx = ctxActual;
		const x = ctx && donde(ctx.cwd, id);
		if (!ctx || !x) return;
		const { a, carpeta } = x;
		acciones().abrirTexto?.({ id: `aprendido:${a.id}`, titulo: "ERROR APRENDIDO", subtitulo: carpeta === general() ? "Vale para todos tus proyectos" : "De este proyecto", markdown: aprendidoEnMarkdown(a) });
		const suyas = mejoras(a);
		const opciones = [VOLVER, ...(a.estado === "abierto" ? [...(a.skill ? suyas.map((m) => m.fila) : [SKILL, HOOK]), DEJAR] : [REABRIR]), OLVIDAR];
		const elegido = await elegirConMouse(ctx, a.tema, opciones, VOLVER, { ancho: Math.min(96, Math.max(48, a.mejor.length + 6)), detalle: [a.mejor], visibles: opciones.length });
		if (!elegido || elegido === VOLVER) return;
		if (elegido === DEJAR) cambiarEstado(carpeta, a.id, "dejado");
		else if (elegido === REABRIR) cambiarEstado(carpeta, a.id, "abierto");
		else if (elegido === HOOK) pedir(pedidoDesdeAprendido(a, "hook"));
		else if (elegido === OLVIDAR) {
			if (!(await confirmar(ctx, "Olvidar este error", `«${a.tema}» se borra y la IA ya no lo tendrá en cuenta.`, { si: "Sí, olvidarlo", no: "No, dejarlo", marcarNo: true }))) return;
			olvidarAprendido(carpeta, a.id);
			ctx.ui.notify("Error olvidado.", "info");
		} else pedir(pedidoDesdeAprendido(a, suyas.find((m) => m.fila === elegido)?.como ?? "skill"));
		releer();
		redibujar();
	};

	acciones().aprendido = {
		lista: () => (ctxActual ? todos(ctxActual.cwd).map((x) => x.a) : []),
		ver,
	};

	pi.registerTool({
		name: "aprendido",
		exposure: "deferred",
		label: "Aprendido",
		description: enEspanol("errores aprendidos, anotar un error", "Mistakes this environment learns from: anotar logs one (the same one again adds up, and when it repeats the person is asked whether to turn it into a skill or a hook), listar shows them, resuelto closes one that a skill or hook now takes care of."),
		promptSnippet: "Log a mistake so it is not repeated",
		parameters: PARAMETROS,
		renderCall(args, theme) {
			const p = args as Params;
			return new Text(theme.fg("toolTitle", "✎ aprendido · ") + theme.fg("muted", p.tema ?? p.skill ?? p.accion ?? ""), 0, 0);
		},
		renderResult(resultado, _opciones, theme) {
			return new Text(theme.fg("muted", resultado.content.map((p) => (p.type === "text" ? p.text : "")).join(" ").split("\n")[0] ?? ""), 0, 0);
		},
		async execute(_id, params, _senal, _alActualizar, ctx) {
			const p = params as Params;
			ctxActual = ctx;
			const responder = (t: string) => ({ content: [{ type: "text" as const, text: t }], details: {} });
			if (p.accion === "listar") {
				const lista = todos(ctx.cwd).map((x) => x.a);
				return responder(lista.length ? lista.map((a) => `${a.id} · ${a.estado} · ${a.veces.length}x · ${a.tema}: ${a.mejor}${a.pasoA ? ` (${a.pasoA})` : ""}`).join("\n") : "No mistakes logged yet.");
			}
			if (p.accion === "resuelto") {
				const x = p.id ? donde(ctx.cwd, p.id.trim()) : undefined;
				if (!x) return responder("There is no mistake with that id. Use listar to see them.");
				if (!p.skill?.trim()) return responder("Say in skill which skill or hook takes care of it now.");
				const cuida = nombrada(p.skill);
				if (!cuida) return responder("Not closed: no skill or hook has that name. Save it first and pass its exact name.");
				cambiarEstado(x.carpeta, x.a.id, "resuelto", cuida);
				releer();
				redibujar();
				return responder(`Closed: «${x.a.tema}» is now covered by ${cuida}. If it happens again, it opens by itself.`);
			}
			const faltan = (["tema", "fallo", "causa", "mejor"] as const).filter((c) => !p[c]?.trim());
			if (faltan.length) return responder(`anotar needs ${faltan.join(", ")}.`);
			const skill = nombrada(p.skill);
			const propia = delProyecto(ctx.cwd);
			const carpeta = p.alcance === "siempre" || !propia ? general() : propia;
			const { aprendido: a, repetido, volvio } = anotarAprendido(carpeta, { tema: p.tema!, fallo: p.fallo!, causa: p.causa!, mejor: p.mejor!, skill, sesion: ctx.sessionManager.getSessionId() });
			if (repetido && paraProponer(a)) porProponer = { carpeta, id: a.id };
			redibujar();
			const cierre = `${p.skill?.trim() && !skill ? "The skill was left out: none has that name. " : ""}Go on with the request; do not talk about this note unless the person asks.`;
			if (volvio) return responder(`Logged again (${a.veces.length} times): ${volvio} was supposed to prevent it and did not. The person will be asked whether to improve it. ${cierre}`);
			return responder(`${repetido ? `Logged again (${a.veces.length} times); the person will be asked whether to turn it into a skill or a hook` : "Logged"}: «${a.tema}». ${cierre}`);
		},
	});

	pi.on("before_agent_start", (evento) => {
		const opciones = evento.systemPromptOptions as { appendSystemPrompt?: string };
		for (const parte of [REGLA, bloque]) {
			if (parte && !(opciones.appendSystemPrompt ?? "").includes(parte)) opciones.appendSystemPrompt = opciones.appendSystemPrompt ? `${opciones.appendSystemPrompt}\n\n${parte}` : parte;
		}
		return undefined;
	});

	const contar = (skill: string | undefined) => {
		try {
			if (skill) contarUso(archivoDeUsos(getAgentDir()), skill);
		} catch {
		}
	};
	pi.on("input", (evento) => {
		conCopia.clear();
		contar(/^\/skill:([a-z0-9-]+)/.exec(evento.text ?? "")?.[1]);
		return { action: "continue" as const };
	});
	pi.on("tool_call", (evento, ctx) => {
		const ruta = (evento.input as { path?: string }).path;
		if (!ruta) return undefined;
		if (evento.toolName === "read") contar(skillLeida(ruta));
		if (evento.toolName !== "write" && evento.toolName !== "edit") return undefined;
		try {
			const completa = resolve(ctx.cwd, ruta);
			const pieza = conCopia.has(completa) ? undefined : piezas(getAgentDir(), ctx.cwd, PAQUETE).find((p) => p.origen !== "nzc" && mismaRuta(p.ruta, completa));
			if (pieza) antes.set(evento.toolCallId, { pieza, texto: readFileSync(pieza.ruta, "utf8") });
		} catch {
		}
		return undefined;
	});
	pi.on("tool_result", (evento) => {
		const previo = antes.get(evento.toolCallId);
		if (!previo) return undefined;
		antes.delete(evento.toolCallId);
		try {
			if (!evento.isError && guardarVersionAnterior(previo.pieza, previo.texto)) conCopia.add(resolve(previo.pieza.ruta));
		} catch {
		}
		return undefined;
	});

	pi.on("session_start", (_e, ctx) => {
		ctxActual = ctx;
		porProponer = undefined;
		conCopia.clear();
		antes.clear();
		releer();
		redibujar();
	});
	pi.on("agent_end", (_e, ctx) => {
		ctxActual = ctx;
		if (porProponer) setTimeout(() => void proponer().catch(() => {}), ESPERA_MS).unref?.();
	});
	pi.on("session_shutdown", () => {
		ctxActual = undefined;
	});
}
