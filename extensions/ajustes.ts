import { unaVez } from "../lib/una-vez.ts";
import { readFileSync } from "node:fs";
import { escribirSeguro } from "../lib/escribir.ts";
import { homedir } from "node:os";
import { join } from "node:path";
import type { ExtensionAPI, ExtensionCommandContext } from "@earendil-works/pi-coding-agent";
import { acciones } from "../lib/acciones.ts";
import { textoDeVersion, versionDeNzc } from "../lib/version.ts";
import { compararVersiones, repositorioDeNzc, ultimaVersionPublicada } from "../config/instalacion/actualizar.mjs";
import { renglonesDe, resumenDe, revisarInstalacion } from "../config/instalacion/revisar.mjs";
import { conectarClaude, desconectarClaude, hayClaudePropio, OPCION_CLAUDE } from "../lib/cuentas/conectar-claude.ts";
import { conectarCuenta, desconectarCuenta } from "../lib/cuentas/conectar-cuenta.ts";
import { capitulosDelManual, paraElVisor } from "../lib/manual.ts";
import { elegirConMouse, pedirTexto } from "../lib/selector.ts";
import { CARD_STYLE, cardStyle, setCardStyle } from "../lib/tarjetas/marco.ts";
import { archivoDe, describirSonido, guardarAvisos, leerAvisos, NOMBRE_SONIDO, notificarSiNoMiras, reproducir, SONIDOS, TIPOS, wavValido } from "../lib/avisos.ts";

const LOCAL = process.env.LOCALAPPDATA ?? join(homedir(), "AppData", "Local");
const AJUSTES_TERMINAL = join(LOCAL, "Packages", "Microsoft.WindowsTerminal_8wekyb3d8bbwe", "LocalState", "settings.json");
const FRAGMENTO_TERMINAL = join(LOCAL, "Microsoft", "Windows Terminal", "Fragments", "OrganizacionAgentica", "organizacion-agentica.json");
const PERFIL = "{b1397b5e-5baf-5d01-8f83-69ba80a084c3}";
const LETRA_NORMAL = 12;
const LETRA_MIN = 8;
const LETRA_MAX = 24;
const VOLVER = "‹ Volver";
type ConVolver = "volver";

type Ctx = ExtensionCommandContext;
const avisar = (ctx: Ctx, texto: string, tipo: "info" | "warning" | "error" = "info") => ctx.ui.notify(texto, tipo);

function leerJson(ruta: string): Record<string, unknown> | undefined {
	try {
		const d = JSON.parse(readFileSync(ruta, "utf8"));
		return d && typeof d === "object" && !Array.isArray(d) ? d : undefined;
	} catch {
		return undefined;
	}
}

async function elegir(ctx: Ctx, titulo: string, filas: [string, string][], actual?: number): Promise<number | undefined> {
	const columna = Math.max(...filas.map(([a]) => a.length));
	const opciones = filas.map(([a, b]) => (b ? `${a.padEnd(columna)}  ${b}` : a));
	const ancho = Math.max(titulo.length + 6, ...opciones.map((o) => o.length + 8));
	const elegido = await elegirConMouse(ctx, titulo, opciones, actual === undefined ? undefined : opciones[actual], { ancho, visibles: opciones.length });
	return elegido === undefined ? undefined : opciones.indexOf(elegido);
}

async function elegirValor(ctx: Ctx, titulo: string, valores: string[], actual: string): Promise<string | ConVolver | undefined> {
	const filas: [string, string][] = [[VOLVER, ""], ...valores.map((v) => [v, v === actual ? "← ahora" : ""] as [string, string])];
	const i = await elegir(ctx, titulo, filas, Math.max(0, valores.indexOf(actual)) + 1);
	if (i === undefined) return undefined;
	return i === 0 ? "volver" : valores[i - 1];
}

async function cuentaDeQuien(ctx: Ctx, titulo: string): Promise<"claude" | "pi" | ConVolver | undefined> {
	if (!hayClaudePropio()) return "pi";
	const i = await elegir(ctx, titulo, [[VOLVER, ""], [OPCION_CLAUDE, "Pro o Max"], ["Otra cuenta", "ChatGPT, una clave de API y más"]], 1);
	return i === undefined ? undefined : i === 0 ? "volver" : i === 1 ? "claude" : "pi";
}

const despues = (comando: string): undefined => {
	setTimeout(() => acciones().comando?.(comando), 300);
	return undefined;
};

const estiloTarjetas = (): string => (cardStyle() === CARD_STYLE.FLOAT ? "Con fondo" : "Solo borde");

function ponerTarjetas(ctx: Ctx, valor: string): void {
	setCardStyle(valor === "Con fondo" ? CARD_STYLE.FLOAT : CARD_STYLE.NEON);
	avisar(ctx, `Tarjetas: ${valor.toLowerCase()} (hasta cerrar nzc-shell).`);
}

function fuenteBase(): Record<string, unknown> {
	const fragmento = leerJson(FRAGMENTO_TERMINAL) as { profiles?: { guid?: string; font?: Record<string, unknown> }[] } | undefined;
	return { ...(fragmento?.profiles?.find((p) => p.guid === PERFIL)?.font ?? {}) };
}

function perfilTerminal(ajustes: Record<string, unknown>): Record<string, unknown> | undefined {
	const perfiles = ajustes.profiles as { list?: Record<string, unknown>[] } | undefined;
	return perfiles?.list?.find((p) => p.guid === PERFIL);
}

function tamanoLetra(): number {
	const ajustes = leerJson(AJUSTES_TERMINAL);
	const propio = ajustes ? (perfilTerminal(ajustes)?.font as { size?: number } | undefined)?.size : undefined;
	const base = fuenteBase().size;
	return typeof propio === "number" ? propio : typeof base === "number" ? base : LETRA_NORMAL;
}

function ponerLetra(ctx: Ctx, tamano: number): void {
	const ajustes = leerJson(AJUSTES_TERMINAL);
	const perfil = ajustes ? perfilTerminal(ajustes) : undefined;
	if (!ajustes || !perfil) {
		avisar(ctx, "No encontré el perfil de nzc-shell en la configuración de Windows Terminal; no cambié nada.", "error");
		return;
	}
	const t = Math.min(LETRA_MAX, Math.max(LETRA_MIN, Math.round(tamano)));
	perfil.font = { ...fuenteBase(), ...((perfil.font as Record<string, unknown>) ?? {}), size: t };
	escribirSeguro(AJUSTES_TERMINAL, JSON.stringify(ajustes, null, 4) + "\n");
	avisar(ctx, `Letra en tamaño ${t}${t === LETRA_NORMAL ? " (normal)" : ""}.`);
}

async function elegirLetra(ctx: Ctx): Promise<void | ConVolver> {
	const actual = tamanoLetra();
	const valores: string[] = [];
	for (let t = 9; t <= 20; t++) valores.push(t === LETRA_NORMAL ? `${t} (normal)` : String(t));
	const v = await elegirValor(ctx, "Tamaño de letra", valores, valores.find((x) => parseInt(x, 10) === actual) ?? "");
	if (v === "volver") return "volver";
	if (v) ponerLetra(ctx, parseInt(v, 10));
}

const PROPIO = "Archivo .wav propio…";
const SILENCIO = "Silencio";

async function elegirSonidoDe(ctx: Ctx, tipo: (typeof TIPOS)[number]): Promise<void | ConVolver> {
	const c = leerAvisos();
	const actual = c.sonidos[tipo.id];
	const filas: [string, string][] = [
		[VOLVER, ""],
		...SONIDOS.map((s) => [NOMBRE_SONIDO[s]!, s === actual ? "← ahora" : ""] as [string, string]),
		[SILENCIO, actual === "silencio" ? "← ahora" : ""],
		[PROPIO, !SONIDOS.includes(actual as (typeof SONIDOS)[number]) && actual !== "silencio" ? "← ahora: " + describirSonido(actual) : ""],
	];
	const ahora = filas.findIndex(([, e]) => e.startsWith("← ahora"));
	const i = await elegir(ctx, `Sonido para "${tipo.nombre}" (${tipo.cuando})`, filas, ahora > 0 ? ahora : 1);
	if (i === undefined) return;
	if (i === 0) return "volver";
	let valor: string;
	if (i - 1 < SONIDOS.length) valor = SONIDOS[i - 1]!;
	else if (filas[i]![0] === SILENCIO) valor = "silencio";
	else {
		const ruta = (await pedirTexto(ctx, "Ruta completa del archivo .wav (hasta 2 MB)", "Por ejemplo: C:\\ruta\\al\\sonido.wav"))?.trim().replace(/^"|"$/g, "");
		if (!ruta) return;
		if (!wavValido(ruta)) return avisar(ctx, "Ese archivo no sirve: tiene que ser un .wav de hasta 2 MB, con la ruta completa.", "warning");
		valor = ruta;
	}
	c.sonidos[tipo.id] = valor;
	guardarAvisos(c);
	reproducir(archivoDe(valor));
	avisar(ctx, `"${tipo.nombre}": ${describirSonido(valor)}.`);
}

async function probarSonidos(ctx: Ctx): Promise<void> {
	const c = leerAvisos();
	avisar(ctx, "Sonando cada aviso en orden: " + TIPOS.map((t) => t.nombre).join(", ") + ".");
	for (const t of TIPOS) {
		reproducir(archivoDe(c.sonidos[t.id]));
		await new Promise((r) => setTimeout(r, 1400));
	}
}

const AVISOS: Categoria = {
	nombre: "Avisos",
	resumen: "un sonido para cada cosa y el aviso de Windows",
	opciones: [
		{
			nombre: "Sonidos",
			estado: () => (leerAvisos().activos ? "Encendidos" : "Apagados"),
			hacer: async (ctx) => {
				const c = leerAvisos();
				const v = await elegirValor(ctx, "Sonidos de aviso", ["Encendidos", "Apagados"], c.activos ? "Encendidos" : "Apagados");
				if (v === "volver") return v;
				if (!v) return;
				c.activos = v === "Encendidos";
				guardarAvisos(c);
				avisar(ctx, `Sonidos de aviso ${v.toLowerCase()}.`);
			},
		},
		...TIPOS.map((t) => ({
			nombre: t.nombre,
			estado: () => describirSonido(leerAvisos().sonidos[t.id]),
			hacer: (ctx: Ctx) => elegirSonidoDe(ctx, t),
		})),
		{ nombre: "Probar", estado: () => "escuchar todos en orden", hacer: probarSonidos },
		{
			nombre: "Notificación de Windows",
			estado: () => (leerAvisos().escritorio ? "Encendida (si no estás mirando la terminal)" : "Apagada"),
			hacer: async (ctx) => {
				const c = leerAvisos();
				const v = await elegirValor(ctx, "Notificación de Windows cuando no miras la terminal", ["Encendida", "Apagada", "Probar ahora"], c.escritorio ? "Encendida" : "Apagada");
				if (v === "volver") return v;
				if (!v) return;
				if (v === "Probar ahora") {
					notificarSiNoMiras("Organización agéntica", "Así se ve el aviso cuando no estás mirando la terminal.", true);
					return avisar(ctx, "Debe aparecer el aviso en la esquina de la pantalla.");
				}
				c.escritorio = v === "Encendida";
				guardarAvisos(c);
				avisar(ctx, `Notificación de Windows ${v.toLowerCase()}.`);
			},
		},
	],
};

async function abrirManual(ctx: Ctx): Promise<ConVolver | undefined> {
	const capitulos = capitulosDelManual();
	if (!capitulos.length) {
		avisar(ctx, "El manual no está en esta instalación.", "warning");
		return undefined;
	}
	let elegido = capitulos[0]!;
	if (capitulos.length > 1) {
		const filas: [string, string][] = [[VOLVER, ""], ...capitulos.map((c, n) => [c.titulo, `guía ${n + 1}`] as [string, string])];
		const i = await elegir(ctx, "Manual", filas);
		if (i === undefined) return undefined;
		if (i === 0) return "volver";
		elegido = capitulos[i - 1]!;
	}
	const abierto = acciones().abrirTexto?.({ id: "manual", titulo: "MANUAL", subtitulo: elegido.titulo, markdown: paraElVisor(readFileSync(elegido.archivo, "utf8")) });
	if (!abierto) avisar(ctx, "El manual se lee en el visor del medio: agranda la ventana.", "warning");
	return undefined;
}

type Opcion = { nombre: string; estado: (ctx: Ctx) => string; hacer: (ctx: Ctx) => Promise<void | ConVolver> | void | ConVolver };
type Categoria = { nombre: string; resumen: string; opciones: Opcion[] };

const visible = (oculto: boolean | undefined) => (oculto ? "Oculto" : "Visible");

function falta(ctx: Ctx): void {
	avisar(ctx, "Esta opción necesita nzc-shell abierto en una ventana ancha (100 columnas o más).", "warning");
}

const PANTALLA: Categoria = {
	nombre: "Pantalla",
	resumen: "letra, tarjetas, panel y resultados de herramientas",
	opciones: [
		{ nombre: "Tamaño de letra", estado: () => String(tamanoLetra()), hacer: elegirLetra },
		{
			nombre: "Tarjetas de herramientas",
			estado: estiloTarjetas,
			hacer: async (ctx) => {
				const v = await elegirValor(ctx, "Tarjetas de herramientas", ["Solo borde", "Con fondo"], estiloTarjetas());
				if (v === "volver") return v;
				if (v) ponerTarjetas(ctx, v);
			},
		},
		{
			nombre: "Panel izquierdo",
			estado: () => visible(acciones().panelOculto?.()),
			hacer: async (ctx) => {
				const a = acciones();
				if (!a.panel) return falta(ctx);
				const v = await elegirValor(ctx, "Panel izquierdo", ["Visible", "Oculto"], visible(a.panelOculto?.()));
				if (v === "volver") return v;
				if (v) a.panel(v === "Oculto");
			},
		},
		{
			nombre: "Resultados de herramientas",
			estado: (ctx) => (ctx.ui.getToolsExpanded() ? "Completos" : "Resumidos"),
			hacer: async (ctx) => {
				const v = await elegirValor(ctx, "Resultados de herramientas", ["Resumidos", "Completos"], ctx.ui.getToolsExpanded() ? "Completos" : "Resumidos");
				if (v === "volver") return v;
				if (v) ctx.ui.setToolsExpanded(v === "Completos");
			},
		},
	],
};

const ATAJOS: [string, string][] = [
	["Enter", "enviar el mensaje"],
	["Shift+Enter", "salto de línea sin enviar"],
	["Esc", "cerrar un menú o detener al agente"],
	["Ctrl+C", "copiar lo seleccionado en el cuadro o el visor"],
	["Ctrl+X", "copiar lo seleccionado en el chat"],
	["Ctrl+V", "pegar texto, una imagen o archivos copiados"],
	["Retroceso o Supr", "borrar lo marcado con el mouse en el cuadro (escribir lo reemplaza)"],
	["Ctrl+Z", "deshacer lo último escrito en el cuadro"],
	["Ctrl+F", "buscar en la conversación"],
	["Ctrl+Espacio", "dictar por voz (otra vez para terminar)"],
];

const CIERRA = "Cierra nzc-shell en todas sus ventanas, abre una terminal (PowerShell) y escribe:";

async function menuVersion(ctx: Ctx): Promise<void | ConVolver> {
	const filas: [string, string][] = [
		[VOLVER, ""],
		["Buscar una versión nueva", "en GitHub"],
		["Actualizar o instalar limpio", "con nzc actualizar"],
		["Volver a la versión anterior", "con nzc volver"],
		["Desinstalar", "con nzc desinstalar"],
	];
	const i = await elegir(ctx, `Versión: ${textoDeVersion()}`, filas, 1);
	if (i === undefined) return;
	if (i === 0) return "volver";
	if (i === 1) {
		const actual = versionDeNzc();
		avisar(ctx, "Buscando la última versión publicada…", "info");
		const ultima: string | undefined = ultimaVersionPublicada(repositorioDeNzc());
		if (!ultima || !actual) return avisar(ctx, "No pude leer las versiones publicadas: revisa la conexión a internet y vuelve a probar.", "warning");
		if (compararVersiones(ultima, actual) <= 0) return avisar(ctx, `Tienes la última versión publicada (${actual}).`, "info");
		return avisar(ctx, `Hay una versión nueva: la ${ultima} (tienes la ${actual}). ${CIERRA} nzc actualizar. Ahí eliges 1 para actualizar (conservas tus datos) o 2 para instalar limpio (empiezas de cero).`, "info");
	}
	if (i === 2) return avisar(ctx, `${CIERRA} nzc actualizar. Elige 1 para actualizar (conservas cuentas, sesiones y memoria, y puedes volver con nzc volver) o 2 para instalar limpio (se borran tus datos de nzc-shell y la versión anterior; la memoria de cada proyecto no se toca).`, "info");
	if (i === 3) return avisar(ctx, `${CIERRA} nzc volver. Vuelve a la versión que tenías antes de la última actualización.`, "info");
	return avisar(ctx, `${CIERRA} nzc desinstalar. Primero muestra qué quita; tus datos (cuentas, sesiones y memoria general) se preguntan aparte y, si no dices que sí, quedan.`, "info");
}

async function estaTodoBien(ctx: Ctx): Promise<ConVolver | undefined> {
	const puntos = revisarInstalacion();
	const detalle = [resumenDe(puntos), "Solo se miró: no se cambió nada.", "", ...renglonesDe(puntos)];
	const elegido = await elegirConMouse(ctx, "¿Está todo bien?", [VOLVER], VOLVER, { ancho: Math.min(116, Math.max(...detalle.map((d) => d.length + 6))), detalle });
	return elegido === VOLVER ? "volver" : undefined;
}

const CATEGORIAS: Categoria[] = [
	{
		nombre: "Modelos",
		resumen: "cuentas de IA y asignación de los puestos",
		opciones: [
			{ nombre: "Conectar una cuenta", estado: () => "de IA", hacer: async (ctx) => {
				const propias = hayClaudePropio() ? [{ etiqueta: "Claude · suscripción Pro o Max", id: "claude-bridge", conectar: () => conectarClaude(ctx) }] : [];
				const r = await conectarCuenta(ctx, "Conectar una cuenta", { volver: true, propias });
				if (r.como === "volver") return "volver";
				else if (r.como === "conectada") acciones().redibujarPanel?.();
			} },
			{ nombre: "Desconectar una cuenta", estado: () => "de IA", hacer: async (ctx) => {
				const via = await cuentaDeQuien(ctx, "Desconectar una cuenta");
				if (via === "claude") desconectarClaude(ctx);
				else if (via === "pi") {
					const r = await desconectarCuenta(ctx, "Desconectar una cuenta");
					if (r === "volver") return "volver";
					if (r === "desconectada") acciones().redibujarPanel?.();
				} else if (via === "volver") return "volver";
			} },
			{ nombre: "Configuración inicial", estado: () => "cuentas y puestos, paso a paso", hacer: async (ctx) => { await acciones().configuracion?.(ctx); } },
			{ nombre: "Que nzc-shell te conozca", estado: () => "en el chat, con unas preguntas", hacer: async () => { acciones().conocerte?.(); } },
			{ nombre: "Asignaciones", estado: () => "quién ocupa cada puesto", hacer: async () => { await acciones().reparto?.menu(); } },
			{ nombre: "Consumo de las cuentas", estado: () => "también con ⇄ en la barra", hacer: async () => { await acciones().cuentas?.(); } },
		],
	},
	{
		nombre: "Skills, hooks y MCP",
		resumen: "enseñarle a la IA, poner reglas y conectar programas",
		opciones: [
			{ nombre: "Skills y hooks", estado: () => "las tuyas, crear, mejorar y errores aprendidos", hacer: async () => despues("/skills") },
			{ nombre: "Herramientas MCP", estado: () => "conectar, prender o quitar un programa", hacer: async () => despues("/mcps") },
		],
	},
	PANTALLA,
	AVISOS,
	{
		nombre: "Estadísticas",
		resumen: "tokens por día, modelo y proyecto",
		opciones: [{ nombre: "Uso de tokens", estado: () => "ver el panel", hacer: async (ctx) => { await acciones().estadisticas?.(ctx); } }],
	},
	{
		nombre: "Ayuda",
		resumen: "recorrido, manual, atajos, revisar, recargar y versión",
		opciones: [
			{ nombre: "Recorrido de bienvenida", estado: () => "verlo otra vez", hacer: async (ctx) => { await acciones().guia?.(ctx); } },
			{ nombre: "Manual", estado: () => "todo lo que puedes hacer", hacer: abrirManual },
			{ nombre: "Atajos de teclado", estado: () => "las teclas que sirven aquí", hacer: async (ctx) => ((await elegir(ctx, "Atajos de teclado", [[VOLVER, ""], ...ATAJOS])) === undefined ? undefined : "volver") },
			{ nombre: "Recargar nzc-shell", estado: () => "después de un cambio", hacer: async (ctx) => { await acciones().recargar?.(ctx); } },
			{ nombre: "¿Está todo bien?", estado: () => "revisa la instalación y dice qué arreglar", hacer: estaTodoBien },
			{ nombre: "Versión", estado: () => textoDeVersion(), hacer: menuVersion },
		],
	},
];

async function abrirCategoria(ctx: Ctx, c: Categoria): Promise<boolean> {
	for (;;) {
		const filas: [string, string][] = [[VOLVER, "a las categorías"], ...c.opciones.map((o) => [o.nombre, o.estado(ctx)] as [string, string])];
		const i = await elegir(ctx, c.nombre, filas, 1);
		if (i === undefined) return true;
		if (i === 0) return false;
		if ((await c.opciones[i - 1]!.hacer(ctx)) !== "volver") return true;
	}
}

async function menuAyuda(ctx: Ctx): Promise<void> {
	for (;;) {
		const i = await elegir(ctx, "Ayuda: elige una categoría", CATEGORIAS.map((c) => [c.nombre, c.resumen]));
		if (i === undefined) return;
		if (await abrirCategoria(ctx, CATEGORIAS[i]!)) return;
	}
}

export default function ajustes(pi: ExtensionAPI): void {
	pi.on("session_start", (_evento, ctx) => {
		if (ctx.mode === "tui") ctx.ui.setHiddenThinkingLabel("");
	});
	pi.registerCommand("ayuda", { description: "Todo lo que puedes hacer, por categorías", handler: unaVez(async (_a, ctx) => menuAyuda(ctx)) });
}
