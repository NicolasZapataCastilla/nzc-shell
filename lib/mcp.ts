import { existsSync, readFileSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { lugaresDeLaSesion } from "../config/lanzador/aislado.mjs";
import { chromeDelEquipo } from "./chrome.ts";

export type ServidorMcp = { nombre: string; herramientas: number; apagado: boolean; delEntorno?: boolean };
export type ConfigMcp = Record<string, unknown>;

const CARPETA_PI = () => process.env.PI_CODING_AGENT_DIR ?? join(homedir(), ".pi", "agent");
const BASE = resolve(dirname(fileURLToPath(import.meta.url)), "..", "config", "pi", "mcp-base.json");

export function serversBase(archivo = BASE, lugares: Lugares | undefined = lugaresDeLaSesion()): Record<string, ConfigMcp> {
	try {
		const datos = JSON.parse(readFileSync(archivo, "utf8").replace(/^﻿/, "")) as { mcpServers?: Record<string, ConfigMcp> };
		return conProgramasPropios(datos.mcpServers ?? {}, lugares);
	} catch {
		return {};
	}
}

type Lugares = { node: string; navegador: string; chrome: string };

export function conProgramasPropios(servidores: Record<string, ConfigMcp>, lugares: Lugares | undefined, chromeEquipo: string | undefined = chromeDelEquipo()): Record<string, ConfigMcp> {
	const nav = servidores.navegador;
	if (!lugares || nav?.command !== "npx" || !Array.isArray(nav.args)) return servidores;
	const { navegador: _, ...sinNavegador } = servidores;
	let bin: string | undefined;
	try {
		const p = JSON.parse(readFileSync(join(lugares.navegador, "package.json"), "utf8")) as { bin?: string | Record<string, string> };
		bin = typeof p.bin === "string" ? p.bin : p.bin?.["chrome-devtools-mcp"];
	} catch {
		return sinNavegador;
	}
	if (!bin || !(existsSync(lugares.chrome) || chromeEquipo)) return sinNavegador;
	const args = (nav.args as unknown[]).filter((a): a is string => typeof a === "string" && a !== "-y" && !a.startsWith("chrome-devtools-mcp@"));
	if (existsSync(lugares.chrome)) args.push("--executablePath", lugares.chrome);
	return { ...servidores, navegador: { ...nav, command: lugares.node, args: [join(lugares.navegador, bin), ...args] } };
}

export function registradosDe(pi: unknown): string[] {
	try {
		return (pi as { getMcpServers?: () => { name: string }[] } | undefined)?.getMcpServers?.().map((s) => s.name) ?? [];
	} catch {
		return [];
	}
}

export const apagadoAlAbrir = (config: ConfigMcp): ConfigMcp => ({ ...config, enabled: false });

type PiMcp = { registerMcpServer?: (n: string, c: unknown) => void };
type Registro = Map<string, { config: ConfigMcp; resumen?: string; etiqueta?: string; prendido: boolean; duenio: PiMcp }>;
const global = globalThis as unknown as Record<symbol, Registro | undefined>;
const CLAVE = Symbol.for("organizacion-agentica.mcp");
global[CLAVE] ??= new Map();
const registro: Registro = global[CLAVE];

export function registrarApagado(pi: unknown, nombre: string, completa: ConfigMcp, conservar = false): void {
	const { resumen, etiqueta, ...config } = completa;
	const anterior = registro.get(nombre);
	if (conservar && anterior?.prendido && anterior.duenio === pi && JSON.stringify(anterior.config) === JSON.stringify(config)) return;
	(pi as PiMcp).registerMcpServer?.(nombre, apagadoAlAbrir(config));
	const texto = (v: unknown) => (typeof v === "string" ? v : undefined);
	registro.set(nombre, { config, resumen: texto(resumen), etiqueta: texto(etiqueta), prendido: false, duenio: pi as PiMcp });
}

export const olvidarRegistro = (nombre: string) => registro.delete(nombre);

export const prendidoPorLaPersona = (nombre: string) => registro.get(nombre)?.prendido === true;

export function paraQueSirve(nombre: string): string {
	const r = registro.get(nombre);
	if (r?.resumen) return r.resumen;
	const d = r?.config.description;
	return typeof d === "string" ? d.split(/\s+/).slice(0, 5).join(" ").replace(/[,.:;]$/, "") : "";
}

export function etiquetaDe(nombre: string): string {
	return registro.get(nombre)?.etiqueta ?? paraQueSirve(nombre).split(/\s+/).slice(0, 3).join(" ").replace(/[,.:;]$/, "");
}

export function prender(nombre: string, si: boolean): boolean {
	const r = registro.get(nombre);
	if (!r?.duenio.registerMcpServer) return false;
	r.duenio.registerMcpServer(nombre, { ...r.config, enabled: si });
	r.prendido = si;
	return true;
}

export const claveServidor = (nombre: string) => nombre.replace(/[^A-Za-z0-9_]/g, "_");

const cache = new Map<string, { mtime: number; servidores: { nombre: string; apagado: boolean }[] }>();
function leerConfig(ruta: string): { nombre: string; apagado: boolean }[] {
	try {
		const mtime = statSync(ruta).mtimeMs;
		const c = cache.get(ruta);
		if (c && c.mtime === mtime) return c.servidores;
		const datos = JSON.parse(readFileSync(ruta, "utf8")) as { mcpServers?: Record<string, { enabled?: boolean }> };
		const servidores = Object.entries(datos.mcpServers ?? {}).map(([nombre, s]) => ({ nombre, apagado: s?.enabled === false }));
		cache.set(ruta, { mtime, servidores });
		return servidores;
	} catch {
		return [];
	}
}

export function servidoresMcp(herramientas: { name: string; exposure?: string }[], cwd: string, registrados: string[] = []): ServidorMcp[] {
	const cuenta = new Map<string, number>();
	for (const h of herramientas) {
		if (h.exposure === "hidden") continue;
		const m = /^mcp__(.+?)__/.exec(h.name);
		if (m) cuenta.set(m[1]!, (cuenta.get(m[1]!) ?? 0) + 1);
	}
	const lista = new Map<string, ServidorMcp>();
	for (const s of [...leerConfig(join(CARPETA_PI(), "mcp.json")), ...leerConfig(join(cwd, ".pi", "mcp.json"))]) {
		lista.set(claveServidor(s.nombre), { nombre: s.nombre, herramientas: cuenta.get(claveServidor(s.nombre)) ?? 0, apagado: s.apagado });
	}
	for (const nombre of registrados) {
		const clave = claveServidor(nombre);
		if (!lista.has(clave)) lista.set(clave, { nombre, herramientas: cuenta.get(clave) ?? 0, apagado: !cuenta.get(clave) && !prendidoPorLaPersona(nombre), delEntorno: true });
	}
	for (const [clave, n] of cuenta) if (!lista.has(clave)) lista.set(clave, { nombre: clave, herramientas: n, apagado: false });
	return [...lista.values()].sort((a, b) => a.nombre.localeCompare(b.nombre));
}

export function bloqueApagados(servidores: ServidorMcp[]): string | undefined {
	const apagados = servidores.filter((s) => s.delEntorno && s.apagado);
	if (!apagados.length) return undefined;
	const lista = apagados.map((s) => {
		const para = paraQueSirve(s.nombre);
		return para ? `${s.nombre} (${para})` : s.nombre;
	});
	return `<mcp-apagados>MCP servers that are off (turn one on with the prender_mcp tool, via tool_search): ${lista.join(", ")}</mcp-apagados>`;
}

export function pistaDeApagados(servidores: ServidorMcp[]): string | undefined {
	const apagados = servidores.filter((s) => s.delEntorno && s.apagado).map((s) => s.nombre);
	if (!apagados.length) return undefined;
	return `\n\n[Environment] The tools of an MCP server that is off never show here, so do not search for them again. These are off: ${apagados.join(", ")}. If you need one, load prender_mcp (search exactly that name) and call it with the server name.`;
}

export const esDeConexion = (nombre: string) => nombre.startsWith("conexion-");

export const pedidoDeConexion = (cual: string) =>
	`Conecta ${cual.trim()} a este lugar con la skill conectar-herramienta: primero busca si ya existe un servidor MCP para eso y, si existe, revísalo antes de usarlo.`;

export function estadoDe(s: ServidorMcp): string {
	if (!s.delEntorno) return "agregado a mano · sus opciones, en inglés";
	if (s.apagado) return esDeConexion(s.nombre) ? "apagado · prender o quitar" : "apagado · clic para prender";
	if (!s.herramientas) return "prendido · conectando o sin conexión";
	return `prendido · ${s.herramientas} herramientas`;
}

export function renglonesMcp(servidores: ServidorMcp[], tema: { fg(rol: string, t: string): string }, paraQue: (nombre: string) => string = etiquetaDe): { texto: string; derecha?: string }[] {
	return servidores.map((s) => {
		const nombre = tema.fg("accent", "MCP:") + " " + s.nombre;
		const texto = s.apagado ? `${nombre} · ${tema.fg("dim", "apagado")}` : !s.herramientas ? `${nombre} · ${tema.fg("warning", "sin conexión")}` : nombre;
		const para = paraQue(s.nombre);
		return para ? { texto, derecha: tema.fg("dim", para) } : { texto };
	});
}
