import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const RELATIVA = "config/entorno/agents";
const normal = (t) => t.replace(/\r\n/g, "\n");

function versiones(raiz, nombre) {
	const git = (args) => execFileSync("git", args, { cwd: raiz, encoding: "utf8", windowsHide: true, stdio: ["ignore", "pipe", "ignore"], maxBuffer: 16 * 1024 * 1024 });
	try {
		return git(["log", "--format=%H", "--", `${RELATIVA}/${nombre}`]).split("\n").filter(Boolean).map((h) => {
			try {
				return normal(git(["show", `${h}:${RELATIVA}/${nombre}`]));
			} catch {
				return undefined;
			}
		}).filter((t) => t !== undefined);
	} catch {
		return [];
	}
}

export function actualizarPuestos(carpetaPi, raiz = RAIZ) {
	const origen = join(raiz, RELATIVA);
	const destino = join(carpetaPi, "agents");
	const r = { actualizados: [], propios: [], iguales: [] };
	if (!existsSync(origen) || !existsSync(destino)) return r;
	for (const nombre of readdirSync(origen).filter((n) => n.endsWith(".md"))) {
		const copia = join(destino, nombre);
		if (!existsSync(copia)) continue;
		const actual = normal(readFileSync(join(origen, nombre), "utf8"));
		const instalado = normal(readFileSync(copia, "utf8"));
		if (instalado === actual) r.iguales.push(nombre);
		else if (versiones(raiz, nombre).includes(instalado)) {
			copyFileSync(join(origen, nombre), copia);
			r.actualizados.push(nombre);
		} else r.propios.push(nombre);
	}
	return r;
}

if (process.argv[1] && resolve(process.argv[1]).toLowerCase() === fileURLToPath(import.meta.url).toLowerCase()) {
	const carpetaPi = process.argv[2];
	if (!carpetaPi) {
		console.error("Uso: node config/pi/actualizar-puestos.mjs <carpeta de Pi>");
		process.exit(1);
	}
	const r = actualizarPuestos(carpetaPi);
	const partes = [];
	if (r.actualizados.length) partes.push(`puestos actualizados: ${r.actualizados.join(", ")}`);
	if (r.propios.length) partes.push(`con cambios tuyos, sin tocar: ${r.propios.join(", ")}`);
	console.log(partes.join("; ") || "puestos al día");
}
