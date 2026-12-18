import { createReadStream, readdirSync, type Dirent, type Stats } from "node:fs";
import { stat } from "node:fs/promises";
import { isAbsolute, join, relative, resolve, sep } from "node:path";
import { createInterface } from "node:readline";

export type Periodo = "7d" | "30d" | "todo";
export type Alcance = "proyecto" | "todos";

export const DIAS_PERIODO: Record<Periodo, number | undefined> = { "7d": 7, "30d": 30, todo: undefined };
const DIA_MS = 24 * 60 * 60 * 1000;
const DESCONOCIDO = "desconocido";

export type Tokens = { entrada: number; salida: number; cacheLeida: number; cacheEscrita: number; total: number; costo: number };
export type Uso = Tokens & { momento: number; modelo: string; proveedor: string };
export type Tasar = (u: Uso) => number | undefined;
export type TipoDeMensaje = "correccion" | "aprobacion" | "otro";
export type Marca = { momento: number; tuyo: boolean; tipo?: TipoDeMensaje };
export type Sesion = { id: string; carpeta: string; inicio: number; usos: Uso[]; marcas: Marca[] };
export type PorModelo = { modelo: string; tokens: number; costo: number; mensajes: number; parte: number };
export type Tiempo = { agente: number; conversacion: number };
export type PorParte = { parte: string; tokens: number; conversaciones: number; tiempo: Tiempo };

export const PAUSA_MS = 30 * 60 * 1000;

export type Resumen = {
	tokens: Tokens;
	modelos: PorModelo[];
	dias: Record<string, number>;
	conversaciones: number;
	diasActivos: number;
	diasDelPeriodo: number;
	primerDia: string;
	hoy: string;
	diaMasActivo?: { dia: string; tokens: number };
	conversacionMasLarga?: number;
	rachaActual: number;
	rachaMasLarga: number;
	tiempo: Tiempo;
	pedidos: number;
	vueltas: number;
	partes?: PorParte[];
};

export type EstaConversacion = { tokens: Tokens; mensajes: number; modelo?: string; duracion: number };

export function claveDia(ms: number): string {
	const d = new Date(ms);
	return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

const diaUtc = (clave: string) => {
	const [a, m, d] = clave.split("-").map(Number);
	return Date.UTC(a!, m! - 1, d!);
};
export const moverDia = (clave: string, n: number) => new Date(diaUtc(clave) + n * DIA_MS).toISOString().slice(0, 10);
export const diaSemana = (clave: string) => new Date(diaUtc(clave)).getUTCDay();
export const diasEntre = (desde: string, hasta: string) => Math.round((diaUtc(hasta) - diaUtc(desde)) / DIA_MS);

const vacio = (): Tokens => ({ entrada: 0, salida: 0, cacheLeida: 0, cacheEscrita: 0, total: 0, costo: 0 });
const numero = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : 0);
const texto = (v: unknown, otro: string) => (typeof v === "string" && v.length > 0 ? v : otro);
const redondear = (v: number) => Math.round(v * 1e9) / 1e9;

function sumar(t: Tokens, u: Tokens): void {
	t.entrada += u.entrada;
	t.salida += u.salida;
	t.cacheLeida += u.cacheLeida;
	t.cacheEscrita += u.cacheEscrita;
	t.total += u.total;
	t.costo += u.costo;
}

function leerJson(linea: string): unknown {
	try {
		return JSON.parse(linea);
	} catch {
		return undefined;
	}
}

type Entrada = { type?: unknown; timestamp?: unknown; modelId?: unknown; message?: { role?: unknown; content?: unknown; provider?: unknown; model?: unknown; usage?: Record<string, unknown> } };

export function usoDe(entrada: unknown, tasar?: Tasar): Uso | undefined {
	const u = usoCrudo(entrada);
	if (u && u.costo === 0 && tasar) u.costo = tasar(u) ?? 0;
	return u;
}

function usoCrudo(entrada: unknown): Uso | undefined {
	const e = entrada as Entrada | null;
	if (!e || typeof e !== "object" || e.type !== "message" || e.message?.role !== "assistant") return undefined;
	const u = e.message.usage;
	if (!u || typeof u !== "object") return undefined;
	const momento = typeof e.timestamp === "string" ? Date.parse(e.timestamp) : NaN;
	if (!Number.isFinite(momento)) return undefined;
	const entradaT = numero(u.input);
	const salida = numero(u.output);
	const cacheLeida = numero(u.cacheRead);
	const cacheEscrita = numero(u.cacheWrite);
	const total = typeof u.totalTokens === "number" && u.totalTokens >= 0 ? u.totalTokens : entradaT + salida + cacheLeida + cacheEscrita;
	const costo = numero((u.cost as { total?: unknown } | undefined)?.total);
	return { momento, modelo: texto(e.message.model, DESCONOCIDO), proveedor: texto(e.message.provider, DESCONOCIDO), entrada: entradaT, salida, cacheLeida, cacheEscrita, total, costo };
}

export function marcaDe(entrada: unknown): Marca | undefined {
	const e = entrada as Entrada | null;
	if (!e || typeof e !== "object" || e.type !== "message") return undefined;
	const rol = e.message?.role;
	if (rol !== "user" && rol !== "assistant") return undefined;
	const momento = typeof e.timestamp === "string" ? Date.parse(e.timestamp) : NaN;
	if (!Number.isFinite(momento)) return undefined;
	return rol === "user" ? { momento, tuyo: true, tipo: tipoDeMensaje(textoDelMensaje(e.message?.content)) } : { momento, tuyo: false };
}

function textoDelMensaje(contenido: unknown): string {
	if (typeof contenido === "string") return contenido.slice(0, LARGO_QUE_SE_MIRA);
	if (!Array.isArray(contenido)) return "";
	let t = "";
	for (const p of contenido as { type?: unknown; text?: unknown }[]) {
		if (p?.type === "text" && typeof p.text === "string") t += (t ? " " : "") + p.text;
		if (t.length >= LARGO_QUE_SE_MIRA) break;
	}
	return t.slice(0, LARGO_QUE_SE_MIRA);
}

const LARGO_QUE_SE_MIRA = 300;
const APRUEBA = /^(?:si(?:\s*[,.!:;]|$|\s+(?:procede|dale|hazlo|sigue|une|adelante|apruebo|claro|perfecto|ok|listo)\b)|ok(?:ay)?\b|listo\b|procede\b|dale\b|de acuerdo\b|apruebo\b|aprobado\b|perfecto\b|correcto\b|exacto\b|vale\b|genial\b|excelente\b)/;
const EMPIEZA_NEGANDO = /^(?:no\b(?!\s+se\s+(?:si|como|que|cual|donde|cuando|por)\b)|negativo\b|mal\b)/;
const CORRIGE = /\b(?:corrig|corrij|cambia|arregla|esta mal|no es asi|no era|en vez de|en lugar de|equivoc|incorrect|no (?:me |te |le )?(?:funciona|sirve)|sigue fallando|da error|sale error)/;

export function tipoDeMensaje(texto: string): TipoDeMensaje {
	const t = texto.slice(0, LARGO_QUE_SE_MIRA).normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/^[^\p{L}\p{N}]+/u, "").trim();
	if (!t) return "otro";
	if (APRUEBA.test(t)) return /\bpero\b/.test(t) ? "correccion" : "aprobacion";
	return EMPIEZA_NEGANDO.test(t) || CORRIGE.test(t) ? "correccion" : "otro";
}

export function pedidosYVueltas(marcas: readonly Marca[]): { momento: number; vuelta: boolean }[] {
	const orden = [...marcas].sort((a, b) => a.momento - b.momento);
	const lista: { momento: number; vuelta: boolean }[] = [];
	let hayTuyo = false;
	let respondio = false;
	for (const m of orden) {
		if (!m.tuyo) {
			if (hayTuyo) respondio = true;
			continue;
		}
		if (m.tipo !== "correccion" || !hayTuyo) lista.push({ momento: m.momento, vuelta: false });
		else if (respondio) lista.push({ momento: m.momento, vuelta: true });
		hayTuyo = true;
		respondio = false;
	}
	return lista;
}

export function porPedido(r: Pick<Resumen, "tiempo" | "pedidos" | "vueltas">): { agente: number; vueltas: number } | undefined {
	return r.pedidos > 0 ? { agente: r.tiempo.agente / r.pedidos, vueltas: r.vueltas / r.pedidos } : undefined;
}

export function tramos(marcas: readonly Marca[]): { agente: { desde: number; ms: number }[]; conversacion: { desde: number; ms: number }[] } {
	const orden = [...marcas].sort((a, b) => a.momento - b.momento);
	const agente: { desde: number; ms: number }[] = [];
	const conversacion: { desde: number; ms: number }[] = [];
	let pedido: number | undefined;
	let fin: number | undefined;
	const cerrar = () => {
		if (pedido !== undefined && fin !== undefined && fin > pedido) agente.push({ desde: pedido, ms: fin - pedido });
	};
	for (let i = 0; i < orden.length; i++) {
		const m = orden[i]!;
		if (m.tuyo) {
			cerrar();
			pedido = m.momento;
			fin = undefined;
		} else if (pedido !== undefined) fin = m.momento;
		const siguiente = orden[i + 1];
		if (siguiente) {
			const hueco = siguiente.momento - m.momento;
			if (hueco > 0 && hueco <= PAUSA_MS) conversacion.push({ desde: m.momento, ms: hueco });
		}
	}
	cerrar();
	return { agente, conversacion };
}

const tramosGuardados = new WeakMap<Sesion, ReturnType<typeof tramos>>();
function tramosDe(s: Sesion): ReturnType<typeof tramos> {
	let t = tramosGuardados.get(s);
	if (!t) {
		t = tramos(s.marcas);
		tramosGuardados.set(s, t);
	}
	return t;
}
const pedidosGuardados = new WeakMap<Sesion, ReturnType<typeof pedidosYVueltas>>();
function pedidosDe(s: Sesion): ReturnType<typeof pedidosYVueltas> {
	let p = pedidosGuardados.get(s);
	if (!p) {
		p = pedidosYVueltas(s.marcas);
		pedidosGuardados.set(s, p);
	}
	return p;
}

export function archivos(raiz: string): string[] {
	const lista: string[] = [];
	let carpetas: Dirent[];
	try {
		carpetas = readdirSync(raiz, { withFileTypes: true });
	} catch {
		return [];
	}
	for (const c of carpetas) {
		if (!c.isDirectory()) continue;
		try {
			for (const a of readdirSync(join(raiz, c.name), { withFileTypes: true })) if (a.isFile() && a.name.endsWith(".jsonl")) lista.push(join(raiz, c.name, a.name));
		} catch {
		}
	}
	return lista.sort();
}

async function leerSesion(ruta: string, tasar?: Tasar): Promise<Sesion | undefined> {
	const flujo = createReadStream(ruta, { encoding: "utf8" });
	const lineas = createInterface({ input: flujo, crlfDelay: Infinity });
	let sesion: Sesion | undefined;
	let primera = true;
	try {
		for await (const linea of lineas) {
			if (primera) {
				if (linea.trim() === "") continue;
				primera = false;
				const c = leerJson(linea) as { type?: unknown; id?: unknown; timestamp?: unknown; cwd?: unknown } | undefined;
				if (c?.type !== "session") return undefined;
				sesion = { id: texto(c.id, DESCONOCIDO), carpeta: texto(c.cwd, ""), inicio: typeof c.timestamp === "string" ? Date.parse(c.timestamp) : NaN, usos: [], marcas: [] };
				continue;
			}
			if (!sesion) continue;
			const respuesta = linea.includes('"assistant"');
			if (!respuesta && !linea.includes('"role":"user"')) continue;
			const e = leerJson(linea);
			const m = marcaDe(e);
			if (m) sesion.marcas.push(m);
			if (!respuesta) continue;
			const u = usoDe(e, tasar);
			if (u) sesion.usos.push(u);
		}
	} catch {
		return undefined;
	} finally {
		lineas.close();
		flujo.destroy();
	}
	if (sesion && !Number.isFinite(sesion.inicio)) sesion.inicio = sesion.usos[0]?.momento ?? NaN;
	return sesion;
}

export function crearLector() {
	const memoria = new Map<string, { tamano: number; fecha: number; sesion: Sesion | undefined }>();
	return async (raiz: string, tasar?: Tasar): Promise<Sesion[]> => {
		const lista = archivos(raiz);
		const vivos = new Set(lista);
		for (const r of memoria.keys()) if (!vivos.has(r)) memoria.delete(r);
		const sesiones: Sesion[] = [];
		for (const ruta of lista) {
			let info: Stats;
			try {
				info = await stat(ruta);
			} catch {
				continue;
			}
			let m = memoria.get(ruta);
			if (!m || m.tamano !== info.size || m.fecha !== info.mtimeMs) {
				m = { tamano: info.size, fecha: info.mtimeMs, sesion: await leerSesion(ruta, tasar) };
				memoria.set(ruta, m);
			}
			if (m.sesion) sesiones.push(m.sesion);
		}
		return sesiones;
	};
}

const mismaCarpeta = (a: string, b: string) => (process.platform === "win32" ? a.toLowerCase() === b.toLowerCase() : a === b);

export function parteDe(proyecto: string, carpeta: string): string | undefined {
	if (!carpeta) return undefined;
	const rel = relative(resolve(proyecto), resolve(carpeta));
	if (rel === "") return CARPETA_DEL_PROYECTO;
	if (rel === ".." || rel.startsWith(`..${sep}`) || isAbsolute(rel)) return undefined;
	return rel.split(/[\\/]/)[0];
}
export const CARPETA_DEL_PROYECTO = "(carpeta del proyecto)";

export function resumir(sesiones: readonly Sesion[], filtro: { periodo: Periodo; alcance: Alcance; carpeta: string; proyecto?: string; ahora: number }): Resumen {
	const hoy = claveDia(filtro.ahora);
	const n = DIAS_PERIODO[filtro.periodo];
	const desde = n === undefined ? undefined : moverDia(hoy, -(n - 1));
	const tokens = vacio();
	const modelos = new Map<string, Omit<PorModelo, "parte">>();
	const dias: Record<string, number> = {};
	const tiempo: Tiempo = { agente: 0, conversacion: 0 };
	const partes = new Map<string, PorParte>();
	const conProyecto = filtro.alcance === "proyecto" && filtro.proyecto !== undefined;
	const enDia = (dia: string) => (desde === undefined || dia >= desde) && dia <= hoy;
	const enPeriodo = (ms: number) => enDia(claveDia(ms));
	let conversaciones = 0;
	let pedidos = 0;
	let vueltas = 0;
	let masLarga: number | undefined;
	const vistas = new Set<string>();
	for (const s of sesiones) {
		if (filtro.alcance === "todos" && s.id) {
			if (vistas.has(s.id)) continue;
			vistas.add(s.id);
		}
		let parte: string | undefined;
		if (conProyecto) {
			parte = parteDe(filtro.proyecto!, s.carpeta);
			if (parte === undefined) continue;
		} else if (filtro.alcance === "proyecto" && !mismaCarpeta(s.carpeta, filtro.carpeta)) continue;
		const t = tramosDe(s);
		const suyo: Tiempo = {
			agente: t.agente.filter((x) => enPeriodo(x.desde)).reduce((a, x) => a + x.ms, 0),
			conversacion: t.conversacion.filter((x) => enPeriodo(x.desde)).reduce((a, x) => a + x.ms, 0),
		};
		tiempo.agente += suyo.agente;
		tiempo.conversacion += suyo.conversacion;
		for (const p of pedidosDe(s)) {
			if (!enPeriodo(p.momento)) continue;
			if (p.vuelta) vueltas++;
			else pedidos++;
		}
		const antes = tokens.total;
		let cuenta = false;
		let ultimo = -Infinity;
		for (const u of s.usos) {
			const dia = claveDia(u.momento);
			if (!enDia(dia)) continue;
			cuenta = true;
			ultimo = Math.max(ultimo, u.momento);
			sumar(tokens, u);
			dias[dia] = (dias[dia] ?? 0) + u.total;
			const m = modelos.get(u.modelo) ?? { modelo: u.modelo, tokens: 0, costo: 0, mensajes: 0 };
			m.tokens += u.total;
			m.costo += u.costo;
			m.mensajes++;
			modelos.set(u.modelo, m);
		}
		const suyos = tokens.total - antes;
		if (parte !== undefined && (cuenta || suyo.agente > 0 || suyo.conversacion > 0)) {
			const clave = process.platform === "win32" ? parte.toLowerCase() : parte;
			const p = partes.get(clave) ?? { parte, tokens: 0, conversaciones: 0, tiempo: { agente: 0, conversacion: 0 } };
			p.tokens += suyos;
			if (cuenta) p.conversaciones++;
			p.tiempo.agente += suyo.agente;
			p.tiempo.conversacion += suyo.conversacion;
			partes.set(clave, p);
		}
		if (!cuenta) continue;
		conversaciones++;
		const duracion = Number.isFinite(s.inicio) ? Math.max(0, ultimo - s.inicio) : 0;
		masLarga = Math.max(masLarga ?? 0, duracion);
	}
	tokens.costo = redondear(tokens.costo);
	const activos = Object.keys(dias).sort();
	const primerDia = desde ?? activos[0] ?? hoy;
	let diaMasActivo: Resumen["diaMasActivo"];
	for (const d of activos) if (!diaMasActivo || dias[d]! > diaMasActivo.tokens) diaMasActivo = { dia: d, tokens: dias[d]! };
	return {
		tokens,
		modelos: [...modelos.values()]
			.map((m) => ({ ...m, costo: redondear(m.costo), parte: tokens.total > 0 ? m.tokens / tokens.total : 0 }))
			.sort((a, b) => b.tokens - a.tokens || b.mensajes - a.mensajes || a.modelo.localeCompare(b.modelo)),
		dias,
		conversaciones,
		diasActivos: activos.length,
		diasDelPeriodo: diasEntre(primerDia, hoy) + 1,
		primerDia,
		hoy,
		diaMasActivo,
		conversacionMasLarga: masLarga,
		rachaActual: rachaActual(dias, hoy),
		rachaMasLarga: rachaMasLarga(activos),
		tiempo,
		pedidos,
		vueltas,
		partes: conProyecto ? [...partes.values()].sort((a, b) => b.tokens - a.tokens || a.parte.localeCompare(b.parte)) : undefined,
	};
}

function rachaMasLarga(ordenados: readonly string[]): number {
	let mejor = 0;
	let seguidos = 0;
	let anterior: string | undefined;
	for (const d of ordenados) {
		seguidos = anterior !== undefined && moverDia(anterior, 1) === d ? seguidos + 1 : 1;
		mejor = Math.max(mejor, seguidos);
		anterior = d;
	}
	return mejor;
}

function rachaActual(dias: Record<string, number>, hoy: string): number {
	let d = dias[hoy] !== undefined ? hoy : moverDia(hoy, -1);
	let n = 0;
	while (dias[d] !== undefined) {
		n++;
		d = moverDia(d, -1);
	}
	return n;
}

export function estaConversacion(entradas: readonly unknown[], ahora: number, tasar?: Tasar): EstaConversacion {
	const tokens = vacio();
	let mensajes = 0;
	let modelo: string | undefined;
	let primero = Infinity;
	for (const e of entradas as Entrada[]) {
		const t = typeof e?.timestamp === "string" ? Date.parse(e.timestamp) : NaN;
		if (Number.isFinite(t)) primero = Math.min(primero, t);
		if (e?.type === "model_change" && typeof e.modelId === "string") modelo = e.modelId;
		const u = usoDe(e, tasar);
		if (!u) continue;
		sumar(tokens, u);
		mensajes++;
		if (u.modelo !== DESCONOCIDO) modelo = u.modelo;
	}
	tokens.costo = redondear(tokens.costo);
	return { tokens, mensajes, modelo, duracion: Number.isFinite(primero) ? Math.max(0, ahora - primero) : 0 };
}

export function formatoTokens(n: number): string {
	if (n >= 1e6) return `${(n / 1e6).toFixed(2).replace(".", ",")} M`;
	if (n >= 1e3) return `${(n / 1e3).toFixed(1).replace(".", ",")} mil`;
	return String(Math.round(n));
}

export function formatoDuracion(ms: number): string {
	const min = Math.round(ms / 60000);
	if (min < 60) return `${min} min`;
	const h = Math.floor(min / 60);
	return `${h} h ${String(min % 60).padStart(2, "0")} min`;
}

const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
export const formatoDia = (clave: string) => {
	const [, m, d] = clave.split("-").map(Number);
	return `${d} ${MESES[m! - 1]}`;
};
