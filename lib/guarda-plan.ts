import { execFileSync } from "node:child_process";
import { relative, resolve, sep } from "node:path";
import { esComprobacion } from "./etapa.ts";
import { soloLectura } from "./guardia.ts";
import { esPlantilla, leerNota, type Nota, notasEnProceso, rutaNota, seccion } from "../memoriam/pi/estado/nota.ts";

const PREFIJO_RAMA = "proposito-";

function ramaActual(cwd: string): string {
	try {
		return execFileSync("git", ["branch", "--show-current"], { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], windowsHide: true, timeout: 5000 }).trim();
	} catch {
		return "";
	}
}

export const esRamaDePropositos = (cwd: string) => resolve(cwd).split(sep).includes("worktrees") || ramaActual(cwd).startsWith(PREFIJO_RAMA);

export const exigePlan = (nivel: string | undefined, enRama: boolean) => nivel === "irreversible" || (nivel === "caro" && enRama);

export function faltasDelPlan(nota: Nota): string[] {
	const faltas: string[] = [];
	const intencion = (seccion(nota.cuerpo, "Intención") ?? "").trim();
	const alcance = (seccion(nota.cuerpo, "Alcance") ?? "").trim();
	const lista = (seccion(nota.cuerpo, "Lista") ?? "").trim();
	if (!intencion || esPlantilla("Intención", intencion) || !/["“«]/.test(intencion)) faltas.push("Intención: the person's request word for word, in quotes");
	if (!intencion || esPlantilla("Intención", intencion) || !/^(?:[^\S\r\n]|[*_>#-])*(resumen|summary)(?:[^\S\r\n]+(?:corto|breve|short))?(?:[^\S\r\n]|[*_])*(?::|$)/im.test(intencion))
		faltas.push('Intención: a short summary for the person, on a line that starts with "Resumen:" (at most three sentences in their own plain words: what changes for them, what stays the same and how they will know it worked)');
	if (!intencion || esPlantilla("Intención", intencion) || !/objetivo|objective/i.test(intencion)) faltas.push("Intención: the objective (what the user will be able to do, against an agreed reference)");
	if (!alcance || esPlantilla("Alcance", alcance) || !/fuera de alcance|out of scope/i.test(alcance)) faltas.push("Alcance: what is respected and an explicit out of scope (\"Fuera de alcance: …\")");
	const tareas = lista.split("\n").filter((l) => /^- \[[ xX]\]/.test(l.trim()));
	if (!tareas.length) faltas.push("Lista: the tasks, one per line (\"- [ ] 1. …\")");
	else if (tareas.some((t) => !/prueba|proof|test/i.test(t))) faltas.push("Lista: each task with what proves it is done (\"… Prueba: …\")");
	return faltas;
}

export function raizDeTrabajo(cwd: string): string | undefined {
	try {
		return execFileSync("git", ["rev-parse", "--show-toplevel"], { cwd, encoding: "utf8", windowsHide: true, stdio: ["ignore", "pipe", "ignore"], timeout: 5000 }).trim() || undefined;
	} catch {
		return undefined;
	}
}

export function planDe(raiz: string): { nota: Nota; faltas: string[] } | undefined {
	const notas = notasEnProceso(raiz).map((nota) => ({ nota, faltas: faltasDelPlan(nota) }));
	return notas.sort((a, b) => a.faltas.length - b.faltas.length)[0];
}

export function cambiaArchivos(herramienta: string, entrada: unknown): boolean {
	if (herramienta === "write" || herramienta === "edit") return true;
	if (herramienta !== "bash") return false;
	const comando = (entrada as { command?: unknown })?.command;
	return typeof comando === "string" && !soloLectura(comando) && !esComprobacion(comando);
}

export function esLaNota(herramienta: string, entrada: unknown, cwd: string): boolean {
	if (herramienta !== "write" && herramienta !== "edit") return false;
	const ruta = (entrada as { path?: unknown })?.path;
	if (typeof ruta !== "string") return false;
	const rel = relative(resolve(cwd), resolve(cwd, ruta)).replace(/\\/g, "/");
	return /(^|\/)\.memoriam\/propositos\/[^/]+\/nota\.md$/.test(rel);
}

export type Cierre = "cerrar el propósito" | "pedir la unión";

const hablaDeUnir = (texto: string) => /\b(uni[óo]n|unir|unirla|unirlo|unid[oa]s?|merge(ar|ad[oa])?)\b/i.test(texto);

export function tareasSinMarcar(lista: string, alUnir = false): string[] {
	return lista
		.split("\n")
		.map((l) => /^\s*- \[ \]\s*(.*)$/.exec(l)?.[1]?.trim())
		.filter((t): t is string => t !== undefined && !(alUnir && hablaDeUnir(t)))
		.map((t) => /^(\d+[a-z]?)[.)]\s/i.exec(t)?.[1] ?? t.slice(0, 60));
}

export function frenoDelCierre(op: Cierre, carpeta: string, id: string): string | undefined {
	const raiz = raizDeTrabajo(carpeta);
	if (!raiz) return undefined;
	const ruta = rutaNota(raiz, id);
	const lista = listaDe(ruta);
	if (!lista) return undefined;
	const faltan = tareasSinMarcar(lista, op === "pedir la unión");
	if (!faltan.length) return undefined;
	const nombre = op === "pedir la unión" ? "asking for the merge" : "closing the purpose";
	const donde = relative(raiz, ruta).replace(/\\/g, "/");
	return `[ODD] Blocked: ${nombre} with unchecked tasks in the Lista of ${donde}: ${faltan.join(", ")}. Finish each one and mark it [x] when its proof is seen. If the person agrees to leave some out, move them from the Lista to "## Siguiente paso" (when the purpose closes they stay as "Quedó abierto") and note that decision in Evidencia. Then retry.`;
}

export const listaDe = (ruta: string) => seccion(leerNota(ruta)?.cuerpo ?? "", "Lista") ?? "";

export function cuentaDeLaLista(lista: string): { tareas: number; sinMarcar: number } {
	const tareas = lista.split("\n").filter((l) => /^\s*- \[[ xX]\]/.test(l)).length;
	return { tareas, sinMarcar: tareasSinMarcar(lista).length };
}

export function avisoDeListaCompleta(c: { nota: string; nivel: string; pideRevision: boolean; enRama: boolean }): string {
	const revision = c.pideRevision
		? `The fixed consequence level is ${c.nivel}, so first run the verifier on the whole change (delegar with motivo "verificar" and puesto "verificador") and fix grave findings with their permanent test. `
		: "";
	const cierre = c.enRama ? "ask for the merge with proyectos (accion pedir_union)" : "mark the purpose done with proyectos (accion estado, estado culminado)";
	return `[ODD] Every task in the Lista of ${c.nota} is checked. ${revision}Then close with the truth: write in "## Siguiente paso" what is left open, if anything, and ${cierre}, with resultado in plain words: what was verified and what could not be.`;
}

export function motivoDelFreno(nivel: string, plan: { nota: Nota; faltas: string[] } | undefined, raiz: string): string {
	const donde = plan ? relative(raiz, plan.nota.ruta).replace(/\\/g, "/") : ".memoriam/propositos/<id>/nota.md";
	const que = plan ? `Missing in ${donde}: ${plan.faltas.join("; ")}.` : `There is no status note in progress. Create ${donde} with front matter "---\\nestado: en proceso\\n---", a "# <title>" and the sections "## Intención", "## Alcance", "## Lista", "## Evidencia" and "## Siguiente paso".`;
	return `[ODD] Blocked: the fixed consequence level of this work is ${nivel}, so its plan must be in the status note before more changes. ${que} Writing the note itself is allowed; reading and running checks are too. Then retry this change.`;
}
