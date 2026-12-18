import { execFile } from "node:child_process";
import { appendFileSync, closeSync, existsSync, openSync, readFileSync, readSync, statSync } from "node:fs";
import { basename, join } from "node:path";
import { promisify } from "node:util";
import { redactSecrets } from "../memoriam/pi/private-redaction.js";

const ejecutar = promisify(execFile);

export type Riesgo = "clave" | "pesado" | "datos";
export type Hallazgo = { relativa: string; riesgo: Riesgo; motivo: string; bytes: number };

export const LIMITE_PESADO = 50 * 1024 * 1024;
const LIMITE_LECTURA = 2 * 1024 * 1024;

const NOMBRE_CLAVE: RegExp[] = [
	/\.(pem|key|p12|pfx|jks|keystore|kdbx|ppk|gpg|asc|ovpn)$/i,
	/^id_(rsa|dsa|ecdsa|ed25519)$/i,
	/^\.(npmrc|pypirc|netrc|pgpass|git-credentials)$/i,
];
const PALABRA_CLAVE = /(credential|credencial|secret|secreto|password|passwd|contrase|token|apikey|api[_-]key|service[_-]account)/i;
const CODIGO_O_DOCUMENTO = /\.(ts|tsx|js|jsx|mjs|cjs|py|go|rs|java|kt|cs|php|rb|swift|c|cc|cpp|h|hpp|vue|svelte|astro|css|scss|html|md|mdx|pdf|docx|png|jpg|jpeg|svg|webp)$/i;

const EXTENSION_DATOS = /\.(csv|tsv|xlsx|xlsm|xls|ods|sql|db|sqlite|sqlite3|mdb|accdb|dump|bak|parquet)$/i;

function mb(bytes: number): string {
	if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
	return `${(bytes / 1024 / 1024).toFixed(bytes >= 10 * 1024 * 1024 ? 0 : 1)} MB`;
}

function lineaConClave(texto: string): number | undefined {
	const oculto = redactSecrets(texto);
	if (oculto === texto) return undefined;
	const antes = texto.split("\n");
	const despues = oculto.split("\n");
	const i = antes.findIndex((linea, n) => linea !== despues[n]);
	return i + 1;
}

function textoDe(ruta: string, bytes: number): string | undefined {
	const n = Math.min(bytes, LIMITE_LECTURA);
	if (n === 0) return "";
	const buffer = Buffer.alloc(n);
	const fd = openSync(ruta, "r");
	try {
		readSync(fd, buffer, 0, n, 0);
	} finally {
		closeSync(fd);
	}
	if (buffer.subarray(0, Math.min(n, 8000)).includes(0)) return undefined;
	return buffer.toString("utf8");
}

export function revisarArchivo(raiz: string, relativa: string): Hallazgo | undefined {
	const ruta = join(raiz, relativa);
	let bytes = 0;
	try {
		bytes = statSync(ruta).size;
	} catch {
		return undefined;
	}
	const nombre = basename(relativa);
	if (NOMBRE_CLAVE.some((r) => r.test(nombre)) || (PALABRA_CLAVE.test(nombre) && !CODIGO_O_DOCUMENTO.test(nombre))) return { relativa, riesgo: "clave", motivo: "nombre de credenciales", bytes };
	if (bytes <= LIMITE_LECTURA && !EXTENSION_DATOS.test(nombre)) {
		const texto = textoDe(ruta, bytes);
		const linea = texto ? lineaConClave(texto) : undefined;
		if (linea) return { relativa, riesgo: "clave", motivo: `clave en la línea ${linea}`, bytes };
	}
	if (bytes > LIMITE_PESADO) return { relativa, riesgo: "pesado", motivo: mb(bytes), bytes };
	if (EXTENSION_DATOS.test(nombre)) return { relativa, riesgo: "datos", motivo: mb(bytes), bytes };
	return undefined;
}

export async function archivosNuevos(raiz: string): Promise<string[]> {
	const { stdout } = await ejecutar("git", ["-c", "core.quotepath=false", "ls-files", "--others", "--exclude-standard", "-z"], { cwd: raiz, maxBuffer: 64 * 1024 * 1024 });
	return stdout.split("\0").filter(Boolean);
}

export async function revisarNuevos(raiz: string): Promise<Hallazgo[]> {
	const orden: Record<Riesgo, number> = { clave: 0, pesado: 1, datos: 2 };
	return (await archivosNuevos(raiz))
		.map((r) => revisarArchivo(raiz, r))
		.filter((h): h is Hallazgo => !!h)
		.sort((a, b) => orden[a.riesgo] - orden[b.riesgo] || a.relativa.localeCompare(b.relativa));
}

export function patronExacto(relativa: string): string {
	return "/" + relativa.replace(/\\/g, "/").replace(/([[\]*?!#])/g, "\\$1").replace(/ $/, "\\ ");
}

export function anotarFuera(raiz: string, relativas: string[], fecha = new Date()): void {
	if (!relativas.length) return;
	const ruta = join(raiz, ".gitignore");
	const dos = (n: number) => String(n).padStart(2, "0");
	const hoy = `${dos(fecha.getDate())}/${dos(fecha.getMonth() + 1)}/${fecha.getFullYear()}`;
	const previo = existsSync(ruta) ? readFileSync(ruta, "utf8") : "";
	const separador = previo && !previo.endsWith("\n") ? "\n" : "";
	const bloque = [`${previo ? "\n" : ""}# Fuera de Git por la revisión de nzc-shell (${hoy}): claves, archivos pesados o datos`, ...relativas.map(patronExacto), ""].join("\n");
	appendFileSync(ruta, separador + bloque, "utf8");
}
