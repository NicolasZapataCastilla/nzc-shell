import { execFileSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { borrar } from "./borrar.ts";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { leerContrato } from "./contrato.ts";
import type { Destino } from "./equipo.ts";

export type Recibo = { arbol: string; nivel: string; veredicto: "pass" | "pass with concerns"; cuando: number; destino?: Destino };
export type Operacion = "guardar" | "subir" | "unir" | "pedir la unión" | "cerrar el propósito";

export function arbolDe(cwd: string): string | undefined {
	const temporal = mkdtempSync(join(tmpdir(), "nzc-recibo-"));
	const env = { ...process.env, GIT_INDEX_FILE: join(temporal, "index") };
	const git = (args: string[]) => execFileSync("git", args, { cwd, env, encoding: "utf8", windowsHide: true, stdio: ["ignore", "pipe", "ignore"], timeout: 20000 }).trim();
	try {
		try {
			git(["read-tree", "HEAD"]);
		} catch {
		}
		git(["add", "-A", "."]);
		git(["rm", "-r", "-q", "--cached", "--ignore-unmatch", ".memoriam"]);
		return git(["write-tree"]) || undefined;
	} catch {
		return undefined;
	} finally {
		borrar(temporal, { carpeta: true });
	}
}

export function veredictoQueAprueba(informe: string): Recibo["veredicto"] | undefined {
	if (leerContrato(informe)?.estado !== "done") return undefined;
	const m = /verdict\W{0,4}(pass with concerns|pass|fail)\b/i.exec(informe);
	const v = m?.[1]?.toLowerCase();
	return v === "pass" || v === "pass with concerns" ? v : undefined;
}

export function operacionDe(herramienta: string, entrada: unknown): Operacion | undefined {
	const accion = (entrada as { accion?: unknown; estado?: unknown })?.accion;
	if (herramienta === "proyectos" && accion === "pedir_union") return "pedir la unión";
	if (herramienta === "proyectos" && accion === "estado" && (entrada as { estado?: unknown }).estado === "culminado") return "cerrar el propósito";
	if (herramienta !== "bash") return undefined;
	const comando = (entrada as { command?: unknown })?.command;
	if (typeof comando !== "string") return undefined;
	const git = comando.split(/&&|\|\||;|\|/).map((s) => s.trim()).filter((s) => /^git(\s|$)/.test(s));
	const sub = (nombre: string) => new RegExp(`^git\\s+((-[Cc]\\s+\\S+|-\\S+)\\s+)*${nombre}(\\s|$)`);
	if (git.some((s) => sub("merge").test(s))) return "unir";
	if (git.some((s) => sub("push").test(s))) return "subir";
	if (git.some((s) => sub("commit").test(s))) return "guardar";
	return undefined;
}

export function pideRecibo(nivel: string | undefined, op: Operacion): boolean {
	return (nivel === "caro" || nivel === "irreversible") && op !== "guardar";
}

export function frenoDelRecibo(nivel: string, op: Operacion, recibo: Recibo | undefined, arbolAhora: string | undefined): string | undefined {
	if (nivel === "irreversible" && op === "unir") {
		return "[ODD] Blocked: this work is irreversible, so merging is the person's decision. Ask the person, or in a purpose branch use proyectos with pedir_union; do not merge yourself.";
	}
	const pideCompleta = op === "subir" || nivel === "irreversible";
	const cubre = !!recibo && !!arbolAhora && recibo.arbol === arbolAhora;
	if (cubre && !(pideCompleta && recibo.destino === "local")) return undefined;
	const nombre = { guardar: "committing", subir: "pushing", unir: "merging", "pedir la unión": "asking for the merge", "cerrar el propósito": "closing the purpose" }[op];
	const por = cubre ? "The approved review was for local work, without the full security review." : recibo ? "The files changed after the last approved review, so that receipt no longer covers them." : "There is no approved review of these changes yet.";
	return `[ODD] Blocked: the fixed consequence level of this work is ${nivel}, so ${nombre} needs a review of exactly the current changes. ${por} Run the verifier (delegar with motivo "verificar" and puesto "verificador"${pideCompleta ? ', destino "sale" for the full security review' : ""}); when it passes, the receipt is taken automatically and you can retry. Fix grave findings first.`;
}
