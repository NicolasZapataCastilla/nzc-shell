import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, relative } from "node:path";
import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import { acciones } from "../lib/acciones.ts";
import { nombreVisible, sinCodigo } from "../lib/integraciones.ts";
import {
	avisoDeOlvido,
	buscarRecuerdos,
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
import { confirmar, elegir, pedirTexto } from "../lib/selector.ts";
import { type Nota, notasEnProceso } from "../memoriam/pi/estado/nota.ts";
import { destinoMemoria } from "../memoriam/pi/capa/memoria.ts";
import { parteComunDe } from "../memoriam/pi/wiki/herramienta.ts";
import { anotarHueco, type Hueco, listarHuecos } from "../memoriam/pi/wiki/huecos.ts";
import { dejarNota } from "../memoriam/pi/wiki/bandeja.ts";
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

	const recargar = async () => {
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
			const busqueda = vista.busqueda && proyectoMotor ? { texto: vista.busqueda.texto, resultados: await buscarRecuerdos(motor, proyectoMotor, vista.busqueda.texto) } : undefined;
			if (yo !== generacion) return;
			vista = { ...deAqui, estado: "lista", proyecto: proyectoMotor, recuerdos, busqueda };
		} catch (e) {
			if (yo !== generacion) return;
			vista = { ...VACIA, ...deAqui, estado: "error", error: (e as Error).message };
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
				await corregirRecuerdo(motor, carpeta, r, etiquetasEnIngles(nuevo));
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

	const buscar = async () => {
		const ctx = ctxActual;
		if (!ctx) return;
		const texto = (await pedirTexto(ctx, "Buscar en los recuerdos", "Palabras de lo que buscas"))?.trim();
		if (!texto) return;
		vista = { ...vista, busqueda: { texto, resultados: [] } };
		await recargar();
	};

	const anotarPregunta = async () => {
		const ctx = ctxActual;
		const comun = ctx ? parteComunDe(ctx.cwd) : undefined;
		if (!ctx || !comun) return;
		const pregunta = await pedirTexto(ctx, `Pregunta para ${comun.proyecto}: algo que falta saber`);
		if (!pregunta?.trim()) return;
		const rel = relative(dirname(comun.parte), ctx.cwd);
		const parte = rel && !rel.startsWith("..") ? rel.split(/[\\/]/)[0] : undefined;
		const h = anotarHueco(comun.parte, { pregunta, parte, proposito: acciones().sesion?.yo().proposito });
		ctx.ui.notify(h.nuevo ? `❓ Pregunta ${h.hueco.id} anotada para ${comun.proyecto}.` : `Esa pregunta ya estaba abierta como ${h.hueco.id}.`, "info");
		await recargar();
	};
	const notaEnLaBandeja = async () => {
		const ctx = ctxActual;
		const comun = ctx ? parteComunDe(ctx.cwd) : undefined;
		if (!ctx || !comun) return;
		const nota = await pedirTexto(ctx, `Nota sobre ${comun.proyecto}: algo que se dijo o se notó (queda en la bandeja con fecha y hora; el agente la procesa cuando se lo pidas)`);
		if (!nota?.trim()) return;
		const n = dejarNota(comun.parte, nota);
		ctx.ui.notify(`📥 Nota guardada en la bandeja de ${comun.proyecto} (${n.nombre}).`, "info");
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
		buscar: () => void buscar(),
		quitarBusqueda: () => {
			vista = { ...vista, busqueda: undefined };
			redibujar();
		},
		wiki: (p) => abrir(`wiki:${p.relativa}`, "WIKI", p.titulo, p.cuerpo),
		pregunta: (h) => abrir(`pregunta:${h.id}`, "PREGUNTA ABIERTA", nombreDelProyecto(), `# ${h.pregunta}\n\nSe responde pidiéndoselo al agente: la marca como resuelta en la wiki, con tu permiso.`),
		anotarPregunta: () => void anotarPregunta(),
		acompanar: () => {
			const ctx = ctxActual;
			if (ctx) void cambiarAcompanamiento((titulo, opciones, actual) => elegir(ctx, titulo, opciones, actual)).then(redibujar);
		},
		sobreTi: () => void sobreTi(),
		dejarNota: () => void notaEnLaBandeja(),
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
