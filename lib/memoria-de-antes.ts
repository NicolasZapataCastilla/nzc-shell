import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { carpetaDeLaBase } from "../memoriam/pi/capa/memoria.ts";
import { redactSecrets } from "../memoriam/pi/private-redaction.js";

export type NotaDeAntes = { clave: string; titulo: string; texto: string; tipo: string };

const TOPE_DE_NOTA = 12_000;
const TOPE_DE_NOTAS = 300;
const TIPOS: Record<string, string> = { user: "preference", feedback: "preference", project: "decision", reference: "discovery" };

const comoLaNombra = (carpeta: string) => resolve(carpeta).replace(/[^a-zA-Z0-9]/g, "-").toLowerCase();

export function carpetaDeMemoriaDeClaude(carpeta: string, casa = homedir()): string | undefined {
	const madre = join(casa, ".claude", "projects");
	try {
		const nombre = readdirSync(madre).find((n) => n.toLowerCase() === comoLaNombra(carpeta) && existsSync(join(madre, n, "memory")));
		return nombre && join(madre, nombre, "memory");
	} catch {
		return undefined;
	}
}

const claveDe = (nombre: string) => {
	const llana = nombre.toLowerCase().replace(/[^a-z0-9]+/g, "-");
	return `antes/${llana === nombre ? llana : `${llana}-${createHash("sha256").update(nombre).digest("hex").slice(0, 6)}`}`;
};

const sinComillas = (t: string) => t.trim().replace(/^(["'])(.*)\1$/, "$2").replaceAll('\\"', '"');

function leerNota(archivo: string): NotaDeAntes | undefined {
	const crudo = readFileSync(archivo, "utf8").replace(/^\uFEFF/, "").replace(/\r\n/g, "\n");
	const ficha = /^---\n([\s\S]*?)\n---\n?/.exec(crudo);
	const campo = (n: string) => sinComillas(new RegExp(`^\\s*${n}:\\s*(.+)$`, "m").exec(ficha?.[1] ?? "")?.[1] ?? "");
	const cuerpo = crudo.slice(ficha?.[0].length ?? 0).trim();
	const nombre = basename(archivo).replace(/\.md$/i, "");
	const descripcion = campo("description");
	if (!cuerpo && !descripcion) return undefined;
	const titulo = (/^#\s+(.+)$/m.exec(cuerpo)?.[1] ?? descripcion.split(/[:;.]\s/)[0]) || nombre.replace(/[-_]+/g, " ");
	return {
		clave: claveDe(nombre),
		titulo: redactSecrets(titulo.slice(0, 120)),
		texto: redactSecrets([descripcion, cuerpo].filter(Boolean).join("\n\n").slice(0, TOPE_DE_NOTA)),
		tipo: TIPOS[campo("type")] ?? "discovery",
	};
}

export function notasDeAntes(carpeta: string, casa = homedir()): NotaDeAntes[] {
	const memoria = carpetaDeMemoriaDeClaude(carpeta, casa);
	if (!memoria) return [];
	const notas: NotaDeAntes[] = [];
	let nombres: string[] = [];
	try {
		nombres = readdirSync(memoria).sort();
	} catch {
	}
	for (const n of nombres) {
		if (!/\.md$/i.test(n) || n.toUpperCase() === "MEMORY.MD" || notas.length >= TOPE_DE_NOTAS) continue;
		try {
			const nota = statSync(join(memoria, n)).isFile() ? leerNota(join(memoria, n)) : undefined;
			if (nota) notas.push(nota);
		} catch {
		}
	}
	return notas;
}

export const motorEnDisco = () =>
	process.env.MEMORIAM_BIN || resolve(dirname(fileURLToPath(import.meta.url)), "..", "memoriam", "dist", process.platform === "win32" ? "memoriam.exe" : "memoriam");

const guardar = (motor: string, datos: string, proyecto: string, n: NotaDeAntes) =>
	new Promise<boolean>((listo) => {
		const args = ["save", n.titulo, n.texto, "--type", n.tipo, "--project", proyecto, "--topic", n.clave];
		execFile(motor, args, { cwd: datos, windowsHide: true, timeout: 20_000, env: { ...process.env, ENGRAM_DATA_DIR: datos, ENGRAM_CLOUD_AUTOSYNC: "0" } }, (e) => listo(!e));
	});

function nombreEnLaMemoria(parte: string, porDefecto: string): string {
	try {
		const n = (JSON.parse(readFileSync(join(parte, ".engram", "config.json"), "utf8")) as { project_name?: unknown }).project_name;
		return typeof n === "string" && n.trim() ? n.trim() : porDefecto;
	} catch {
		return porDefecto;
	}
}

export async function traerNotas(notas: NotaDeAntes[], alta: { carpetaProyecto: string; parte: string; id: string }, motor = motorEnDisco()): Promise<number> {
	const datos = carpetaDeLaBase(alta.carpetaProyecto);
	const proyecto = nombreEnLaMemoria(alta.parte, alta.id);
	mkdirSync(datos, { recursive: true });
	let bien = 0;
	for (const n of notas) if (await guardar(motor, datos, proyecto, n)) bien++;
	return bien;
}
