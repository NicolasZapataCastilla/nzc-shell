import { execFileSync } from "node:child_process";
import { type Clasificacion, cambiosDeLaCarpeta, clasificar, type Motivo, NIVELES, type Nivel } from "./riesgo.ts";

export type Fijado = { nivel: Nivel; base: string; desde: number; motivos: Motivo[] };
export type Cambio = "nuevo" | "subio" | "igual";

const peso = (n: Nivel) => NIVELES.indexOf(n);

export function guardadoActual(cwd: string): string | undefined {
	try {
		return execFileSync("git", ["rev-parse", "HEAD"], { cwd, encoding: "utf8", windowsHide: true, stdio: ["ignore", "pipe", "ignore"], timeout: 5000 }).trim() || undefined;
	} catch {
		return undefined;
	}
}

export function subir(anterior: Fijado | undefined, c: Clasificacion, base: string, ahora = Date.now()): { fijado: Fijado | undefined; cambio: Cambio } {
	if (!anterior) {
		if (!c.motivos.length) return { fijado: undefined, cambio: "igual" };
		return { fijado: { nivel: c.nivel, base, desde: ahora, motivos: altos(c) }, cambio: "nuevo" };
	}
	if (peso(c.nivel) <= peso(anterior.nivel)) return { fijado: anterior, cambio: "igual" };
	return { fijado: { ...anterior, nivel: c.nivel, motivos: altos(c) }, cambio: "subio" };
}

const altos = (c: Clasificacion) => c.motivos.filter((m) => m.nivel === c.nivel).slice(0, 5);

export function revisarCarpeta(cwd: string, anterior: Fijado | undefined, baseDelInicio?: string, ahora = Date.now()): { fijado: Fijado | undefined; cambio: Cambio } {
	const base = anterior?.base ?? baseDelInicio ?? guardadoActual(cwd) ?? "HEAD";
	return subir(anterior, clasificar(cambiosDeLaCarpeta(cwd, base)), base, ahora);
}

export function avisoParaElAgente(f: Fijado, cambio: Cambio): string {
	const que = cambio === "nuevo" ? "fixed for this work" : "raised for this work";
	const por = f.motivos.map((m) => m.archivo).join(", ");
	return `[ODD] Consequence level ${que}: ${f.nivel} (by: ${por}). It can only go up until this session ends. What it requires: ${QUE_PIDE_EN[f.nivel]}`;
}

export function informeFijado(f: Fijado | undefined, actual: Clasificacion): string {
	if (!f) return "";
	const corto = f.base === "HEAD" ? "the first change" : f.base.slice(0, 7);
	const lineas = [`Fixed level for this work: ${f.nivel} (measured from ${corto}; it never goes down in this session). ${QUE_PIDE_EN[f.nivel]}`];
	if (peso(actual.nivel) < peso(f.nivel)) lineas.push(`The current changes alone would be ${actual.nivel}, but the fixed level is what applies.`);
	return lineas.join("\n");
}

export const QUE_PIDE_EN: Record<Nivel, string> = {
	"casi nada": "Do it and report; review passes silently.",
	molesto: "One check; review passes silently.",
	caro: "If it is large, the plan goes in the status note. Before delivering, check it against the person's request. The independent review runs when a team of models built it, and before pushing, merging or closing.",
	irreversible: "Plan in the status note with its out of scope. Local commits are free; the four lenses with the full security review before pushing, merging or closing, and the person's approval to merge. An irreversible change goes in its own commit.",
};

