import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmdirSync, statSync, unlinkSync, writeFileSync } from "node:fs";
import { basename, dirname, isAbsolute, join, relative, resolve } from "node:path";
import { carpetaDeLaBase, FICHA_DE_PROYECTO, nombreDeFicha } from "../memoriam/pi/capa/memoria.ts";
import { agregarEspacio, agregarTrabajo, espaciosDeProyectos, MODULAR, quitarTrabajo, trabajosDeUnSoloTrabajo } from "./espacios-lista.ts";
import { CARPETA_PROPOSITOS, esDeUnSoloTrabajo, raicesDeProyectos, rutasDelProposito } from "./proyectos.ts";

const enWindows = process.platform === "win32";
const normal = (r: string) => (enWindows ? resolve(r).toLowerCase() : resolve(r));
export const mismaRuta = (a: string, b: string) => normal(a) === normal(b);
const dentroOIgual = (madre: string, ruta: string) => {
	const rel = relative(normal(madre), normal(ruta));
	return rel === "" || (!rel.startsWith("..") && !isAbsolute(rel));
};

export const memoriaDelProyectoActiva = (carpetaProyecto: string, datos = process.env.ENGRAM_DATA_DIR): boolean =>
	typeof datos === "string" && datos.trim() !== "" && mismaRuta(datos, carpetaDeLaBase(carpetaProyecto));

function leerJson<T>(ruta: string): T | undefined {
	try {
		return JSON.parse(readFileSync(ruta, "utf8").replace(/^﻿/, "")) as T;
	} catch {
		return undefined;
	}
}
function escribirJson(ruta: string, datos: unknown): void {
	writeFileSync(ruta + ".tmp", JSON.stringify(datos, null, 2), "utf8");
	renameSync(ruta + ".tmp", ruta);
}
const subcarpetas = (ruta: string) => {
	try {
		return readdirSync(ruta).filter((n) => statSync(join(ruta, n)).isDirectory());
	} catch {
		return [];
	}
};

function esFichaDelEntorno(carpeta: string): boolean {
	if (!nombreDeFicha(carpeta)) return false;
	const f = leerJson<{ codigo?: unknown; creado?: unknown }>(join(carpeta, FICHA_DE_PROYECTO));
	return typeof f?.codigo === "string" || typeof f?.creado === "number";
}

export function carpetaDelProyectoDe(cwd: string): string | undefined {
	let actual = resolve(cwd);
	for (let nivel = 0; nivel <= 3; nivel++) {
		if (esFichaDelEntorno(actual)) return actual;
		const arriba = dirname(actual);
		if (arriba === actual) return undefined;
		actual = arriba;
	}
	return undefined;
}

export function ubicacionAnotada(carpetaProyecto: string): string | undefined {
	const u = leerJson<{ ubicacion?: unknown }>(join(carpetaProyecto, FICHA_DE_PROYECTO))?.ubicacion;
	return typeof u === "string" && u.trim() ? u : undefined;
}

export function anotarUbicacion(carpetaProyecto: string): boolean {
	const ruta = join(carpetaProyecto, FICHA_DE_PROYECTO);
	const ficha = leerJson<Record<string, unknown>>(ruta);
	if (!ficha || (typeof ficha.ubicacion === "string" && mismaRuta(ficha.ubicacion, carpetaProyecto))) return false;
	escribirJson(ruta, { ...ficha, ubicacion: resolve(carpetaProyecto) });
	return true;
}

export type Mudanza = { anterior: string; copia: boolean };

export function detectarMudanza(carpetaProyecto: string): Mudanza | undefined {
	const anterior = ubicacionAnotada(carpetaProyecto);
	if (!anterior || mismaRuta(anterior, carpetaProyecto)) return undefined;
	return { anterior, copia: existsSync(join(anterior, FICHA_DE_PROYECTO)) };
}

export const claveDeConversaciones = (cwd: string) => `--${resolve(cwd).replace(/^[/\\]/, "").replace(/[/\\:]/g, "-")}--`;

function cabeceraDe(texto: string): { cwd?: unknown; parentSession?: unknown } | undefined {
	const fin = texto.indexOf("\n");
	try {
		const c = JSON.parse(fin < 0 ? texto : texto.slice(0, fin)) as { type?: unknown };
		return c?.type === "session" ? (c as { cwd?: unknown }) : undefined;
	} catch {
		return undefined;
	}
}

type Movida = { origen: string; destino: string };

export const copiarConversacionesDe = (carpetaPi: string, anterior: string, nueva: string | ((rel: string) => string)): number => pasarConversaciones(carpetaPi, anterior, nueva, true, "");

function pasarConversaciones(carpetaPi: string, anterior: string, nueva: string | ((rel: string) => string), copia: boolean, respaldo: string): number {
	const sesiones = join(carpetaPi, "sessions");
	const prefijo = claveDeConversaciones(anterior).slice(0, -2).toLowerCase();
	const movidas: Movida[] = [];
	for (const dir of subcarpetas(sesiones)) {
		if (!dir.toLowerCase().startsWith(prefijo)) continue;
		for (const archivo of readdirSync(join(sesiones, dir)).filter((n) => n.endsWith(".jsonl"))) {
			const origen = join(sesiones, dir, archivo);
			const texto = readFileSync(origen, "utf8");
			const cabecera = cabeceraDe(texto);
			if (!cabecera || typeof cabecera.cwd !== "string" || !dentroOIgual(anterior, cabecera.cwd)) continue;
			const rel = relative(resolve(anterior), resolve(cabecera.cwd));
			const cwdNuevo = typeof nueva === "string" ? join(nueva, rel) : nueva(rel);
			const carpetaDestino = join(sesiones, claveDeConversaciones(cwdNuevo));
			const destino = join(carpetaDestino, archivo);
			if (existsSync(destino)) continue;
			const nuevaCabecera: Record<string, unknown> = { ...cabecera, cwd: cwdNuevo };
			movidas.push({ origen, destino });
			if (!copia) {
				mkdirSync(join(respaldo, dir), { recursive: true });
				copyFileSync(origen, join(respaldo, dir, archivo));
			}
			mkdirSync(carpetaDestino, { recursive: true });
			const fin = texto.indexOf("\n");
			writeFileSync(destino, JSON.stringify(nuevaCabecera) + (fin < 0 ? "" : texto.slice(fin)));
			if (!copia) unlinkSync(origen);
		}
		if (!copia) {
			try {
				if (readdirSync(join(sesiones, dir)).length === 0) rmdirSync(join(sesiones, dir));
			} catch {
			}
		}
	}
	const lugarNuevo = new Map(movidas.map((m) => [normal(m.origen), m.destino]));
	for (const m of movidas) {
		const texto = readFileSync(m.destino, "utf8");
		const cabecera = cabeceraDe(texto) as Record<string, unknown> | undefined;
		const madre = typeof cabecera?.parentSession === "string" ? lugarNuevo.get(normal(cabecera.parentSession)) : undefined;
		if (!cabecera || !madre) continue;
		const fin = texto.indexOf("\n");
		writeFileSync(m.destino, JSON.stringify({ ...cabecera, parentSession: madre }) + (fin < 0 ? "" : texto.slice(fin)));
	}
	return movidas.length;
}

const partesConGit = (carpetaProyecto: string) =>
	(esDeUnSoloTrabajo(carpetaProyecto) && existsSync(join(carpetaProyecto, ".git")) ? [carpetaProyecto] : []).concat(
		subcarpetas(carpetaProyecto)
		.filter((n) => !n.startsWith("."))
		.map((n) => join(carpetaProyecto, n))
		.filter((p) => existsSync(join(p, ".git"))),
	);

function repararRamas(carpetaProyecto: string): { reparadas: number; fallas: string[] } {
	let reparadas = 0;
	const fallas: string[] = [];
	for (const parte of partesConGit(carpetaProyecto)) {
		const ramas = subcarpetas(join(parte, "worktrees"))
			.map((n) => join(parte, "worktrees", n))
			.filter((w) => existsSync(join(w, ".git")));
		if (!ramas.length) continue;
		try {
			execFileSync("git", ["worktree", "repair", ...ramas], { cwd: parte, windowsHide: true, stdio: ["ignore", "pipe", "pipe"], timeout: 20000 });
			reparadas += ramas.length;
		} catch (e) {
			fallas.push(`${relative(carpetaProyecto, parte)}: ${(e as Error).message.split("\n")[0]}`);
		}
	}
	return { reparadas, fallas };
}

function repararPropositos(carpetaProyecto: string, anterior: string): number {
	let cambiados = 0;
	const madre = join(carpetaProyecto, CARPETA_PROPOSITOS);
	for (const id of subcarpetas(madre)) {
		const ruta = join(madre, id, "proposito.json");
		const d = leerJson<Record<string, unknown>>(ruta);
		if (!d) continue;
		const nuevo = rutasDelProposito(d, (r) => (isAbsolute(r) && dentroOIgual(anterior, r) ? relative(resolve(anterior), resolve(r)).replace(/\\/g, "/") || "." : r));
		if (JSON.stringify(nuevo) === JSON.stringify(d)) continue;
		escribirJson(ruta, nuevo);
		cambiados++;
	}
	return cambiados;
}

export function ramaReubicada<T extends { nombre: string; carpeta: string }>(rama: T, cwd: string): T | undefined {
	try {
		const git = (...a: string[]) => execFileSync("git", a, { cwd, encoding: "utf8", windowsHide: true, stdio: ["ignore", "pipe", "pipe"], timeout: 5000 }).trim();
		if (git("rev-parse", "--abbrev-ref", "HEAD") !== rama.nombre) return undefined;
		return { ...rama, carpeta: resolve(git("rev-parse", "--show-toplevel")) };
	} catch {
		return undefined;
	}
}

export type Reparacion = { conversaciones: number; ramas: number; propositos: number; espacio?: string; respaldo?: string; fallas: string[] };

export function registrarEspacioSiFalta(carpetaProyecto: string): string | undefined {
	if (esDeUnSoloTrabajo(carpetaProyecto)) {
		agregarTrabajo(carpetaProyecto);
		for (const t of trabajosDeUnSoloTrabajo()) if (!nombreDeFicha(t)) quitarTrabajo(t);
		return undefined;
	}
	const arriba = dirname(resolve(carpetaProyecto));
	if ([...raicesDeProyectos(), ...espaciosDeProyectos()].some((e) => mismaRuta(e, arriba))) return undefined;
	const espacio = basename(arriba).toLowerCase() === MODULAR.toLowerCase() ? dirname(arriba) : arriba;
	if ([...raicesDeProyectos(), ...espaciosDeProyectos()].some((e) => mismaRuta(e, espacio))) return undefined;
	agregarEspacio(espacio);
	return espacio;
}

export function repararMudanza(
	carpetaProyecto: string,
	mudanza: Mudanza,
	carpetaPi: string,
	{ ahora = new Date(), registrar = registrarEspacioSiFalta }: { ahora?: Date; registrar?: (carpeta: string) => string | undefined } = {},
): Reparacion {
	const fallas: string[] = [];
	const sello = ahora.toISOString().replace(/[:.]/g, "-");
	const respaldo = join(carpetaPi, "sessions-respaldo", `mudanza-${sello}`);
	let conversaciones = 0;
	try {
		conversaciones = pasarConversaciones(carpetaPi, mudanza.anterior, carpetaProyecto, mudanza.copia, respaldo);
	} catch (e) {
		fallas.push(`conversaciones: ${(e as Error).message}`);
	}
	const ramas = repararRamas(carpetaProyecto);
	fallas.push(...ramas.fallas);
	let propositos = 0;
	try {
		propositos = repararPropositos(carpetaProyecto, mudanza.anterior);
	} catch (e) {
		fallas.push(`propósitos: ${(e as Error).message}`);
	}
	let espacio: string | undefined;
	try {
		espacio = registrar(carpetaProyecto);
	} catch (e) {
		fallas.push(`espacio: ${(e as Error).message}`);
	}
	if (!fallas.some((f) => f.startsWith("conversaciones"))) anotarUbicacion(carpetaProyecto);
	return { conversaciones, ramas: ramas.reparadas, propositos, espacio, respaldo: !mudanza.copia && existsSync(respaldo) ? respaldo : undefined, fallas };
}
