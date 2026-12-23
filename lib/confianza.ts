import { existsSync } from "node:fs";
import { basename, dirname, join, resolve, sep } from "node:path";
import { carpetasDeSkillsDeClaude } from "./skills-de-claude.ts";

const PROTEGIDOS: [string, string][] = [
	[".pi/settings.json", "ajustes propios"],
	[".pi/mcp.json", "conexiones MCP"],
	[".pi/extensions", "extensiones (código que se ejecuta)"],
	[".pi/skills", "skills"],
	[".pi/prompts", "plantillas de pedidos"],
	[".pi/themes", "temas de color"],
	[".pi/SYSTEM.md", "instrucciones que reemplazan las del sistema"],
	[".pi/APPEND_SYSTEM.md", "instrucciones que se suman a las del sistema"],
];

export function queTrae(carpeta: string): string[] {
	const cosas = PROTEGIDOS.filter(([ruta]) => existsSync(join(carpeta, ruta))).map(([, que]) => que);
	for (let dir = resolve(carpeta); ; dir = dirname(dir)) {
		if (existsSync(join(dir, ".agents", "skills"))) {
			cosas.push(dir === resolve(carpeta) ? "skills en .agents" : `skills en .agents de ${dir}`);
			break;
		}
		if (dirname(dir) === dir) break;
	}
	if (carpetasDeSkillsDeClaude(carpeta).length) cosas.push("skills de Claude Code en .claude");
	return cosas;
}

export function reglasDe(carpeta: string): string[] {
	const halladas: string[] = [];
	for (let dir = resolve(carpeta); ; dir = dirname(dir)) {
		for (const nombre of ["AGENTS.override.md", "AGENTS.md", "CLAUDE.md"]) if (existsSync(join(dir, nombre))) halladas.push(join(dir, nombre));
		if (dirname(dir) === dir) break;
	}
	return halladas;
}

export function reglasParaAvisar(carpeta: string, proyecto?: string): string[] {
	if (!proyecto) return reglasDe(carpeta);
	const dentro = (resolve(proyecto) + sep).toLowerCase();
	return reglasDe(carpeta).filter((r) => !resolve(r).toLowerCase().startsWith(dentro));
}

export function avisoDeReglas(reglas: string[]): string | undefined {
	const nombres = [...new Set(reglas.map((r) => basename(r)))];
	if (!nombres.length) return undefined;
	const lista = nombres.length === 1 ? nombres[0] : `${nombres.slice(0, -1).join(", ")} y ${nombres.at(-1)}`;
	return `Esta carpeta trae instrucciones para la IA: ${lista}.`;
}
