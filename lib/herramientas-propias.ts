import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { redactSecrets } from "../memoriam/pi/private-redaction.js";

export const USOS_PARA_MCP = 10;
export const INDICE = "INDICE.md";
export const USOS = "usos.json";

export type Lenguaje = "node" | "python" | "powershell" | "bash";
const EXTENSION: Record<Lenguaje, string> = { node: "mjs", python: "py", powershell: "ps1", bash: "sh" };
const INTERPRETE: Record<Lenguaje, string> = { node: "node", python: "python", powershell: "powershell -NoProfile -ExecutionPolicy Bypass -File", bash: "bash" };

export type Propia = { nombre: string; descripcion: string; lenguaje: Lenguaje; script: string; uso: string };
export type Usos = Record<string, { veces: number; ultima: string; mcpSugerido?: boolean }>;

export const nombreValido = (n: string) => /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(n) && n.length >= 2 && n.length <= 40;

const tieneClave = (texto: string) => redactSecrets(texto) !== texto;

export function comoSeCorre(carpeta: string, nombre: string, lenguaje: Lenguaje): { archivo: string; comando: string } {
	const archivo = join(carpeta, nombre, `${nombre}.${EXTENSION[lenguaje]}`);
	return { archivo, comando: `${INTERPRETE[lenguaje]} "${archivo.replace(/\\/g, "/")}"` };
}

export function guardarPropia(carpeta: string, h: Propia, reemplazar = false): string | undefined {
	if (!nombreValido(h.nombre)) return `"${h.nombre}" is not a valid name: lowercase letters, numbers and single hyphens, 2 to 40 characters.`;
	if (!EXTENSION[h.lenguaje]) return `Unknown language "${h.lenguaje}": use node, python, powershell or bash.`;
	if (!h.script.trim() || !h.descripcion.trim() || !h.uso.trim()) return "guardar needs descripcion, script and uso.";
	if (tieneClave(h.script)) return "The script seems to contain a key or password. Read it from an environment variable or the connection's .env instead, and save it again.";
	const dir = join(carpeta, h.nombre);
	if (existsSync(dir) && !reemplazar) return `The tool ${h.nombre} already exists. Use it, or replace it only if the person asked to.`;
	mkdirSync(dir, { recursive: true });
	const { archivo, comando } = comoSeCorre(carpeta, h.nombre, h.lenguaje);
	writeFileSync(archivo, h.script.endsWith("\n") ? h.script : `${h.script}\n`, "utf8");
	writeFileSync(join(dir, "README.md"), `# ${h.nombre}\n\n${h.descripcion.trim()}\n\n## Cómo se corre\n\n\`\`\`\n${comando}\n\`\`\`\n\n${h.uso.trim()}\n`, "utf8");
	escribirIndice(carpeta);
	return undefined;
}

export function leerUsos(carpeta: string): Usos {
	try {
		return JSON.parse(readFileSync(join(carpeta, USOS), "utf8")) as Usos;
	} catch {
		return {};
	}
}

export function propias(carpeta: string): { nombre: string; descripcion: string; comando: string; veces: number }[] {
	if (!existsSync(carpeta)) return [];
	const usos = leerUsos(carpeta);
	const r: { nombre: string; descripcion: string; comando: string; veces: number }[] = [];
	for (const d of readdirSync(carpeta, { withFileTypes: true })) {
		if (!d.isDirectory()) continue;
		try {
			const readme = readFileSync(join(carpeta, d.name, "README.md"), "utf8");
			const descripcion = readme.split("\n").find((l, i) => i > 0 && l.trim() && !l.startsWith("#"))?.trim() ?? "";
			const comando = /```\n(.+)\n```/.exec(readme)?.[1] ?? "";
			r.push({ nombre: d.name, descripcion, comando, veces: usos[d.name]?.veces ?? 0 });
		} catch {
		}
	}
	return r.sort((a, b) => a.nombre.localeCompare(b.nombre));
}

export function escribirIndice(carpeta: string): void {
	const lista = propias(carpeta);
	const filas = lista.map((h) => `| ${h.nombre} | ${h.descripcion.replace(/\|/g, "/")} | \`${h.comando}\` | ${h.veces} |`);
	writeFileSync(join(carpeta, INDICE), `# Herramientas propias\n\nCada una tiene su carpeta con el script y su README.md.\n\n| Herramienta | Qué hace | Cómo se corre | Usos |\n| :--- | :--- | :--- | ---: |\n${filas.join("\n")}\n`, "utf8");
}

export function contarUsos(carpeta: string, comando: string, ahora = new Date()): string[] {
	const usadas = propias(carpeta)
		.map((h) => h.nombre)
		.filter((n) => comando.replace(/\\/g, "/").includes(`/herramientas/${n}/`));
	if (!usadas.length) return [];
	const usos = leerUsos(carpeta);
	const llegaron: string[] = [];
	for (const n of usadas) {
		const u = usos[n] ?? { veces: 0, ultima: "" };
		u.veces++;
		u.ultima = ahora.toISOString();
		if (u.veces >= USOS_PARA_MCP && !u.mcpSugerido) {
			u.mcpSugerido = true;
			llegaron.push(n);
		}
		usos[n] = u;
	}
	writeFileSync(join(carpeta, USOS), `${JSON.stringify(usos, null, 2)}\n`, "utf8");
	escribirIndice(carpeta);
	return llegaron;
}

export const lineaDePropias = (nombres: string[]) =>
	nombres.length ? `Your own saved tools (scripts you made before, reuse them instead of rewriting): ${nombres.slice(0, 30).join(", ")}. See how to run each with herramienta_propia listar.` : "";

export const notaMcp = (nombre: string) =>
	`The own tool "${nombre}" has now been run ${USOS_PARA_MCP} times. When you finish the current task, offer the person in one sentence to turn it into an MCP server with the crear-mcp skill (read-only by default, reviewed for security, and only with their approval). If they decline, do not offer it again.`;
