import { existsSync, readdirSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";

function tieneSkills(carpeta: string): boolean {
	try {
		return readdirSync(carpeta, { withFileTypes: true }).some((h) => h.isDirectory() && existsSync(join(carpeta, h.name, "SKILL.md")));
	} catch {
		return false;
	}
}

export function carpetasDeSkillsDeClaude(cwd: string, casa = homedir()): string[] {
	const conGit = existsSync(join(resolve(cwd), ".git")) || hayGitArriba(resolve(cwd));
	if (!conGit) {
		const propia = join(resolve(cwd), ".claude", "skills");
		return tieneSkills(propia) && !esPersonal(propia, casa) ? [propia] : [];
	}
	const personales = new Set([casa, homedir()].map((c) => resolve(c, ".claude", "skills").toLowerCase()));
	const halladas: string[] = [];
	for (let dir = resolve(cwd); ; dir = dirname(dir)) {
		const skills = join(dir, ".claude", "skills");
		if (!personales.has(skills.toLowerCase()) && tieneSkills(skills)) halladas.push(skills);
		if (dirname(dir) === dir || existsSync(join(dir, ".git"))) break;
	}
	return halladas;
}

function hayGitArriba(dir: string): boolean {
	for (let d = dir; ; d = dirname(d)) {
		if (existsSync(join(d, ".git"))) return true;
		if (dirname(d) === d) return false;
	}
}

function esPersonal(skills: string, casa: string): boolean {
	return [casa, homedir()].some((c) => resolve(c, ".claude", "skills").toLowerCase() === skills.toLowerCase());
}

export type DecisionSkills = "cargar" | "no" | "preguntar";

export function decidirSkillsDeClaude(o: { piPregunto: boolean; confiadaPorPi: boolean; recordado: boolean | null; deEstaSesion: boolean | undefined; conPantalla: boolean }): DecisionSkills {
	if (o.piPregunto) return o.confiadaPorPi ? "cargar" : "no";
	if (o.recordado !== null) return o.recordado ? "cargar" : "no";
	if (o.deEstaSesion !== undefined) return o.deEstaSesion ? "cargar" : "no";
	return o.conPantalla ? "preguntar" : "no";
}
