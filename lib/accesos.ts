import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { ocultarProyecto, vistaDeProyectos } from "./espacios-lista.ts";

const ARCHIVO_ACCESOS = join(homedir(), ".organizacion-agentica", "accesos.json");
const clave = (carpeta: string) => resolve(carpeta).toLowerCase();

export type Accesos = Record<string, number>;

export function leerAccesos(): Accesos {
	try {
		const datos = JSON.parse(readFileSync(ARCHIVO_ACCESOS, "utf8")) as Record<string, unknown>;
		return Object.fromEntries(Object.entries(datos).filter((e): e is [string, number] => typeof e[1] === "number"));
	} catch {
		return {};
	}
}

export const ultimoAcceso = (accesos: Accesos, p: { carpeta: string; creado: number }): number => accesos[clave(p.carpeta)] ?? p.creado;

export function anotarAcceso(carpeta: string, ahora = Date.now()): void {
	mkdirSync(dirname(ARCHIVO_ACCESOS), { recursive: true });
	const aparte = `${ARCHIVO_ACCESOS}.${process.pid}.tmp`;
	writeFileSync(aparte, JSON.stringify({ ...leerAccesos(), [clave(carpeta)]: ahora }, null, 2), "utf8");
	renameSync(aparte, ARCHIVO_ACCESOS);
}

export function abrirEnLaLista(carpeta: string): void {
	anotarAcceso(carpeta);
	if (vistaDeProyectos().ocultos.some((r) => clave(r) === clave(carpeta))) ocultarProyecto(carpeta, false);
}
