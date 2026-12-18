import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, renameSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { borrarTodo } from "../instalacion/borrar.mjs";

export const HERRAMIENTAS = [
	{
		nombre: "fd",
		version: "10.5.2",
		programa: "fd.exe",
		ruta: "/sharkdp/fd/releases/download/v10.5.2/fd-v10.5.2-x86_64-pc-windows-msvc.zip",
		sha256: "7edac75ef96b7e9a01ebb251a21ee86ea365a09adcfb865f1ec3346a906153b6",
	},
	{
		nombre: "ripgrep",
		version: "15.2.0",
		programa: "rg.exe",
		ruta: "/BurntSushi/ripgrep/releases/download/15.2.0/ripgrep-15.2.0-x86_64-pc-windows-msvc.zip",
		sha256: "71b2fef860abe467217a538ff31de02f5258807c0129f771846f87bd029aafc5",
	},
];

const ESPERA_MS = 5 * 60 * 1000;

const tarDeWindows = () => {
	const sistema = process.env.SystemRoot ? join(process.env.SystemRoot, "System32", "tar.exe") : "";
	return sistema && existsSync(sistema) ? sistema : "tar.exe";
};

function buscar(carpeta, archivo) {
	for (const e of readdirSync(carpeta, { withFileTypes: true })) {
		const ruta = join(carpeta, e.name);
		if (e.isFile() && e.name.toLowerCase() === archivo.toLowerCase()) return ruta;
		if (e.isDirectory()) {
			const hallado = buscar(ruta, archivo);
			if (hallado) return hallado;
		}
	}
	return undefined;
}

async function bajarUna(h, bin, base, tar) {
	const destino = join(bin, h.programa);
	if (existsSync(destino)) return { ok: true, mensaje: `${h.nombre}: ya está` };
	let datos;
	try {
		const r = await fetch(`${base}${h.ruta}`, { redirect: "follow", signal: AbortSignal.timeout(ESPERA_MS) });
		if (!r.ok) throw new Error(`HTTP ${r.status}`);
		datos = Buffer.from(await r.arrayBuffer());
	} catch {
		return { ok: false, mensaje: `${h.nombre}: no se pudo bajar (sin internet)` };
	}
	const huella = createHash("sha256").update(datos).digest("hex");
	if (huella !== h.sha256) return { ok: false, mensaje: `${h.nombre}: la huella no coincide (${huella}), no se usa` };
	const temporal = join(bin, `.bajando-${h.nombre}-${process.pid}`);
	try {
		mkdirSync(temporal, { recursive: true });
		const zip = join(temporal, "herramienta.zip");
		writeFileSync(zip, datos);
		const r = spawnSync(tar, ["-xf", zip, "-C", temporal], { encoding: "utf8", windowsHide: true });
		const programa = r.status === 0 ? buscar(temporal, h.programa) : undefined;
		if (!programa) return { ok: false, mensaje: `${h.nombre}: no se pudo descomprimir` };
		renameSync(programa, destino);
		return { ok: true, mensaje: `${h.nombre} ${h.version}, huella comprobada` };
	} finally {
		borrarTodo(temporal);
	}
}

export async function bajarHerramientas(carpetaPi, { base = "https://github.com", herramientas = HERRAMIENTAS, tar = tarDeWindows() } = {}) {
	if (process.platform !== "win32" || process.arch !== "x64") return { ok: false, mensaje: "solo para Windows de 64 bits; Pi las baja solo" };
	const bin = join(carpetaPi, "bin");
	mkdirSync(bin, { recursive: true });
	const resultados = [];
	for (const h of herramientas) resultados.push(await bajarUna(h, bin, base, tar));
	return { ok: resultados.every((r) => r.ok), mensaje: resultados.map((r) => r.mensaje).join("; ") };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
	const carpeta = process.argv[2];
	if (!carpeta) {
		console.log("Falta la carpeta de Pi de nzc-shell.");
		process.exit(1);
	}
	const { ok, mensaje } = await bajarHerramientas(carpeta);
	console.log(mensaje);
	process.exitCode = ok ? 0 : 1;
}
