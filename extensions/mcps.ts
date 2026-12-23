import type { ExtensionAPI, ExtensionCommandContext } from "@earendil-works/pi-coding-agent";
import { acciones } from "../lib/acciones.ts";
import { enEspanol } from "../lib/herramientas.ts";
import { bloqueApagados, esDeConexion, estadoDe, pedidoDeConexion, pistaDeApagados, prender, registradosDe, servidoresMcp } from "../lib/mcp.ts";
import { elegirConMouse, pedirTexto } from "../lib/selector.ts";
import { unaVez } from "../lib/una-vez.ts";

const VOLVER = "‹ Volver";
const AGREGAR = "＋ Agregar una herramienta";
const PRENDER = "Prender";
const APAGAR = "Apagar";
const RECARGAR = "Recargar";
const QUITAR = "Quitar";

async function elegir(ctx: ExtensionCommandContext, titulo: string, filas: [string, string][], detalle: string[] = []): Promise<number | undefined> {
	const columna = Math.max(...filas.map(([a]) => a.length));
	const opciones = filas.map(([a, b]) => (b ? `${a.padEnd(columna)}  ${b}` : a));
	const ancho = Math.max(titulo.length + 6, ...detalle.map((d) => d.length + 6), ...opciones.map((o) => o.length + 8));
	const elegido = await elegirConMouse(ctx, titulo, opciones, undefined, { ancho, visibles: opciones.length, detalle });
	return elegido === undefined ? undefined : opciones.indexOf(elegido);
}

const TOPE_PRENDER_MS = 90_000;

const despues = (texto: string) => setTimeout(() => acciones().comando?.(texto), 300);

type CtxUi = {
	cwd: string;
	hasUI?: boolean;
	ui?: {
		select?: (titulo: string, opciones: string[]) => Promise<string | undefined>;
		notify?: (t: string, tipo?: "info" | "warning" | "error") => void;
		setStatus?: (clave: string, texto: string | undefined) => void;
	};
};
type Confirmar = (ctx: unknown, titulo: string, mensaje: string, textos?: { si?: string; no?: string; marcarNo?: boolean }) => Promise<boolean>;

const texto = (t: string) => ({ content: [{ type: "text" as const, text: t }], details: {} });

async function pedirPermiso(ctx: CtxUi, titulo: string, mensaje: string, si: string, no: string): Promise<boolean> {
	const global = globalThis as unknown as Record<symbol, { confirmar?: Confirmar } | undefined>;
	const confirmar = global[Symbol.for("organizacion-agentica.acciones")]?.confirmar;
	if (confirmar) return confirmar(ctx, titulo, mensaje, { si, no, marcarNo: true });
	if (!ctx.ui?.select) return false;
	return (await ctx.ui.select(`${titulo}\n${mensaje}`, [no, si])) === si;
}

export default function mcps(pi: ExtensionAPI): void {
	if (process.env.GENTLE_PI_AGENTS_CHILD === "1") return;

	function esperarPrendido(ctx: CtxUi, nombre: string): Promise<number> {
		const inicio = Date.now();
		const estado = (texto: string | undefined) => {
			try {
				ctx.ui?.setStatus?.("mcps", texto);
			} catch {
			}
		};
		const avisar = (texto: string, tipo: "info" | "warning") => {
			try {
				ctx.ui?.notify?.(texto, tipo);
			} catch {
			}
		};
		estado(`⏳ Prendiendo ${nombre}…`);
		return new Promise((listo) => {
			const reloj = setInterval(() => {
				const [s] = servidoresMcp(pi.getAllTools(), ctx.cwd, registradosDe(pi)).filter((x) => x.nombre === nombre);
				if (s?.herramientas) {
					clearInterval(reloj);
					estado(undefined);
					avisar(`"${nombre}" prendido para esta sesión.`, "info");
					listo(s.herramientas);
				} else if (!s || s.apagado || Date.now() - inicio > TOPE_PRENDER_MS) {
					clearInterval(reloj);
					estado(undefined);
					if (s && !s.apagado) avisar(`"${nombre}" no respondió. Prueba Recargar en /mcps.`, "warning");
					listo(0);
				}
			}, 500);
			reloj.unref?.();
		});
	}

	pi.on("before_agent_start", (evento: { systemPromptOptions?: unknown }, ctx: CtxUi) => {
		try {
			const b = bloqueApagados(servidoresMcp(pi.getAllTools(), ctx.cwd, registradosDe(pi)));
			const opciones = evento.systemPromptOptions as { appendSystemPrompt?: string } | undefined;
			if (b && opciones && typeof opciones === "object" && !(opciones.appendSystemPrompt ?? "").includes(b)) {
				opciones.appendSystemPrompt = opciones.appendSystemPrompt ? `${opciones.appendSystemPrompt}\n\n${b}` : b;
			}
		} catch {
		}
		return undefined;
	});

	pi.on("tool_result", (evento, ctx) => {
		if (evento.toolName !== "tool_search" || !evento.content.some((c) => c.type === "text" && c.text.includes("No matching tools found"))) return undefined;
		const pista = pistaDeApagados(servidoresMcp(pi.getAllTools(), ctx.cwd, registradosDe(pi)));
		return pista ? { content: [...evento.content, { type: "text" as const, text: pista }] } : undefined;
	});

	pi.registerTool({
		name: "prender_mcp",
		exposure: "deferred",
		label: "Prender un MCP",
		description: enEspanol("prender MCP, navegador, herramientas apagadas",
			"Turn on, for this session only, an MCP server of this place that is off (listed in <mcp-apagados>). " +
			"The person approves with one click; it waits until the server brings its tools and says how many. Give a short reason in Spanish. " +
			"Use it only when the request needs that server and your other tools do not cover it (web_search and fetch_content already read the web). " +
			"Never ask the person to type a command; if they say no, continue without it and do not insist."),
		promptSnippet: "Ask the person to turn on an MCP server that is off, with one click",
		parameters: {
			type: "object",
			properties: {
				nombre: { type: "string", description: "The server name, as in <mcp-apagados>." },
				motivo: { type: "string", description: "Why the request needs it, in a few Spanish words for the person." },
			},
			required: ["nombre", "motivo"],
		} as never,
		executionMode: "sequential",
		async execute(_id: string, params: unknown, _senal: unknown, _alActualizar: unknown, ctx: CtxUi) {
			const p = params as { nombre?: string; motivo?: string };
			const nombre = (p.nombre ?? "").trim();
			const s = servidoresMcp(pi.getAllTools(), ctx.cwd, registradosDe(pi)).find((x) => x.nombre === nombre);
			if (!s?.delEntorno) return texto(`There is no MCP server "${nombre}" of this place. The ones that are off are listed in <mcp-apagados>.`);
			if (!s.apagado) return texto(`"${nombre}" is already on (${s.herramientas} tools). Use it.`);
			if (ctx.hasUI === false) return texto("Not turned on: it needs the person's click and this session has no screen. Tell them to turn it on in /mcps.");
			const ok = await pedirPermiso(ctx, `La IA pide un MCP: "${nombre}"`, `${(p.motivo ?? "").trim() || "Lo necesita para tu pedido."}\nQueda prendido solo en esta sesión.`, "Prender", "Ahora no");
			const freno = ok && esDeConexion(nombre) ? await acciones().frenoDeConexion?.(ctx as never, nombre) : undefined;
			if (freno) return texto(`"${nombre}" was NOT turned on: the review of its code found something that does not come in: ${freno}. Tell the person why in simple words; do not work around it.`);
			if (!ok) return texto(`The person did NOT turn on "${nombre}". Continue without it, or explain what is missing; do not insist.`);
			if (!prender(nombre, true)) return texto(`Could not turn on "${nombre}".`);
			const n = await esperarPrendido(ctx, nombre);
			return texto(n ? `"${nombre}" is ON for this session with ${n} tools. Reach them through codemode (searchTools / describeNamespace("mcp__${nombre}")).` : `"${nombre}" did not answer in time. Tell the person to try Recargar in /mcps.`);
		},
	} as never);

	async function agregar(ctx: ExtensionCommandContext): Promise<void> {
		const cual = (await pedirTexto(ctx, "¿Qué herramienta quieres conectar?", "El nombre del programa o servicio"))?.trim();
		if (!cual) return;
		pi.sendUserMessage(pedidoDeConexion(cual), ctx.isIdle() ? undefined : { deliverAs: "followUp" });
	}

	async function menu(ctx: ExtensionCommandContext): Promise<void> {
		for (;;) {
			const servidores = servidoresMcp(pi.getAllTools(), ctx.cwd, registradosDe(pi));
			const filas: [string, string][] = [...servidores.map((s): [string, string] => [s.nombre, estadoDe(s)]), [AGREGAR, "la IA la busca y la conecta"]];
			const i = await elegir(ctx, "Herramientas MCP", filas, ["Arrancan apagadas; prender vale solo para esta sesión."]);
			if (i === undefined) return;
			if (i === servidores.length) {
				await agregar(ctx);
				return;
			}
			const s = servidores[i];
			if (!s?.delEntorno) {
				despues("/mcp");
				return;
			}
			const prenderlo = async () => {
				const freno = esDeConexion(s.nombre) ? await acciones().frenoDeConexion?.(ctx, s.nombre) : undefined;
				if (freno) {
					ctx.ui.notify(`"${s.nombre}" no se prende: ${freno}.`, "error");
					return;
				}
				if (prender(s.nombre, true)) void esperarPrendido(ctx, s.nombre);
				else ctx.ui.notify(`No se pudo prender "${s.nombre}".`, "warning");
			};
			const deConexion = esDeConexion(s.nombre);
			if (s.apagado && !deConexion) {
				await prenderlo();
				return;
			}
			const opciones: [string, string][] = s.apagado
				? [[VOLVER, ""], [PRENDER, "solo para esta sesión"]]
				: [[VOLVER, ""], [APAGAR, "deja de correr y el modelo ya no lo ve"], [RECARGAR, "si no responde"]];
			if (deConexion) opciones.push([QUITAR, "borra la conexión de este lugar"]);
			const j = await elegir(ctx, `"${s.nombre}" está ${s.apagado ? "apagado" : "prendido"}`, opciones);
			if (j === undefined) return;
			const accion = opciones[j]![0];
			if (accion === VOLVER) continue;
			if (accion === PRENDER) await prenderlo();
			else if (accion === APAGAR) {
				if (prender(s.nombre, false)) ctx.ui.notify(`"${s.nombre}" quedó apagado.`, "info");
			} else if (accion === RECARGAR) {
				ctx.ui.notify(`Recargando "${s.nombre}"…`, "info");
				despues(`/mcp reconnect ${s.nombre}`);
			} else if (accion === QUITAR) await acciones().quitarConexion?.(ctx, s.nombre);
			return;
		}
	}

	pi.registerCommand("mcps", { description: "Prender o apagar las herramientas MCP", handler: unaVez(async (_a, ctx) => menu(ctx)) });
}
