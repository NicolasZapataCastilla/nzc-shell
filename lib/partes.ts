import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, statSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, relative, sep } from "node:path";
import { escribirProyecto, esParteComun, FICHA_DE_PROYECTO, nombreDeFicha } from "../memoriam/pi/capa/memoria.ts";
import { guardarInicio, iniciarGit } from "./puntos.ts";
import { crearInstrucciones, PLANTILLA_PARTE } from "./instrucciones.ts";
import { parteValida } from "./espacios-lista.ts";

export const ARCHIVO_CATALOGO = join(homedir(), ".organizacion-agentica", "catalogo", "perfiles.json");

export type Perfil = { nombre: string; descripcion?: string };
export type DatosParte = { perfil?: string; recibeDe: string[] };

function leerJson<T>(ruta: string): T | undefined {
	try {
		return JSON.parse(readFileSync(ruta, "utf8").replace(/^﻿/, "")) as T;
	} catch {
		return undefined;
	}
}

function escribirJson(ruta: string, datos: unknown): void {
	mkdirSync(dirname(ruta), { recursive: true });
	writeFileSync(ruta + ".tmp", JSON.stringify(datos, null, 2), "utf8");
	renameSync(ruta + ".tmp", ruta);
}

export function perfilesDelCatalogo(archivo = ARCHIVO_CATALOGO): Perfil[] {
	const lista = leerJson<{ perfiles?: unknown }>(archivo)?.perfiles;
	if (!Array.isArray(lista)) return [];
	const vistos = new Set<string>();
	const perfiles: Perfil[] = [];
	for (const p of lista as { nombre?: unknown; descripcion?: unknown }[]) {
		const nombre = typeof p?.nombre === "string" ? p.nombre.trim().replace(/\s+/g, " ") : "";
		if (!parteValida(nombre) || vistos.has(nombre.toLowerCase())) continue;
		vistos.add(nombre.toLowerCase());
		perfiles.push({ nombre, ...(typeof p.descripcion === "string" && p.descripcion.trim() ? { descripcion: p.descripcion.trim() } : {}) });
	}
	return perfiles;
}

export function partesEnElDisco(carpetaProyecto: string): string[] {
	try {
		return readdirSync(carpetaProyecto)
			.filter((n) => !n.startsWith(".") && !esParteComun(n))
			.filter((n) => statSync(join(carpetaProyecto, n)).isDirectory() && existsSync(join(carpetaProyecto, n, ".git")))
			.sort((a, b) => a.localeCompare(b, "es"));
	} catch {
		return [];
	}
}

export function parteDeLaCarpeta(carpetaProyecto: string, carpeta: string): string | undefined {
	const rel = relative(carpetaProyecto, carpeta);
	if (!rel || rel.startsWith("..") || /^[a-zA-Z]:/.test(rel)) return undefined;
	const primera = rel.split(sep)[0]!;
	return partesEnElDisco(carpetaProyecto).find((p) => p.toLowerCase() === primera.toLowerCase());
}

export function partesDeLaFicha(carpetaProyecto: string): Record<string, DatosParte> {
	const partes = leerJson<{ partes?: unknown }>(join(carpetaProyecto, FICHA_DE_PROYECTO))?.partes;
	const salida: Record<string, DatosParte> = {};
	if (!partes || typeof partes !== "object") return salida;
	for (const [nombre, d] of Object.entries(partes as Record<string, { perfil?: unknown; recibeDe?: unknown }>)) {
		salida[nombre] = {
			...(typeof d?.perfil === "string" ? { perfil: d.perfil } : {}),
			recibeDe: Array.isArray(d?.recibeDe) ? d.recibeDe.filter((r): r is string => typeof r === "string") : [],
		};
	}
	return salida;
}

function conexionesValidas(carpetaProyecto: string, nombre: string, recibeDe: string[]): string[] {
	const existentes = partesEnElDisco(carpetaProyecto);
	const lista = [...new Set(recibeDe.map((r) => r.trim()).filter(Boolean))];
	for (const r of lista) {
		if (r === nombre) throw new Error(`La parte "${nombre}" no puede recibir su propio resultado.`);
		if (!existentes.includes(r)) throw new Error(`No existe la parte "${r}" en este proyecto.`);
	}
	return lista;
}

function anotarEnLaFicha(carpetaProyecto: string, nombre: string, datos: DatosParte): void {
	const ruta = join(carpetaProyecto, FICHA_DE_PROYECTO);
	const ficha = leerJson<Record<string, unknown>>(ruta);
	if (!ficha) throw new Error(`No se pudo leer la ficha del proyecto (${ruta}).`);
	const partes = { ...((ficha.partes as Record<string, unknown>) ?? {}), [nombre]: { ...(datos.perfil ? { perfil: datos.perfil } : {}), recibeDe: datos.recibeDe } };
	escribirJson(ruta, { ...ficha, partes });
}

export async function agregarParte(carpetaProyecto: string, datos: { nombre: string; perfil?: string; recibeDe?: string[] }): Promise<string> {
	const nombre = datos.nombre.trim().replace(/\s+/g, " ");
	if (!parteValida(nombre)) throw new Error(`"${datos.nombre}" no sirve como nombre de una parte.`);
	const proyecto = nombreDeFicha(carpetaProyecto);
	if (!proyecto) throw new Error(`${carpetaProyecto} no es la carpeta de un proyecto.`);
	const parte = join(carpetaProyecto, nombre);
	if (existsSync(parte)) throw new Error(`Ya existe la carpeta ${parte}.`);
	const recibeDe = conexionesValidas(carpetaProyecto, nombre, datos.recibeDe ?? []);
	mkdirSync(parte);
	await prepararParte(carpetaProyecto, proyecto, nombre, { perfil: datos.perfil?.trim() || undefined, recibeDe });
	return parte;
}

export async function prepararParte(carpetaProyecto: string, proyecto: string, nombre: string, datos: DatosParte): Promise<void> {
	const parte = join(carpetaProyecto, nombre);
	const g = await iniciarGit(parte);
	if (g.estado === "no-apto") throw new Error(`La parte "${nombre}" no puede llevar Git: ${g.motivo}.`);
	escribirProyecto(parte, proyecto);
	crearInstrucciones(parte, PLANTILLA_PARTE, { parte: nombre, lugar: proyecto });
	if (g.estado === "iniciado") await guardarInicio(g.raiz);
	anotarEnLaFicha(carpetaProyecto, nombre, datos);
}

export function conectarParte(carpetaProyecto: string, nombre: string, recibeDe: string[]): void {
	if (!partesEnElDisco(carpetaProyecto).includes(nombre)) throw new Error(`No existe la parte "${nombre}" en este proyecto.`);
	const actual = partesDeLaFicha(carpetaProyecto)[nombre];
	anotarEnLaFicha(carpetaProyecto, nombre, { perfil: actual?.perfil, recibeDe: conexionesValidas(carpetaProyecto, nombre, recibeDe) });
}

export function partesEnTexto(carpetaProyecto: string): string[] {
	const ficha = partesDeLaFicha(carpetaProyecto);
	return partesEnElDisco(carpetaProyecto).map((n) => {
		const d = ficha[n];
		const perfil = d?.perfil ? ` (perfil ${d.perfil})` : "";
		const recibe = d?.recibeDe.length ? `; recibe el resultado de: ${d.recibeDe.join(", ")}` : "; no recibe el resultado de otra parte";
		return `${n}${perfil}${recibe}`;
	});
}
