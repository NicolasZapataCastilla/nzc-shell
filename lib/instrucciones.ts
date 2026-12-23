import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { esParteComun, PLANTILLA_COMUN } from "./comun.ts";

export const PLANTILLA_PARTE = fileURLToPath(new URL("../config/plantillas/parte/", import.meta.url));
export const PLANTILLA_TRABAJO = fileURLToPath(new URL("../config/plantillas/trabajo/", import.meta.url));
const ARCHIVOS = ["AGENTS.md"];
const EXISTENTES = ["AGENTS.override.md", "AGENTS.md", "AGENTS.MD", "CLAUDE.md", "CLAUDE.MD"];

export const tieneInstrucciones = (carpeta: string) => EXISTENTES.some((n) => existsSync(join(carpeta, n)));

export function crearInstrucciones(carpeta: string, plantilla: string, valores: Record<string, string>): boolean {
	if (tieneInstrucciones(carpeta)) return false;
	for (const nombre of ARCHIVOS) {
		const origen = join(plantilla, nombre.replace(/\.md$/, ".plantilla.md"));
		const texto = readFileSync(origen, "utf8").replace(/\r\n/g, "\n").replace(/\{\{(\w+)\}\}/g, (m, k: string) => valores[k] ?? m);
		writeFileSync(join(carpeta, nombre), texto, "utf8");
	}
	return true;
}

const plantillaDe = (carpeta: string, valores: Record<string, string>) =>
	readFileSync(join(carpeta, "AGENTS.plantilla.md"), "utf8").replace(/\r\n/g, "\n").replace(/\{\{(\w+)\}\}/g, (m, k: string) => valores[k] ?? m).split("\n");

export function instruccionesDeTrabajoAParte(carpeta: string, parte: string, lugar: string): boolean {
	const ruta = join(carpeta, "AGENTS.md");
	if (!existsSync(ruta)) return false;
	const texto = readFileSync(ruta, "utf8");
	const antes = plantillaDe(PLANTILLA_TRABAJO, { lugar });
	const despues = plantillaDe(PLANTILLA_PARTE, { parte, lugar });
	const cambios = new Map(antes.map((l, i) => [l, despues[i] ?? l] as const).filter(([a, b]) => a.trim() && a !== b));
	const nuevo = texto.split("\n").map((l) => (l.endsWith("\r") ? `${cambios.get(l.slice(0, -1)) ?? l.slice(0, -1)}\r` : (cambios.get(l) ?? l))).join("\n");
	if (nuevo === texto) return false;
	writeFileSync(ruta, nuevo, "utf8");
	return true;
}

function losTuvo(parte: string): boolean {
	try {
		return execFileSync("git", ["-C", parte, "log", "--all", "--oneline", "-1", "--", ...ARCHIVOS], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], windowsHide: true }).trim() !== "";
	} catch {
		return true;
	}
}

export function asegurarInstrucciones(base: string, nombre: string): string[] {
	const creadas: string[] = [];
	let hijas: string[] = [];
	try {
		hijas = readdirSync(base).filter((n) => !n.startsWith(".") && statSync(join(base, n)).isDirectory());
	} catch {
		return creadas;
	}
	for (const hija of hijas) {
		const parte = join(base, hija);
		if (!existsSync(join(parte, ".git")) || tieneInstrucciones(parte) || losTuvo(parte)) continue;
		const comun = esParteComun(hija);
		const hecho = comun ? crearInstrucciones(parte, PLANTILLA_COMUN, { proyecto: nombre }) : crearInstrucciones(parte, PLANTILLA_PARTE, { parte: hija, lugar: nombre });
		if (hecho) creadas.push(parte);
	}
	return creadas;
}
