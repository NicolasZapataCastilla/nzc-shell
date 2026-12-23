import { literalDePowerShell } from "../lib/literal-powershell.ts";
import { unaVez } from "../lib/una-vez.ts";
import type { ExtensionAPI, ExtensionCommandContext, ExtensionContext } from "@earendil-works/pi-coding-agent";
import { acciones } from "../lib/acciones.ts";
import { type Lanzado, lanzarSuelto } from "../lib/lanzar.ts";
import { writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { getAgentDir } from "@earendil-works/pi-coding-agent";
import {
	abrirEnCarpeta, ahora, anterior, apartarDeshechos, archivosEntre, automaticos, baseComun, diferenciaDeArchivo, carpetas, diferencias, foto, gitInstalado, guardados, guardar, GuardadoFrenado, faltaFirma,
	limpiarPendientes, lineasPendientes, pendientes, borrarRamasUnidas, comoSeQuitaLaConfianza, confiarEnRepo, descartarRama, deshacerInicio, CARPETA_DE_PROYECTOS, guardarInicio, iniciarGit, motivoNoApto, repoAjeno, ponerIdentidad, principalSiEsAparte, puntoAutomatico, raizRepo, textoDeCambios,
	ramaPrincipal, ramas, restaurar, unirConPrincipal, pedidosParaNombrar, type Punto, type Rama,
} from "../lib/puntos.ts";
import { confirmar, elegir, elegirConMouse, pedirTexto } from "../lib/selector.ts";
import { guardarNotas } from "../memoriam/pi/estado/guardar.ts";
import { anotarFuera, revisarNuevos, type Hallazgo, type Riesgo } from "../lib/proteger.ts";
import { dejarFuera, hayQueAvisar, noPreguntar, recordarNoPreguntar, sinSeguimiento } from "../lib/sin-seguimiento.ts";
import { conTipo, esRepoDeProducto, separarTipo, tipoSinIA } from "../lib/tipo-de-guardado.ts";
import { correr } from "../lib/subagentes.ts";
import type { Puesto } from "../lib/puestos.ts";

const ENLACE_GIT = "https://git-scm.com/downloads/win";

type Ctx = ExtensionCommandContext;

const ESTADO = { A: "nuevo", M: "cambiado", D: "borrado" } as Record<string, string>;
const MAX_LISTA = 40;
const cuantosArchivos = (n: number) => `${n} ${n === 1 ? "archivo" : "archivos"}`;
let pasosAtras = 0;
let raizActual: string | undefined;

function aviso(ctx: ExtensionContext, texto: string | undefined): void {
	ctx.ui.setStatus("puntos", texto);
}

const esRespaldo = (p: Punto) => p.pedido.startsWith("Antes de volver");

async function puntosDeEstaConversacion(raiz: string, ctx: ExtensionContext): Promise<Punto[]> {
	const id = ctx.sessionManager.getSessionId();
	const camino = ctx.sessionManager.getBranch() as EntradaCamino[];
	return (await automaticos(raiz)).filter((p) => p.conversacion === id && !esRespaldo(p) && sigueEnLaConversacion(p, camino));
}

type EntradaCamino = { id?: string; type?: string; message?: { role?: string; content?: unknown } };
const normalizar = (t: string) => t.replace(/\s+/g, " ").trim();
const textoDe = (e: EntradaCamino) => {
	const c = e.message?.content;
	return typeof c === "string" ? c : Array.isArray(c) ? (c as { type?: string; text?: string }[]).map((x) => (x.type === "text" ? (x.text ?? "") : "")).join("") : "";
};

export function sigueEnLaConversacion(p: { entrada?: string; pedido: string }, camino: EntradaCamino[]): boolean {
	if (!p.entrada) return true;
	const i = camino.findIndex((e) => e.id === p.entrada);
	if (i < 0) return false;
	const pedido = normalizar(p.pedido).slice(0, 150);
	return camino.slice(i + 1).some((e) => e.type === "message" && e.message?.role === "user" && normalizar(textoDe(e)).startsWith(pedido));
}

function resumen(cambios: { estado: string; ruta: string }[]): string {
	const lineas = cambios.slice(0, 12).map((c) => `  ${ESTADO[c.estado] ?? c.estado}: ${c.ruta}`);
	if (cambios.length > 12) lineas.push(`  y ${cambios.length - 12} más`);
	return lineas.join("\n");
}

function fecha(d: Date): string {
	const dos = (n: number) => String(n).padStart(2, "0");
	return `${dos(d.getDate())}/${dos(d.getMonth() + 1)} ${dos(d.getHours())}:${dos(d.getMinutes())}`;
}

const corto = (t: string, n = 60) => {
	const s = t.replace(/\s+/g, " ").trim();
	return s.length > n ? s.slice(0, n - 1) + "…" : s;
};

async function volverA(ctx: Ctx, raiz: string, destino: Punto, titulo: string): Promise<"conversacion" | "archivos" | false> {
	const ahora = await foto(raiz, { pedido: "vista previa" });
	const cambios = await diferencias(raiz, destino.commit, ahora);
	const conversacion = !!destino.entrada && destino.conversacion === ctx.sessionManager.getSessionId();
	if (!cambios.length && !conversacion) {
		ctx.ui.notify("Los archivos ya están como en ese punto: no hay nada que volver.", "info");
		return false;
	}
	const dias = Math.floor((Date.now() - destino.fecha.getTime()) / 86400000);
	const cuando = dias >= 1 ? `de hace ${dias} ${dias === 1 ? "día" : "días"}` : `de las ${fecha(destino.fecha).slice(6)}`;
	const detalle = cambios.length ? `${cuantosArchivos(cambios.length)} ${cambios.length === 1 ? "vuelve" : "vuelven"} a como ${cambios.length === 1 ? "estaba" : "estaban"} en el punto ${cuando}:\n${resumen(cambios)}` : "Los archivos ya están como en ese punto.";
	const aviso = "⚠ Lo que hizo la IA después de ese punto se pierde: no hay forma de regresar.";
	const CON_CONVERSACION = "Sí, volver archivos y conversación";
	const SOLO_ARCHIVOS = "Sí, volver";
	const CANCELAR = "Cancelar";
	const opciones = conversacion ? [CON_CONVERSACION, CANCELAR] : [SOLO_ARCHIVOS, CANCELAR];
	const eleccion = await elegir(ctx, `⚠ ${titulo}\n${detalle}\n\n${aviso}`, opciones, CANCELAR);
	if (!eleccion || eleccion === CANCELAR) return false;
	const camino = ctx.sessionManager.getBranch() as EntradaCamino[];
	const sesion = ctx.sessionManager.getSessionId();
	const deshechos = eleccion === CON_CONVERSACION ? (await automaticos(raiz)).filter((p) => p.conversacion === sesion && p.ref >= destino.ref && !esRespaldo(p) && sigueEnLaConversacion(p, camino)) : [];
	if (cambios.length) {
		await restaurar(raiz, destino.commit, { pedido: destino.pedido, conversacion: ctx.sessionManager.getSessionId() });
		guardarNotas(raiz, "Nota de estado: vuelta atrás con deshacer");
	}
	let volvioLaConversacion = false;
	if (eleccion === CON_CONVERSACION && destino.entrada) {
		const navegacion = await ctx.navigateTree(destino.entrada);
		volvioLaConversacion = !navegacion?.cancelled;
		ctx.ui.setEditorText("");
		if (volvioLaConversacion) await apartarDeshechos(raiz, deshechos);
	}
	const pedido = `«${corto(destino.pedido, 70)}»`;
	const archivos = cambios.length ? `${cuantosArchivos(cambios.length)} ${cambios.length === 1 ? "volvió a como estaba" : "volvieron a como estaban"}` : "los archivos ya estaban así";
	if (eleccion === CON_CONVERSACION && !volvioLaConversacion) {
		ctx.ui.notify(`${archivos.charAt(0).toUpperCase()}${archivos.slice(1)} antes de ${pedido}, pero la conversación no volvió: se canceló. Lo que dice el chat sigue ahí.`, "warning");
		return "archivos";
	}
	ctx.ui.notify(volvioLaConversacion ? `Listo: se deshizo ${pedido}. La conversación volvió a antes de ese pedido y ${archivos}.` : `Listo: ${archivos} antes de ${pedido}.`, "info");
	return volvioLaConversacion ? "conversacion" : "archivos";
}

async function deshacer(ctx: Ctx): Promise<void> {
	const raiz = await raizRepo(ctx.cwd);
	if (!raiz) return ctx.ui.notify("Esta carpeta todavía no tiene historial de Git, así que no hay puntos para volver. Actívalo en la pestaña GIT.", "warning");
	const lista = await puntosDeEstaConversacion(raiz, ctx);
	const destino = lista[pasosAtras];
	if (!destino) return ctx.ui.notify(pasosAtras === 0 ? "Todavía no hay pedidos para deshacer en esta conversación." : "No hay pedidos más antiguos para deshacer en esta conversación.", "info");
	if ((await volverA(ctx, raiz, destino, `Deshacer: "${corto(destino.pedido, 80)}"`)) === "archivos") pasosAtras++;
}

async function verPuntos(ctx: Ctx): Promise<void> {
	const raiz = await raizRepo(ctx.cwd);
	if (!raiz) return ctx.ui.notify("Esta carpeta todavía no tiene historial de Git, así que no hay puntos. Actívalo en la pestaña GIT.", "warning");
	const id = ctx.sessionManager.getSessionId();
	const todos = [
		...(await automaticos(raiz)).map((p) => ({ p, tipo: esRespaldo(p) ? "respaldo" : p.conversacion === id ? "pedido" : "pedido, otra conversación" })),
		...(await guardados(raiz)).map((p) => ({ p, tipo: "guardado" })),
	]
		.sort((a, b) => b.p.fecha.getTime() - a.p.fecha.getTime())
		.slice(0, MAX_LISTA);
	if (!todos.length) return ctx.ui.notify("Todavía no hay puntos en este proyecto.", "info");
	const MARCA: Record<string, string> = { pedido: "●", "pedido, otra conversación": "○", guardado: "◆", respaldo: "↺" };
	const filas = todos.map(({ p, tipo }) => `${fecha(p.fecha)}  ${MARCA[tipo]} ${corto(p.pedido.replace(/^Antes de volver: /, "antes de volver: "))}`);
	const ancho = Math.min(96, Math.max(...filas.map((f) => f.length)) + 8);
	const elegido = await elegirConMouse(ctx, "Puntos (● pedido · ○ pedido de otra conversación · ◆ guardado · ↺ antes de volver)", filas, undefined, { ancho, visibles: 14 });
	if (!elegido) return;
	const { p, tipo } = todos[filas.indexOf(elegido)]!;
	await accionesDePunto(ctx, raiz, p, tipo);
}

async function accionesDePunto(ctx: Ctx, raiz: string, p: Punto, tipo: string): Promise<void> {
	const nombre = tipo === "guardado" ? `el guardado "${corto(p.pedido, 70)}"` : tipo === "respaldo" ? "como estaba antes de volver" : `antes de "${corto(p.pedido, 70)}"`;
	const EN_GUARDADO = "Ver qué cambió en este guardado";
	const HASTA_AHORA = "Ver qué cambió desde este punto hasta ahora";
	const VOLVER = "Volver a este punto";
	const opciones = [...(tipo === "guardado" ? [EN_GUARDADO] : []), HASTA_AHORA, VOLVER, "Cancelar"];
	const eleccion = await elegir(ctx, `${fecha(p.fecha)} · ${corto(p.pedido, 80)}`, opciones);
	if (eleccion === EN_GUARDADO) return verDiferencias(ctx, raiz, await anterior(raiz, p.commit), p.commit, `CAMBIOS DEL GUARDADO "${corto(p.pedido, 40).toUpperCase()}"`);
	if (eleccion === HASTA_AHORA) return verDiferencias(ctx, raiz, p.commit, await ahora(raiz), `DESDE EL ${fecha(p.fecha)} HASTA AHORA`);
	if (eleccion === VOLVER && (await volverA(ctx, raiz, p, `Volver a ${nombre} (${fecha(p.fecha)})`))) pasosAtras = 0;
}

async function verDiferencias(ctx: Ctx, raiz: string, desde: string, hasta: string, titulo: string): Promise<void> {
	const archivos = await archivosEntre(raiz, desde, hasta);
	if (!archivos.length) return ctx.ui.notify("No hay diferencias de archivos entre esos dos momentos.", "info");
	const LETRA: Record<string, "M" | "A" | "D"> = { M: "M", A: "A", D: "D" };
	const filas = archivos.map((a) => `${(ESTADO[a.estado] ?? a.estado).padEnd(9)} ${a.ruta}  +${a.mas} −${a.menos}`);
	const ancho = Math.min(96, Math.max(...filas.map((f) => f.length)) + 8);
	const elegido = await elegirConMouse(ctx, `${titulo.charAt(0)}${titulo.slice(1).toLowerCase()} · ${cuantosArchivos(archivos.length)}`, filas, undefined, { ancho, visibles: 14 });
	if (!elegido) return;
	const a = archivos[filas.indexOf(elegido)]!;
	const visto = acciones().abrirDiferencia?.({
		relativa: a.ruta,
		letra: LETRA[a.estado] ?? "M",
		mas: a.mas,
		menos: a.menos,
		titulo,
		obtener: () => diferenciaDeArchivo(raiz, desde, hasta, a.ruta),
	});
	if (!visto) ctx.ui.notify(`${a.ruta}: ${ESTADO[a.estado] ?? a.estado} (+${a.mas} −${a.menos}). Para ver el detalle en rojo y verde, abre nzc-shell en una ventana ancha (el visor aparece desde 150 columnas).`, "info");
}

function sugerenciaSinIA(cambios: { ruta: string }[]): string {
	return cambios.length === 1 ? `Cambios en ${cambios[0]!.ruta.split("/").pop()}` : `Cambios en ${cambios.length} archivos`;
}

const NOMBRADOR: Puesto = {
	id: "nombrador",
	nombre: "nombre del guardado",
	descripcion: "Propone el nombre de un guardado de Git",
	nivel: "servicio",
	instrucciones:
		"Pon nombre a un guardado de Git. Responde SOLO el nombre: de 3 a 6 palabras en español, máximo 50 caracteres, que resuma todo lo que cambió. Empieza con mayúscula. Usa abreviaturas y siglas conocidas cuando acorten, como las que ya aparecen en lo que cambió. Sin comillas, sin punto final, sin extensiones de archivo y sin prefijos como \"Nombre:\" o \"Checkpoint:\". Ejemplos: Índice y primer capítulo · Lista de tareas con fechas · Corrección del cálculo de totales · Segunda versión del resumen.",
	escritor: false,
	archivo: "",
	sinHerramientas: true,
};
const ESPERA_NOMBRE_MS = 25_000;

async function sugerenciaConIA(ctx: Ctx, raiz: string): Promise<string | undefined> {
	const ultimoGuardado = (await guardados(raiz, 1))[0]?.fecha.getTime() ?? 0;
	const pedidos = pedidosParaNombrar(await automaticos(raiz), ultimoGuardado).map((p) => `- ${corto(p, 300)}`);
	const cambios = await textoDeCambios(raiz);
	const producto = esRepoDeProducto(raiz);
	const conTipoPedido = producto
		? "\n\nThis repository uses Conventional Commits: answer as `type: name`, where type is feat (something new for the user), fix (a bug fixed), docs (documentation only), refactor (code reordered without changing behavior), test (tests only), chore (maintenance) or perf (faster or lighter)."
		: "";
	const encargo = `Nombra este guardado. No ejecutes nada: los pedidos ya se cumplieron.\n\nEl nombre describe SOLO lo que cambió (abajo). Los pedidos sirven únicamente para entender el porqué; si algo de un pedido no aparece en lo que cambió, no lo nombres.\n\n${pedidos.length ? `Pedidos (solo contexto):\n${pedidos.join("\n")}\n\n` : ""}Lo que cambió:\n${cambios}\n\nResponde solo el nombre.${conTipoPedido}`;
	const senal = AbortSignal.timeout(ESPERA_NOMBRE_MS);
	const r = await correr(NOMBRADOR, encargo, ctx as ExtensionContext, "off", senal, false);
	let linea = r.ok ? r.texto.split("\n")[0]!.trim() : "";
	const tipado = producto ? separarTipo(linea) : undefined;
	if (producto && !tipado) return undefined;
	if (tipado) linea = tipado.descripcion;
	let nombre = linea.replace(/^[^:]{0,40}:\s*/, "").replace(/^["'«“\s]+|["'»”.\s]+$/g, "").trim();
	nombre = nombre.charAt(0).toUpperCase() + nombre.slice(1);
	if (!nombre || nombre.split(/\s+/).length > 7 || nombre.length > 50) return undefined;
	return tipado ? conTipo(tipado.tipo, nombre) : nombre;
}

export function motivoEnMarkdown(motivo: string): string {
	const salida: string[] = [];
	for (const linea of motivo.split("\n")) {
		const t = linea.trim();
		if (!t) continue;
		const titulo = /^── (.+) ──$/.exec(t);
		if (titulo) salida.push(`\n**${titulo[1]}**\n`);
		else if (t.startsWith("✖")) salida.push(`**${t}**\n`);
		else if (t.startsWith("* ")) salida.push(`- \`${t.slice(2)}\``);
		else if (/^Qué hacer|^Si una regla|^Historia:|^Si la línea/.test(t)) salida.push(`\n${t}`);
		else salida.push(`- \`${t}\``);
	}
	return salida.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

async function guardarPunto(ctx: Ctx, nombreDado?: string): Promise<void> {
	const raiz = await raizRepo(ctx.cwd);
	if (!raiz) return ctx.ui.notify("Esta carpeta todavía no tiene historial de Git. Actívalo con el botón ▶ Activar Git de la pestaña GIT.", "warning");
	let cambios = await pendientes(raiz);
	if (!cambios.length) return ctx.ui.notify("No hay cambios desde el último guardado.", "info");
	const hallazgos = await revisarNuevos(raiz);
	if (hallazgos.length) {
		const fuera = await elegirQueQuedaFuera(ctx, hallazgos, "Seguir");
		if (!fuera) return;
		anotarFuera(raiz, fuera);
		cambios = await pendientes(raiz);
		if (!cambios.length) return ctx.ui.notify("No queda nada por guardar: lo nuevo quedó fuera de Git.", "info");
	}
	await asegurarIdentidad(ctx);
	let nombre = nombreDado?.trim();
	if (!nombre) {
		aviso(ctx as ExtensionContext, "Pensando un nombre para el guardado…");
		const sinIA = esRepoDeProducto(raiz) ? conTipo(tipoSinIA(cambios.map((c) => c.ruta)), sugerenciaSinIA(cambios)) : sugerenciaSinIA(cambios);
		const propuesto = (await sugerenciaConIA(ctx, raiz).catch(() => undefined)) ?? sinIA;
		aviso(ctx as ExtensionContext, undefined);
		const escrito = await pedirTexto(ctx, `Guardar cambios (${cuantosArchivos(cambios.length)}):\n${resumen(cambios)}\n\nNombre de este guardado`, `Sugerido: «${propuesto}» (Enter lo usa, Esc cancela)`);
		if (escrito === undefined) return;
		nombre = escrito.trim() || propuesto;
	}
	let commit: string | undefined;
	try {
		commit = await guardar(raiz, nombre, (avisoDelControl) => ctx.ui.notify(avisoDelControl, "warning"));
	} catch (e) {
		if (!(e instanceof GuardadoFrenado)) throw e;
		const primera = e.motivo.split("\n").find((l) => l.trim()) ?? "";
		const principal = primera.replace(/^✖\s*/, "").replace(/\s*No se (guarda|hace)\.\s*$/, "").replace(/\.$/, "") || "el control de Git lo frenó";
		const enVisor = acciones().abrirTexto?.({ id: "guardado-frenado", titulo: "NO SE GUARDÓ", subtitulo: `"${nombre}"`, markdown: motivoEnMarkdown(e.motivo) }) ?? false;
		return ctx.ui.notify(enVisor ? `No se guardó: ${principal.charAt(0).toLowerCase()}${principal.slice(1)}. El detalle está en el visor.` : `No se guardó.\n${e.motivo.slice(0, 900)}`, "error");
	}
	if (!commit) return ctx.ui.notify("No hay cambios desde el último guardado.", "info");
	ctx.ui.notify(`Cambios guardados: "${nombre}" (${cuantosArchivos(cambios.length)}). Aparece en HISTORIAL de la pestaña GIT.`, "info");
}

async function verCambios(ctx: Ctx): Promise<void> {
	const raiz = await raizRepo(ctx.cwd);
	if (!raiz) return ctx.ui.notify("Esta carpeta todavía no tiene historial de Git. Actívalo con el botón ▶ Activar Git de la pestaña GIT.", "warning");
	const cambios = await pendientes(raiz);
	if (!cambios.length) return ctx.ui.notify("No hay cambios desde el último guardado.", "info");
	const lineas = await lineasPendientes(raiz);
	const GUARDAR = "◆ Guardar estos cambios…";
	const filas = cambios.map((c) => {
		const n = lineas.get(c.ruta);
		const conteo = n ? `  +${n.mas} −${n.menos}` : "";
		return `${(ESTADO[c.estado] ?? c.estado).padEnd(9)} ${c.ruta}${conteo}`;
	});
	const opciones = [GUARDAR, ...filas];
	const ancho = Math.min(96, Math.max(...opciones.map((f) => f.length)) + 8);
	const elegido = await elegirConMouse(ctx, `Cambios desde el último guardado (${cambios.length})`, opciones, undefined, { ancho, visibles: 14 });
	if (!elegido) return;
	if (elegido === GUARDAR) return guardarPunto(ctx);
	const c = cambios[filas.indexOf(elegido)]!;
	if (!acciones().abrirCambio?.(c.ruta)) ctx.ui.notify(`${c.ruta}: ${ESTADO[c.estado] ?? c.estado}. Para ver el detalle línea por línea, abre nzc-shell en una ventana ancha (el visor aparece desde 150 columnas).`, "info");
}

function pestanaEn(ruta: string): Promise<Lanzado> {
	return lanzarSuelto("wt.exe", ["-w", "0", "nt", "-p", "Organización agéntica", "-d", ruta]);
}

async function accionesDeRama(ctx: Ctx, raiz: string, r: Rama, principal: string, carpeta: string | undefined): Promise<void> {
	if (r.nombre === principal) return ctx.ui.notify(`"${principal}" es la rama principal: ahí llega todo lo que se une.`, "info");
	const VER = "Ver qué trae";
	const ABRIR = carpeta ? "Abrir su pestaña" : "Abrir en carpeta aparte (pestaña nueva)";
	const UNIR = `Unir a ${principal}`;
	const DESCARTAR = "Descartar";
	const opciones = [VER, ...(r.actual && !carpeta ? [] : [ABRIR]), UNIR, DESCARTAR, "Cancelar"];
	const donde = carpeta ? `\nCarpeta: ${carpeta}` : r.actual ? "\nEstás en esta rama." : "";
	const eleccion = await elegir(ctx, `Rama "${carpeta ? basename(carpeta) : r.nombre}" · último guardado: ${corto(r.ultimo, 60)}${donde}`, opciones);
	if (!eleccion || eleccion === "Cancelar") return;
	if (eleccion === DESCARTAR) {
		const proposito = acciones().propositoAbiertoDeRama?.(r.nombre);
		const SI = proposito ? "Sí, descartar y cerrar su propósito" : "Sí, descartar";
		const DEJAR = "Descartar y dejar su propósito abierto";
		const respuesta = await elegir(
			ctx as ExtensionContext,
			`¿Descartar "${carpeta ? basename(carpeta) : r.nombre}"?\nSe borran su carpeta aparte y todos sus guardados. ${principal} no cambia.`,
			[SI, ...(proposito ? [DEJAR] : []), "Cancelar"],
			"Cancelar",
		);
		if (respuesta !== SI && respuesta !== DEJAR) return;
		await descartarRama(raiz, r.nombre);
		const cerrado = respuesta === SI && !!acciones().cerrarPropositoDescartado?.(r.nombre);
		const delProposito = !proposito ? "" : cerrado ? ` El propósito "${proposito}" quedó cerrado.` : ` El propósito "${proposito}" sigue abierto.`;
		return ctx.ui.notify(`Descartada: "${carpeta ? basename(carpeta) : r.nombre}". ${principal} quedó igual.${delProposito}`, "info");
	}
	if (eleccion === VER) {
		const base = await baseComun(raiz, principal, r.nombre);
		return verDiferencias(ctx, raiz, base, r.nombre, `LO QUE TRAE "${r.nombre.toUpperCase()}" FRENTE A ${principal.toUpperCase()}`);
	}
	if (eleccion === ABRIR) {
		const ruta = await abrirEnCarpeta(raiz, r.nombre);
		const abierta = await pestanaEn(ruta);
		if (!abierta.ok) return ctx.ui.notify(`No pude abrir la pestaña (${abierta.motivo}): hace falta Windows Terminal. La rama quedó lista en ${ruta}.`, "warning");
		return ctx.ui.notify(`Se abrió una pestaña en ${ruta}: lo que hagas ahí no toca ${principal} hasta que la unas.`, "info");
	}
	if (eleccion === UNIR) {
		if (await acciones().unirRamaDeProposito?.(r.nombre)) return;
		await unirRama(ctx, raiz, r.nombre, principal, carpeta);
	}
}

async function unirRama(ctx: Pick<Ctx, "ui">, raiz: string, rama: string, principal: string, carpeta: string | undefined): Promise<boolean> {
	const seguro = await confirmar(ctx as ExtensionContext, `¿Unir "${rama}" con ${principal}?`, `Lo guardado en "${rama}" pasa a ${principal}. Después la rama${carpeta ? " y su carpeta se borran" : " se borra"} (lo unido queda en ${principal}).`, { si: "Sí, unir", no: "Cancelar" });
	if (!seguro) return false;
	const u = await unirConPrincipal(raiz, rama);
	if (u.ok && u.pendiente) {
		ctx.ui.notify(`Listo: "${rama}" quedó unida a ${u.principal}. Su carpeta está en uso (su pestaña sigue abierta): se borra sola, junto con la rama, cuando cierres esa pestaña.`, "info");
		return true;
	}
	if (u.ok) {
		ctx.ui.notify(`Listo: "${rama}" quedó unida a ${u.principal}${carpeta ? " y su carpeta desapareció" : ""}.`, "info");
		return true;
	}
	const cuales = u.archivos?.length ? ` (${u.archivos.join(", ")})` : "";
	const motivos: Record<string, string> = {
		"sin-guardar-rama": `La rama "${rama}" tiene cambios sin guardar en su carpeta${cuales}. Guárdalos allí con 💾 Guardar cambios (pestaña GIT) y vuelve a unir.`,
		"sin-guardar-principal": `Hay cambios sin guardar en ${principal}${cuales}. Guárdalos con 💾 Guardar cambios (pestaña GIT) (o deshazlos) y vuelve a unir.`,
		"es-principal": `"${rama}" es la rama principal.`,
		conflicto: `No se unió: "${rama}" y ${principal} cambiaron lo mismo en ${u.archivos?.join(", ") || "algunos archivos"}. No quedó nada a medias. Pídele al agente que lo resuelva en la rama "${rama}" y vuelve a unir.`,
		git: `No se unió: Git no pudo unir "${rama}" (${u.detalle || "sin detalle"}). No quedó nada a medias; vuelve a intentar en un momento.`,
	};
	ctx.ui.notify(motivos[u.motivo] ?? "No se pudo unir.", "warning");
	return false;
}

async function verRamas(ctx: Ctx): Promise<void> {
	const raiz = await raizRepo(ctx.cwd);
	if (!raiz) return ctx.ui.notify("Esta carpeta todavía no tiene historial de Git. Actívalo con el botón ▶ Activar Git de la pestaña GIT.", "warning");
	const lista = await ramas(raiz);
	const principal = await ramaPrincipal(raiz);
	const abiertas = new Map((await carpetas(raiz)).filter((c) => !c.principal && c.rama).map((c) => [c.rama!, c.ruta] as const));
	const filas = lista.map((r) => `${r.actual ? "●" : abiertas.has(r.nombre) ? "⧉" : " "} ${abiertas.has(r.nombre) ? basename(abiertas.get(r.nombre)!) : r.nombre}${r.nombre === principal ? " (principal)" : ""}  ·  ${corto(r.ultimo, 44)}`);
	const ancho = Math.min(90, Math.max(...filas.map((f) => f.length)) + 8);
	const elegido = await elegirConMouse(ctx, "Ramas (● aquí · ⧉ en carpeta aparte)", filas, undefined, { ancho, visibles: 12 });
	if (!elegido) return;
	try {
		const r = lista[filas.indexOf(elegido)]!;
		await accionesDeRama(ctx, raiz, r, principal, abiertas.get(r.nombre));
	} catch (e) {
		const texto = (e as Error).message;
		const choque = /would be overwritten|local changes|conflict|sobrescrit|cambios locales|conflicto/i.test(texto);
		ctx.ui.notify(choque
			? "No se pudo cambiar de rama porque tienes cambios sin guardar que chocarían con esa rama. Guárdalos primero con 💾 Guardar cambios (pestaña GIT) (o vuelve atrás con ↶ Deshacer el último pedido (pestaña GIT)) y prueba otra vez."
			: `No se pudo: ${texto.split("\n").find((l) => l.trim()) ?? texto}`, "warning");
	}
}

async function asegurarIdentidad(ctx: ExtensionContext): Promise<void> {
	if (!(await faltaFirma())) return;
	const nombre = (await pedirTexto(ctx, "¿Con qué nombre quieres firmar tus puntos guardados? (Enter vacío para omitir)", "Tu nombre y apellido"))?.trim();
	if (!nombre) return;
	const correo = (await pedirTexto(ctx, "¿Y tu correo? Se ve en lo que subas a GitHub (Enter vacío para omitir)", "Por ejemplo: tu@correo.com"))?.trim();
	try {
		await ponerIdentidad(nombre, correo || `${nombre.toLowerCase().replace(/[^a-z0-9]+/g, ".")}@local`);
	} catch (e) {
		return ctx.ui.notify(`No se pudo guardar tu firma (${((e as Error).message.split("\n").find((l) => l.trim()) ?? "").trim()}). Puedes ponerla después: git config --global user.name y user.email.`, "warning");
	}
	ctx.ui.notify(`Tus puntos guardados se firmarán como ${nombre}. Es tu firma de Git en este equipo.`, "info");
	acciones().redibujarPanel?.();
}

async function avisarAlAbrir(ctx: ExtensionContext): Promise<void> {
	if (!(await gitInstalado())) {
		aviso(ctx, "⚠ Sin puntos ni deshacer: Git no está instalado");
		ctx.ui.notify(`Git no está instalado, así que no hay puntos ni deshacer. Instala Git para Windows 2.31 o más nuevo, con su Git Bash: ${ENLACE_GIT}`, "warning");
		return;
	}
	await new Promise((r) => setTimeout(r, 600));
	await acciones().configuracionEnCurso;
	await acciones().guiaEnCurso;
	await acciones().conocerteEnCurso;
	if (await raizRepo(ctx.cwd)) return;
	if (await repoAjeno(ctx.cwd)) {
		aviso(ctx, "Sin historial: la carpeta es de otro usuario de Windows; confía en ella en la pestaña GIT");
		ctx.ui.notify("Esta carpeta tiene Git, pero la creó otro usuario de Windows: Git no la abre hasta que confíes en ella (pestaña GIT, ▶ Confiar en esta carpeta).", "info");
		return;
	}
	const motivo = motivoNoApto(ctx.cwd);
	if (motivo === CARPETA_DE_PROYECTOS) {
		aviso(ctx, undefined);
		ctx.ui.notify("Estás en tu carpeta de proyectos: elige uno o crea uno nuevo con un clic en 👤 Sin proyecto.", "info");
		return;
	}
	if (motivo) {
		aviso(ctx, `Sin historial: ${motivo}`);
		ctx.ui.notify(`Aquí no se guarda historial: ${motivo}. Elige o crea un proyecto con un clic en 👤 Sin proyecto.`, "info");
		return;
	}
	aviso(ctx, "Sin historial: actívalo en la pestaña GIT");
	ctx.ui.notify("Sin historial: actívalo en la pestaña GIT.", "info");
}

async function confiarGit(ctx: Ctx): Promise<void> {
	const ajeno = await repoAjeno(ctx.cwd);
	if (!ajeno) return ctx.ui.notify((await raizRepo(ctx.cwd)) ? "Git ya abre esta carpeta." : "Esta carpeta no tiene Git.", "info");
	const si = await confirmar(
		ctx,
		"Confiar en esta carpeta",
		`${ajeno} tiene Git, pero la creó otro usuario de Windows. Git no la abre para protegerte: la configuración de un repositorio ajeno podría correr programas al usar Git.\n\nConfía si sabes de dónde viene (es tuya, de otra cuenta de este equipo o la trajiste de otra computadora). Así sigues con su historia y sus puntos.\n\n${comoSeQuitaLaConfianza(ajeno)}`,
		{ si: "Sí, confiar en ella", no: "Cancelar" },
	);
	if (!si) return;
	await confiarEnRepo(ajeno);
	raizActual = await raizRepo(ctx.cwd);
	if (!raizActual) return ctx.ui.notify("Git sigue sin abrir esta carpeta. Revisa con: git status", "warning");
	aviso(ctx as ExtensionContext, undefined);
	acciones().releerGit?.();
	ctx.ui.notify("Listo: Git ya abre esta carpeta y sigues con su historia.", "info");
}

const miles = (n: number) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ".");

async function avisarSinSeguimiento(ctx: ExtensionContext, raiz: string): Promise<void> {
	await new Promise((r) => setTimeout(r, 600));
	await acciones().configuracionEnCurso;
	await acciones().guiaEnCurso;
	await acciones().conocerteEnCurso;
	if (await noPreguntar(raiz)) return;
	const r = await sinSeguimiento(raiz);
	if (!hayQueAvisar(r)) return;
	const lista = r.carpetas.slice(0, 5).map((c) => `  ${c.relativa} · ${miles(c.archivos)} archivos`);
	if (r.carpetas.length > 5) lista.push(`  y ${r.carpetas.length - 5} carpetas más`);
	const una = r.carpetas.length === 1;
	const SI = una ? "Sí, dejarla fuera de Git" : "Sí, dejarlas fuera de Git";
	const NO = `No, que Git ${una ? "la" : "las"} siga (no vuelvo a preguntar)`;
	const texto = [
		"Miles de archivos que Git no sigue",
		`Hay ${miles(r.total)} archivos nuevos que Git no sigue, la mayoría en:`,
		...lista,
		"",
		"Con tantos, cada pedido espera más antes de empezar (el punto",
		"automático los revisa todos) y el panel tarda en cada cambio.",
		"Si son dependencias, descargas o archivos generados, conviene",
		"dejarlos fuera de Git: se anotan en .gitignore, los archivos no",
		"se tocan y deshacer ya no los cubre.",
	].join("\n");
	const eleccion = await elegir(ctx, texto, [SI, NO], SI);
	if (eleccion === SI) {
		const nombres = r.carpetas.map((c) => c.relativa);
		dejarFuera(raiz, nombres);
		const cuales = una ? `${nombres[0]} quedó fuera de Git` : `${nombres.length} carpetas quedaron fuera de Git`;
		ctx.ui.notify(`Listo: ${cuales} (anotado en .gitignore). Los archivos siguen en su lugar.`, "info");
	} else if (eleccion === NO) {
		await recordarNoPreguntar(raiz);
		ctx.ui.notify("Entendido: no vuelvo a preguntar en este proyecto. Para dejarlos fuera más adelante, anótalos en .gitignore.", "info");
	}
}

async function activarGit(ctx: Ctx): Promise<void> {
	if (await raizRepo(ctx.cwd)) return ctx.ui.notify("Esta carpeta ya tiene Git.", "info");
	if (!(await gitInstalado())) return ctx.ui.notify(`Git no está instalado. Instala Git para Windows 2.31 o más nuevo, con su Git Bash: ${ENLACE_GIT}`, "warning");
	const motivo = motivoNoApto(ctx.cwd);
	if (motivo) return ctx.ui.notify(`No conviene activar Git aquí porque ${motivo}. Abre nzc-shell dentro de la carpeta de un proyecto.`, "warning");
	const si = await confirmar(
		ctx,
		"Activar Git en esta carpeta",
		`Se guardará el historial de ${basename(ctx.cwd)} en la rama main, con un primer punto "Inicio del proyecto". Desde ahí podrás guardar puntos y deshacer lo que haga el agente.\n\nGit no se desactiva desde aquí: quitarlo borra todo el historial.`,
		{ si: "Sí, activar Git", no: "Cancelar" },
	);
	if (!si) return;
	await asegurarIdentidad(ctx as ExtensionContext);
	const p = await iniciarGit(ctx.cwd);
	if (p.estado === "no-apto") return ctx.ui.notify(`No activé Git porque ${p.motivo}.`, "warning");
	if (p.estado === "ya") return ctx.ui.notify("Esta carpeta ya tiene Git.", "info");
	const hallazgos = await revisarNuevos(p.raiz);
	let fuera: string[] = [];
	if (hallazgos.length) {
		const elegidos = await elegirQueQuedaFuera(ctx, hallazgos, "Activar Git");
		if (!elegidos) {
			deshacerInicio(p.raiz, !!p.gitignoreNuevo);
			return ctx.ui.notify("No activé Git: la carpeta quedó como estaba.", "info");
		}
		fuera = elegidos;
		anotarFuera(p.raiz, fuera);
	}
	await guardarInicio(p.raiz);
	raizActual = p.raiz;
	aviso(ctx as ExtensionContext, undefined);
	const nota = fuera.length ? ` ${cuantosArchivos(fuera.length)} ${fuera.length === 1 ? "quedó" : "quedaron"} fuera de Git (anotados en .gitignore).` : "";
	ctx.ui.notify(`Git activado en la rama main, con el primer punto "Inicio del proyecto".${nota}`, "info");
}

const ICONO: Record<Riesgo, string> = { clave: "🔑", pesado: "📦", datos: "📊" };

async function elegirQueQuedaFuera(ctx: Ctx, hallazgos: Hallazgo[], accion: string): Promise<string[] | undefined> {
	const fuera = new Set(hallazgos.map((h) => h.relativa));
	const elegibles = hallazgos.filter((h) => h.riesgo !== "clave");
	const hayClaves = elegibles.length < hallazgos.length;
	const fila = (h: Hallazgo) =>
		`${h.riesgo === "clave" ? "🔒 fuera" : fuera.has(h.relativa) ? "☑ fuera" : "☐ entra"}  ${ICONO[h.riesgo]} ${h.relativa} · ${h.motivo}`;
	let cursor: string | undefined;
	for (;;) {
		const continuar = `✓ ${accion} (${fuera.size} fuera)`;
		const todosFuera = elegibles.every((h) => fuera.has(h.relativa));
		const alternar = elegibles.length ? (todosFuera ? "☐ Que entren todos" : "☑ Todos fuera") : undefined;
		const cancelar = "← Cancelar";
		const filas = hallazgos.map(fila);
		const opciones = [continuar, ...(alternar ? [alternar] : []), cancelar, ...filas];
		const detalle = [
			"Lo de Git puede llegar a GitHub, y ahí nada se borra.",
			"🔑 claves · 📦 +50 MB · 📊 datos · ☑ fuera = sin deshacer",
			...(hayClaves ? ["🔒 Con claves: pásalas a .env (con IA) y el archivo entra."] : []),
		];
		const ancho = Math.min(100, Math.max(64, ...opciones.map((o) => o.length + 8), ...detalle.map((d) => d.length + 8)));
		const elegido = await elegirConMouse(ctx as ExtensionContext, "Revisión antes de guardar en Git", opciones, cursor, { ancho, detalle, visibles: Math.min(16, opciones.length) });
		if (!elegido || elegido === cancelar) return undefined;
		if (elegido === continuar) return [...fuera];
		if (elegido === alternar) {
			for (const h of elegibles) {
				if (todosFuera) fuera.delete(h.relativa);
				else fuera.add(h.relativa);
			}
			cursor = undefined;
			continue;
		}
		const h = hallazgos[filas.indexOf(elegido)];
		if (!h) continue;
		if (h.riesgo === "clave") {
			ctx.ui.notify(`${h.relativa} tiene claves: no entra a Git. Pásalas a .env y entrará.`, "info");
			cursor = elegido;
			continue;
		}
		if (fuera.has(h.relativa)) fuera.delete(h.relativa);
		else fuera.add(h.relativa);
		cursor = fila(h);
	}
}

export function vigilarCierreDeRama(principal: string, pidPi = process.pid): void {
	const lib = pathToFileURL(fileURLToPath(new URL("../lib/puntos.ts", import.meta.url))).href;
	const script = join(getAgentDir(), "limpiar-ramas.mjs");
	writeFileSync(script, `// Lo escribe extensions/puntos.ts: termina la limpieza de ramas unidas.\nconst m = await import(${JSON.stringify(lib)});\nawait m.limpiarPendientes(process.argv[2]).catch(() => {});\n`, "utf8");
	const q = literalDePowerShell;
	const guion = `Wait-Process -Id ${pidPi} -ErrorAction SilentlyContinue; Start-Sleep -Seconds 3; & ${q(process.execPath)} ${q(script)} ${q(principal)}`;
	const vigilante = Buffer.from(guion, "utf16le").toString("base64");
	const neutra = getAgentDir();
	const lanzador = `Start-Process powershell -WindowStyle Hidden -WorkingDirectory ${q(neutra)} -ArgumentList '-NoProfile','-WindowStyle','Hidden','-EncodedCommand','${vigilante}'`;
	void lanzarSuelto("powershell", ["-NoProfile", "-EncodedCommand", Buffer.from(lanzador, "utf16le").toString("base64")], { detached: false, cwd: neutra });
}

async function limpiezaAlAbrir(ctx: ExtensionContext, raiz: string): Promise<void> {
	const principal = await principalSiEsAparte(raiz);
	if (principal) {
		vigilarCierreDeRama(principal);
		return;
	}
	const r = await limpiarPendientes(raiz);
	if (r.hechas.length) ctx.ui.notify(`Terminé de limpiar ramas ya unidas: ${r.hechas.join(", ")} (carpeta y rama borradas).`, "info");
	const unidas = await borrarRamasUnidas(raiz).catch(() => [] as string[]);
	if (unidas.length) ctx.ui.notify(`Borré ${unidas.length === 1 ? "una rama ya unida" : `${unidas.length} ramas ya unidas`}: ${unidas.join(", ")}. Lo que traían sigue en la principal.`, "info");
}

async function menuDePunto(ctx: Ctx, ref: string): Promise<void> {
	const raiz = await raizRepo(ctx.cwd);
	if (!raiz) return;
	const p = (await automaticos(raiz)).find((x) => x.ref === ref.trim());
	if (!p) return ctx.ui.notify("Ese punto ya no existe (se guardan los últimos 100).", "info");
	const tipo = esRespaldo(p) ? "respaldo" : p.conversacion === ctx.sessionManager.getSessionId() ? "pedido" : "pedido, otra conversación";
	await accionesDePunto(ctx, raiz, p, tipo);
}

async function menuDeRama(ctx: Ctx, nombre: string): Promise<void> {
	const raiz = await raizRepo(ctx.cwd);
	if (!raiz) return;
	const r = (await ramas(raiz)).find((x) => x.nombre === nombre.trim());
	if (!r) return ctx.ui.notify(`La rama "${nombre}" ya no existe.`, "info");
	const principal = await ramaPrincipal(raiz);
	const carpeta = (await carpetas(raiz)).find((c) => c.rama === r.nombre && !c.principal)?.ruta;
	try {
		await accionesDeRama(ctx, raiz, r, principal, carpeta);
	} catch (e) {
		ctx.ui.notify(`No se pudo: ${(e as Error).message.split("\n")[0]}`, "warning");
	}
}

export default function puntos(pi: ExtensionAPI): void {
	pi.on("session_start", async (_e, ctx) => {
		acciones().unirRama = async (rama) => {
			if (await acciones().unirRamaDeProposito?.(rama)) return false;
			const raiz = await raizRepo(ctx.cwd);
			if (!raiz) return false;
			try {
				const carpeta = (await carpetas(raiz)).find((c) => c.rama === rama && !c.principal)?.ruta;
				return await unirRama(ctx, raiz, rama, await ramaPrincipal(raiz), carpeta);
			} catch (e) {
				ctx.ui.notify(`No se pudo unir: ${(e as Error).message.split("\n")[0]}`, "warning");
				return false;
			}
		};
		pasosAtras = 0;
		raizActual = await raizRepo(ctx.cwd);
		if (ctx.mode === "tui" && raizActual) void limpiezaAlAbrir(ctx, raizActual).catch(() => {});
		if (ctx.mode === "tui" && raizActual) void avisarSinSeguimiento(ctx, raizActual).catch(() => {});
		if (ctx.mode === "tui" && !raizActual) void avisarAlAbrir(ctx).catch(() => {});
	});
	pi.on("before_agent_start", async (evento, ctx) => {
		if (process.env.GENTLE_PI_AGENTS_CHILD === "1") return;
		if (evento.messageType !== "user" || !raizActual) return;
		pasosAtras = 0;
		try {
			await puntoAutomatico(raizActual, { pedido: evento.prompt, conversacion: ctx.sessionManager.getSessionId(), entrada: ctx.sessionManager.getLeafId() });
			aviso(ctx, undefined);
		} catch (e) {
			aviso(ctx, `⚠ No se pudo guardar el punto automático: ${(e as Error).message.split("\n")[0]}`);
		}
	});
	pi.registerCommand("guardar", { description: "Guardar un punto con nombre en el historial del proyecto (/guardar <nombre>)", handler: unaVez(async (args, ctx) => guardarPunto(ctx, args)) });
	pi.registerCommand("punto-acciones", { description: "Menú de un punto (clic en PUNTOS de la pestaña GIT)", handler: unaVez(async (args, ctx) => menuDePunto(ctx, args)) });
	pi.registerCommand("rama-acciones", { description: "Menú de una rama (clic en RAMAS de la pestaña UNIR)", handler: unaVez(async (args, ctx) => menuDeRama(ctx, args)) });
	pi.registerCommand("activar-git", { description: "Activar Git en esta carpeta (botón de la pestaña GIT)", handler: unaVez(async (_a, ctx) => activarGit(ctx)) });
	pi.registerCommand("confiar-git", { description: "Confiar en una carpeta con Git de otro usuario de Windows (botón de la pestaña GIT)", handler: unaVez(async (_a, ctx) => confiarGit(ctx)) });
	pi.registerCommand("deshacer", { description: "Volver a antes del último pedido (archivos y, si quieres, conversación)", handler: async (_a, ctx) => deshacer(ctx) });
	acciones().guardar = (ctx) => guardarPunto(ctx);
	acciones().pedirFirma = asegurarIdentidad;
	acciones().cambios = verCambios;
	acciones().rama = verRamas;
	acciones().deshacer = deshacer;
	acciones().puntos = verPuntos;
}
