import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import { acciones } from "../lib/acciones.ts";
import { elegirConMouse } from "../lib/selector.ts";
import {
	abrirEnNavegador, avisoSinDetener, buscarProceso, CARPETA_SALIDAS, cerrarTodos, cola, completarPuertos, detenerProcesos, duracion, duracionCorta,
	hayOtrasPestanas, leerProcesos, quitarProceso, vistaDeSalida, type Proceso,
} from "../lib/procesos.ts";
import { conUnaVez, ocupado } from "../lib/una-vez.ts";
import { Text } from "@earendil-works/pi-tui";
import { appendFileSync } from "node:fs";
import { join } from "node:path";
import { enEspanol } from "../lib/herramientas.ts";
import { iniciar, registro } from "../lib/segundo-plano.ts";

function estado(p: Proceso): string {
	if (p.fin === undefined) return `running for ${duracion(Date.now() - p.inicio)}${p.puerto ? ` on http://localhost:${p.puerto}` : ""}`;
	return `finished${p.codigo !== undefined && p.codigo !== null ? ` with exit code ${p.codigo}` : ""} after ${duracion(p.fin - p.inicio)}`;
}

const PARAMETROS = {
	type: "object",
	additionalProperties: false,
	required: ["accion"],
	properties: {
		accion: { type: "string", enum: ["iniciar", "ver", "listar", "detener"], description: "iniciar: start comando in the background. ver: show the latest output of job id. listar: all jobs of the environment (every tab). detener: stop job id." },
		comando: { type: "string", description: "For iniciar: the bash command (for example a dev server: npm run dev)." },
		nombre: { type: "string", description: "For iniciar: a short name for the job (2 to 4 words, for example 'servidor del sistema')." },
		id: { type: "number", description: "For ver and detener: the job number." },
		lineas: { type: "number", description: "For ver: how many of the latest output lines (default 40, max 400)." },
	},
} as const;
type Params = { accion: "iniciar" | "ver" | "listar" | "detener"; comando?: string; nombre?: string; id?: number; lineas?: number };

async function menuDeProceso(ctx: ExtensionContext, id: number): Promise<void> {
	const p = buscarProceso(id);
	if (!p) return ctx.ui.notify("Ese proceso ya no está en la lista.", "info");
	const corriendo = p.fin === undefined;
	const ABRIR = `Abrir en Chrome (localhost:${p.puerto})`;
	const VER = "Ver su salida";
	const DETENER = "Detenerlo";
	const QUITAR = "Quitar de la lista";
	const opciones = ["‹ Volver", ...(corriendo && p.puerto ? [ABRIR] : []), VER, corriendo ? DETENER : QUITAR];
	const titulo = `${p.grupo}${p.parte ? " · " + p.parte : ""} · ${p.nombre}`;
	const puerto = p.puerto ? `Puerto ${p.puerto} (http://localhost:${p.puerto})` : corriendo ? "Sin página para abrir (no es una página, o todavía arranca)" : "";
	const cuando = corriendo ? `Corriendo hace ${duracionCorta(Date.now() - p.inicio)}` : p.detenido ? "Detenido" : "Terminó solo";
	const elegido = await elegirConMouse(ctx, titulo, opciones, opciones[1], {
		ancho: 60,
		detalle: [...(puerto ? [puerto] : []), cuando],
	});
	if (!elegido || elegido === "‹ Volver") return;
	if (elegido === ABRIR) return abrirEnNavegador(`http://localhost:${p.puerto}`);
	if (elegido === DETENER) {
		const sinDetener = detenerProcesos([p]);
		if (sinDetener.length) return ctx.ui.notify(avisoSinDetener(sinDetener), "warning");
		return ctx.ui.notify(`Detenido: ${p.nombre}.`, "info");
	}
	if (elegido === QUITAR) return quitarProceso(p);
	const ok = acciones().abrirTexto?.(vistaDeSalida(p));
	if (!ok) ctx.ui.notify((cola(p.archivo, 200) || "(sin salida todavía)").slice(-600), "info");
}

export default function segundoPlano(pi: ExtensionAPI): void {
	pi.registerTool({
		name: "segundo_plano",
		exposure: "deferred",
		label: "Segundo plano",
		description: enEspanol("segundo plano, servidor, procesos largos",
			"Run long-lived commands in the background (dev servers, watchers, long builds) while you keep working, then read their output or stop them. " +
			"Use it instead of bash for anything that does not finish by itself or takes more than about 2 minutes. To look at a local page, start its dev server here and open it with the navegador MCP tools. " +
			"Jobs belong to the whole environment: the person sees them in the PROCESOS section of MAIN, shown while something runs (grouped by project and part, with their port) and can stop them; they keep running if this tab closes and stop when the last tab of the environment closes."),
		promptSnippet: "Start, inspect and stop background commands such as dev servers",
		parameters: PARAMETROS,
		executionMode: "sequential",
		renderCall(args, theme) {
			const p = args as Params;
			const que = p.accion === "iniciar" ? (p.nombre || p.comando || "") : p.id !== undefined ? `#${p.id}` : "";
			return new Text(theme.fg("toolTitle", `▶ segundo plano · ${p.accion}`) + (que ? theme.fg("muted", ` · ${que}`) : ""), 0, 0);
		},
		renderResult(resultado, opciones, theme) {
			const texto = resultado.content.map((p) => (p.type === "text" ? p.text : "")).join("\n");
			return new Text(opciones.expanded ? texto : theme.fg("muted", texto.split("\n")[0] ?? ""), 0, 0);
		},
		async execute(_id, params, _senal, _alActualizar, ctx) {
			const p = params as Params;
			const responder = (t: string) => ({ content: [{ type: "text" as const, text: t }], details: {} });
			registro().aviso = ctx.hasUI ? (t) => ctx.ui.notify(t, "info") : undefined;
			if (p.accion === "listar") {
				const lista = leerProcesos();
				return responder(lista.length ? lista.map((t) => `#${t.id} ${t.nombre} (${t.grupo}${t.parte ? " · " + t.parte : ""}): ${estado(t)}`).join("\n") : "No background jobs.");
			}
			if (p.accion === "iniciar") {
				if (!p.comando?.trim()) return responder("Missing comando.");
				const t = iniciar(p.comando, ctx.cwd, p.nombre);
				if (typeof t === "string") return responder(t);
				await new Promise((res) => setTimeout(res, 1500));
				await completarPuertos();
				const ahora = buscarProceso(t.id) ?? t;
				return responder(`Started background job #${t.id} (${t.nombre}), ${estado(ahora)}.\nFirst output:\n${cola(t.archivo, 20) || "(none yet)"}`);
			}
			const t = p.id !== undefined ? buscarProceso(p.id) : undefined;
			if (!t) return responder(`No job with id ${p.id}. Use listar.`);
			if (p.accion === "detener") {
				if (detenerProcesos([t]).length) return responder(`Could not stop job #${t.id} (${t.nombre}): Windows did not answer in time, it is still running. Try again shortly.`);
				return responder(`Stopped job #${t.id} (${t.nombre}).`);
			}
			const n = Math.min(400, Math.max(1, p.lineas ?? 40));
			return responder(`#${t.id} ${t.nombre}: ${estado(t)}\n${cola(t.archivo, n) || "(no output yet)"}`);
		},
	});

	let ctxActual: ExtensionContext | undefined;
	pi.on("session_shutdown", () => {
		ctxActual = undefined;
	});
	pi.on("agent_end", (_evento, ctx) => { if (ctx) ctxActual = ctx; });
	pi.on("session_start", (evento, ctx) => {
		ctxActual = ctx;
		if ((evento as { reason?: string }).reason === "reload") return;
		if (ctx.mode === "tui" && !hayOtrasPestanas() && !registro().propios.size) cerrarTodos();
	});

	pi.on("session_shutdown", (evento, ctx) => {
		if ((evento as { reason?: string }).reason !== "quit") return;
		if (ctx.mode !== "tui") {
			detenerProcesos(leerProcesos().filter((p) => p.dueno === process.pid));
			return;
		}
		if (!hayOtrasPestanas()) cerrarTodos();
	});

	acciones().procesoMenu = async (id: number) => {
		const anotar = (que: string) => {
			try { appendFileSync(join(CARPETA_SALIDAS, "clics.log"), `${new Date().toISOString()} pestaña ${process.pid} proceso #${id}: ${que}\n`); } catch {  }
		};
		const ctx = ctxActual;
		if (!ctx) return anotar("sin pantalla todavía");
		if (ocupado()) {
			anotar("otra ventana abierta");
			return ctx.ui.notify("Hay otra ventana abierta: ciérrala primero (Esc).", "info");
		}
		anotar("abre la ventana");
		await conUnaVez(async () => {
			try {
				await menuDeProceso(ctx, id);
			} catch (e) {
				anotar(`falló: ${(e as Error).message}`);
				ctx.ui.notify(`No pude abrir el proceso: ${(e as Error).message}`, "error");
			}
		});
	};
}
