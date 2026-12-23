import { execFileSync } from "node:child_process";
import { TIPOS } from "../config/git-hooks/revisar-mensaje.mjs";

const CON_TIPO = new RegExp(String.raw`^\s*(${TIPOS.join("|")})(\([^()\s]+\))?(!)?\s*:\s*(.+)$`, "i");

export function esRepoDeProducto(raiz: string): boolean {
	try {
		return execFileSync("git", ["config", "--local", "--get", "nzc.terminosInternos"], { cwd: raiz, encoding: "utf8", windowsHide: true, stdio: ["ignore", "pipe", "ignore"] }).trim() !== "";
	} catch {
		return false;
	}
}

export function separarTipo(texto: string): { tipo: string; descripcion: string } | undefined {
	const m = CON_TIPO.exec(texto);
	if (!m) return undefined;
	return { tipo: `${m[1]!.toLowerCase()}${m[2] ?? ""}${m[3] ?? ""}`, descripcion: m[4]!.trim() };
}

export function tipoSinIA(rutas: string[]): string {
	if (rutas.length && rutas.every((r) => /\.md$/i.test(r))) return "docs";
	if (rutas.length && rutas.every((r) => /(^|\/)test\//.test(r) || /\.test\.[cm]?[jt]s$/i.test(r))) return "test";
	return "chore";
}

export const conTipo = (tipo: string, descripcion: string): string =>
	`${tipo}: ${/^[A-ZÁÉÍÓÚÑ][a-záéíóúñü]/.test(descripcion) ? descripcion.charAt(0).toLowerCase() + descripcion.slice(1) : descripcion}`;
