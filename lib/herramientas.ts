import { existsSync, readFileSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { esCarpetaDeProyecto } from "../memoriam/pi/capa/memoria.ts";

export type Lugar = "proyecto" | "nzc-shell" | "otra";
export type Reparto = { siempre: string[]; lugares: Partial<Record<Lugar, string[]>>; modoPlan: string[] };

const PAQUETE = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const ARCHIVO = join(PAQUETE, "config", "herramientas.json");

export const enEspanol = (palabras: string, descripcion: string) => `${descripcion} (${palabras})`;

export const NOMBRE_LUGAR: Record<Lugar, string> = {
	proyecto: "carpeta de un proyecto",
	"nzc-shell": "nzc-shell",
	otra: "otra carpeta",
};

const mismaRuta = (a: string, b: string) => resolve(a).toLowerCase() === resolve(b).toLowerCase();
const dentroDe = (base: string, ruta: string) => {
	const b = resolve(base).toLowerCase().replace(/[\\/]+$/, "");
	const r = resolve(ruta).toLowerCase();
	return r === b || r.startsWith(`${b}\\`) || r.startsWith(`${b}/`);
};

export function repositorioDe(cwd: string): string | undefined {
	let actual = resolve(cwd);
	for (let i = 0; i < 30; i++) {
		const git = join(actual, ".git");
		if (existsSync(git)) {
			try {
				if (statSync(git).isDirectory()) return actual;
				const destino = /^gitdir:\s*(.+)$/m.exec(readFileSync(git, "utf8"))?.[1]?.trim();
				const origen = destino ? /^(.*)[\\/]\.git[\\/]worktrees[\\/][^\\/]+[\\/]?$/.exec(destino)?.[1] : undefined;
				return origen ? resolve(actual, origen) : actual;
			} catch {
				return actual;
			}
		}
		const arriba = dirname(actual);
		if (arriba === actual) return undefined;
		actual = arriba;
	}
	return undefined;
}

function tieneProyecto(cwd: string): boolean {
	let actual = resolve(cwd);
	for (let i = 0; i < 8; i++) {
		if (esCarpetaDeProyecto(actual)) return true;
		const arriba = dirname(actual);
		if (arriba === actual) return false;
		actual = arriba;
	}
	return false;
}

export function lugarDe(cwd: string, entorno = { paquete: PAQUETE }): Lugar {
	if (tieneProyecto(cwd)) return "proyecto";
	if (dentroDe(entorno.paquete, cwd)) return "nzc-shell";
	const repo = repositorioDe(cwd);
	if (repo && mismaRuta(repo, entorno.paquete)) return "nzc-shell";
	return "otra";
}

export function leerReparto(archivo = ARCHIVO): Reparto | undefined {
	try {
		const r = JSON.parse(readFileSync(archivo, "utf8").replace(/^﻿/, "")) as Partial<Reparto>;
		const lista = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);
		if (!Array.isArray(r.siempre)) return undefined;
		const lugares: Reparto["lugares"] = {};
		for (const [k, v] of Object.entries(r.lugares ?? {})) lugares[k as Lugar] = lista(v);
		return { siempre: lista(r.siempre), lugares, modoPlan: lista(r.modoPlan) };
	} catch {
		return undefined;
	}
}

export type Registrada = { name: string; exposure?: string; sourceInfo?: { path?: string } };

export function propiasRegistradas(registradas: Registrada[], paquete = PAQUETE): string[] {
	const extensiones = join(paquete, "extensions");
	return registradas.filter((h) => h.exposure === "deferred" && !!h.sourceInfo?.path && dentroDe(extensiones, h.sourceInfo.path)).map((h) => h.name);
}

export function juegoDe(reparto: Reparto, lugar: Lugar, enPlan: boolean): string[] {
	return [...new Set([...reparto.siempre, ...(reparto.lugares[lugar] ?? []), ...(enPlan ? reparto.modoPlan : [])])];
}

export function activasCon(activas: string[], diferidas: Set<string>, juego: string[], existentes: Set<string>, nueva: boolean): string[] {
	const base = nueva ? activas.filter((n) => !diferidas.has(n) || juego.includes(n)) : activas;
	return [...new Set([...base, ...juego.filter((n) => existentes.has(n))])];
}
