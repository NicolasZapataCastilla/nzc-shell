import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import { acciones } from "../lib/acciones.ts";
import { nombreVisible, sinCodigo } from "../lib/integraciones.ts";
import {
	avisoDeOlvido,
	carpetaDeLaMemoria,
	corregirRecuerdo,
	etiquetasEnEspanol,
	etiquetasEnIngles,
	motorDeMemoriam,
	olvidarRecuerdo,
	proyectoDeMemoria,
	recuerdoEnMarkdown,
	recuerdosRecientes,
	ultimaVersion,
	type VistaMemoria,
	verRecuerdo,
	volverAVersionAnterior,
} from "../lib/memoria-vista.ts";
import { borrarSobreTi, cambiarAcompanamiento, guardarSobreTi, leerPersona } from "../lib/persona.ts";
import { confirmar, elegir } from "../lib/selector.ts";
import { type Nota, notasEnProceso } from "../memoriam/pi/estado/nota.ts";
import { destinoMemoria } from "../memoriam/pi/capa/memoria.ts";
import { parteComunDe } from "../memoriam/pi/wiki/herramienta.ts";
import { type Hueco, listarHuecos } from "../memoriam/pi/wiki/huecos.ts";
import { listarPaginas, type Pagina } from "../memoriam/pi/wiki/wiki.ts";

const VACIA: VistaMemoria = { estado: "cargando", general: true, recuerdos: [], wiki: [], preguntas: [], notas: [] };

export default function memoria(pi: ExtensionAPI) {
	if (process.env.OA_SUBAGENTE === "1") return;
	let ctxActual: ExtensionContext | undefined;
	pi.on("session_shutdown", () => {
		ctxActual = undefined;
	});
	let vista: VistaMemoria = VACIA;
	let proyectoMotor: string | undefined;
	let generacion = 0;

	const redibujar = () => acciones().redibujarPanel?.();
	const raizGit = (cwd: string) => {
		try {
			return execFileSync("git", ["rev-parse", "--show-toplevel"], { cwd, encoding: "utf8", windowsHide: true, stdio: ["ignore", "pipe", "ignore"], timeout: 5000 }).trim();
		} catch {
			return undefined;
		}
	};

	const local = (cwd: string) => {
		const comun = parteComunDe(cwd);
		let wiki: Pagina[] = [];
		let preguntas: Hueco[] = [];
		try {
			if (comun) wiki = listarPaginas(comun.parte);
			if (comun) preguntas = listarHuecos(comun.parte).abiertos;
		} catch {
		}
		const raiz = raizGit(cwd);
		let notas: Nota[] = [];
		try {
			if (raiz) notas = notasEnProceso(raiz);
		} catch {
			notas = [];
		}
		return { wiki, preguntas, notas, general: destinoMemoria(cwd).tipo === "general" };
	};

	const ESPERAS_MS = [1500, 4000, 8000];
	const recargar = async (intento = 0): Promise<void> => {
		const ctx = ctxActual;
		if (!ctx) return;
		const yo = ++generacion;
		const motor = motorDeMemoriam();
		const deAqui = local(ctx.cwd);
		if (!motor) {
			vista = { ...VACIA, ...deAqui, estado: "sin-memoria" };
			return redibujar();
		}
		try {
			proyectoMotor = await proyectoDeMemoria(motor, ctx.cwd);
			const recuerdos = proyectoMotor ? await recuerdosRecientes(motor, proyectoMotor) : [];
			if (yo !== generacion) return;
			vista = { ...deAqui, estado: "lista", proyecto: proyectoMotor, recuerdos };
		} catch (e) {
			if (yo !== generacion) return;
			const espera = ESPERAS_MS[intento];
			vista = { ...VACIA, ...deAqui, estado: espera ? "cargando" : "error", error: (e as Error).message };
			if (espera) setTimeout(() => void (yo === generacion && recargar(intento + 1)), espera).unref?.();
		}
		redibujar();
	};

	const nombreDelProyecto = () => (vista.proyecto ? sinCodigo(nombreVisible(vista.proyecto, ctxActual?.cwd ?? process.cwd())) : "");

	const abrir = (id: string, titulo: string, subtitulo: string, markdown: string) => {
		if (!acciones().abrirTexto?.({ id, titulo, subtitulo, markdown })) ctxActual?.ui.notify("Se ve en el visor del medio: agranda la ventana.", "warning");
	};

	const verUno = async (id: number) => {
		const ctx = ctxActual;
		const motor = motorDeMemoriam();
		if (!ctx || !motor) return;
		const carpeta = carpetaDeLaMemoria(ctx.cwd);
		const r = await verRecuerdo(motor, id);
		if (!r) {
			ctx.ui.notify("Ese recuerdo ya no está en la memoria.", "warning");
			return recargar();
		}
		const version = ultimaVersion(carpeta, id);
		abrir(`memoria:${id}`, "RECUERDO", vista.proyecto ? `Memoria del proyecto ${nombreDelProyecto()}` : "Memoria general", recuerdoEnMarkdown(r, version));
		const CORREGIR = "✎ Corregir";
		const VOLVER = "↶ Volver a la versión anterior";
		const OLVIDAR = "Olvidar para siempre";
		const CERRAR = "‹ Volver";
		const elegido = await elegir(ctx, r.titulo, [CORREGIR, ...(version ? [VOLVER] : []), OLVIDAR, CERRAR], CERRAR);
		let olvidado = false;
		try {
			if (elegido === CORREGIR) {
				const visto = etiquetasEnEspanol(r.contenido);
				const nuevo = await ctx.ui.editor(`Corregir: ${r.titulo}`, visto);
				if (nuevo === undefined || nuevo.trim() === visto.trim()) return;
				await corregirRecuerdo(motor, carpeta, r, etiquetasEnIngles(nuevo, r.contenido));
				ctx.ui.notify("Recuerdo corregido. Si hace falta, vuelves a la versión anterior desde el mismo recuerdo.", "info");
			} else if (elegido === VOLVER) {
				if (!(await confirmar(ctx, "Volver a la versión anterior", `«${r.titulo}» vuelve a decir lo que decía antes de la última corrección.`, { si: "Sí, volver", no: "No" }))) return;
				await volverAVersionAnterior(motor, carpeta, id);
				ctx.ui.notify("Volvió la versión anterior.", "info");
			} else if (elegido === OLVIDAR) {
				const si = await confirmar(ctx, "Olvidar para siempre", `«${r.titulo}» se borra de la memoria y NO se puede recuperar. El agente ya no lo va a tener en cuenta.`, { si: "Sí, olvidarlo", no: "No, dejarlo", marcarNo: true });
				if (!si) return;
				await olvidarRecuerdo(motor, carpeta, r);
				olvidado = true;
				pi.sendMessage({ customType: "recuerdo-olvidado", content: avisoDeOlvido(r), display: false }, ctx.isIdle() ? { triggerTurn: false } : { deliverAs: "nextTurn" });
				ctx.ui.notify("Recuerdo olvidado.", "info");
			} else return;
		} catch (e) {
			ctx.ui.notify(`No se pudo: ${(e as Error).message}`, "error");
		}
		await recargar();
		if (olvidado) abrir(`memoria:${id}`, "RECUERDO", "Olvidado", "*Este recuerdo se olvidó y ya no está en la memoria.*");
		else {
			const otra = await verRecuerdo(motor, id).catch(() => undefined);
			if (otra) abrir(`memoria:${id}`, "RECUERDO", vista.proyecto ? `Memoria del proyecto ${nombreDelProyecto()}` : "Memoria general", recuerdoEnMarkdown(otra, ultimaVersion(carpeta, id)));
		}
	};

	const sobreTi = async () => {
		const ctx = ctxActual;
		const texto = leerPersona().sobreTi;
		if (!ctx || !texto) return;
		abrir("sobre-ti", "SOBRE TI", "Lo que sé de ti", texto);
		const CORREGIR = "✎ Corregir";
		const CONVERSAR = "Conversar de nuevo para conocerte";
		const BORRAR = "Borrar lo que sé de ti";
		const CERRAR = "‹ Volver";
		const elegido = await elegir(ctx, "Lo que sé de ti", [CORREGIR, CONVERSAR, BORRAR, CERRAR], CERRAR);
		if (elegido === CORREGIR) {
			const nuevo = await ctx.ui.editor("Corregir lo que sé de ti", texto);
			if (nuevo === undefined || nuevo.trim() === texto) return;
			let motivo: string | undefined;
			if (nuevo.trim()) motivo = guardarSobreTi(nuevo);
			else borrarSobreTi();
			ctx.ui.notify(motivo ?? "Listo: el agente lo recibe así desde el próximo pedido.", motivo ? "warning" : "info");
		} else if (elegido === CONVERSAR) acciones().conocerte?.();
		else if (elegido === BORRAR) {
			if (!(await confirmar(ctx, "Borrar lo que sé de ti", "El agente deja de recibirlo desde el próximo pedido. Cómo quieres que te acompañe queda igual.", { si: "Sí, borrarlo", no: "No" }))) return;
			borrarSobreTi();
			ctx.ui.notify("Borrado. Si quieres, vuelves a conversar desde SOBRE TI.", "info");
		}
		redibujar();
	};

	acciones().memoria = {
		vista: () => vista,
		recargar: () => void recargar(),
		ver: (id) => void verUno(id),
		wiki: (p) => abrir(`wiki:${p.relativa}`, "PÁGINA DEL PROYECTO", p.titulo, p.cuerpo),
		pregunta: (h) => abrir(`pregunta:${h.id}`, "PREGUNTA ABIERTA", nombreDelProyecto(), `# ${h.pregunta}\n\nFalta averiguarlo. Cuando tengas la respuesta, díselo a la IA en el chat: la anota en las páginas del proyecto, con tu permiso.`),
		acompanar: () => {
			const ctx = ctxActual;
			if (ctx) void cambiarAcompanamiento((titulo, opciones, actual) => elegir(ctx, titulo, opciones, actual)).then(redibujar);
		},
		sobreTi: () => void sobreTi(),
		detalle: () => abrir("memoria:error", "MEMORIA", "Qué dijo Memoriam", `Tus recuerdos siguen guardados en su archivo: lo que falló es leerlos ahora.\n\n\`\`\`\n${vista.error ?? ""}\n\`\`\`\n\nPrueba «↻ Reintentar». Si sigue igual, cierra y vuelve a abrir nzc-shell.`),
		nota: (n) => {
			let texto = n.cuerpo;
			try {
				texto = readFileSync(n.ruta, "utf8").replace(/^---[\s\S]*?---\s*/, "");
			} catch {
			}
			abrir(`nota:${n.ruta}`, "NOTA DEL PROPÓSITO", n.titulo, texto);
		},
	};

	pi.on("session_start", (_e, ctx) => {
		ctxActual = ctx;
		vista = VACIA;
		if (!ctx.hasUI) return;
		setTimeout(() => void recargar(), 2500);
	});
	pi.on("agent_end", (_e, ctx) => {
		ctxActual = ctx;
		if (ctx.hasUI) void recargar();
	});
}
