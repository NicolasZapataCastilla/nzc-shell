import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { patronExacto } from "./proteger.ts";
import { sumarAlGitignore } from "./puntos.ts";

const ejecutar = promisify(execFile);

export const UMBRAL_SIN_SEGUIMIENTO = 1000;
export const MINIMO_POR_CARPETA = 100;
const NO_PREGUNTAR = "nzc.avisoSinSeguimiento";

export type CarpetaSinSeguimiento = { relativa: string; archivos: number };
export type SinSeguimiento = { total: number; carpetas: CarpetaSinSeguimiento[] };

async function git(raiz: string, args: string[]): Promise<string> {
	const { stdout } = await ejecutar("git", ["--no-optional-locks", ...args], { cwd: raiz, windowsHide: true, maxBuffer: 256 * 1024 * 1024 });
	return stdout;
}

export async function sinSeguimiento(raiz: string): Promise<SinSeguimiento> {
	const estado = await git(raiz, ["status", "--porcelain=v1", "-z", "--untracked-files=normal"]);
	const nuevos = estado.split("\0").filter((p) => p.startsWith("?? ")).map((p) => p.slice(3));
	const carpetas = nuevos.filter((n) => n.endsWith("/"));
	if (!carpetas.length) return { total: nuevos.length, carpetas: [] };
	const archivos = (await git(raiz, ["ls-files", "--others", "--exclude-standard", "-z"])).split("\0").filter(Boolean);
	const cuenta = new Map<string, number>(carpetas.map((c) => [c, 0]));
	for (const a of archivos) {
		const c = carpetas.find((x) => a.startsWith(x));
		if (c) cuenta.set(c, (cuenta.get(c) ?? 0) + 1);
	}
	const grandes = [...cuenta].filter(([, n]) => n >= MINIMO_POR_CARPETA).map(([relativa, n]) => ({ relativa, archivos: n }));
	return { total: archivos.length, carpetas: grandes.sort((a, b) => b.archivos - a.archivos || a.relativa.localeCompare(b.relativa)) };
}

export function hayQueAvisar(r: SinSeguimiento): boolean {
	return r.total >= UMBRAL_SIN_SEGUIMIENTO && r.carpetas.length > 0;
}

export function dejarFuera(raiz: string, relativas: string[], fecha = new Date()): boolean {
	const dos = (n: number) => String(n).padStart(2, "0");
	const hoy = `${dos(fecha.getDate())}/${dos(fecha.getMonth() + 1)}/${fecha.getFullYear()}`;
	return sumarAlGitignore(raiz, relativas.map(patronExacto), `Fuera de Git a pedido (${hoy}): carpetas con muchos archivos nuevos`);
}

export async function noPreguntar(raiz: string): Promise<boolean> {
	try {
		return (await git(raiz, ["config", "--local", "--get", NO_PREGUNTAR])).trim() === "no";
	} catch {
		return false;
	}
}

export async function recordarNoPreguntar(raiz: string): Promise<void> {
	await git(raiz, ["config", "--local", NO_PREGUNTAR, "no"]);
}
