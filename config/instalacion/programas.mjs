import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFileSync, createWriteStream, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import { fileURLToPath } from "node:url";
import { bajarPrograma } from "../memoriam/bajar-programa.mjs";
import { bajarHerramientas } from "../pi/bajar-herramientas.mjs";
import { borrarTodo } from "./borrar.mjs";

const RAIZ = resolve(fileURLToPath(new URL("../..", import.meta.url)));
const FICHA = ".nzc-pieza";
const ESPERA_MS = 20 * 60 * 1000;

const huellaDeTexto = (texto) => createHash("sha256").update(texto).digest("hex");

function tarDeWindows() {
	const sistema = process.env.SystemRoot ? join(process.env.SystemRoot, "System32", "tar.exe") : "";
	return sistema && existsSync(sistema) ? sistema : "tar";
}

export function ambienteLimpio(env, carpetaNode) {
	const limpio = {};
	for (const [clave, valor] of Object.entries(env)) {
		const k = clave.toLowerCase();
		if (k === "node_options" || k === "node_path" || k.startsWith("npm_config_") || k.startsWith("corepack_")) continue;
		limpio[clave] = valor;
	}
	if (carpetaNode) {
		const clavePath = Object.keys(limpio).find((k) => k.toLowerCase() === "path") ?? "Path";
		limpio[clavePath] = [carpetaNode, limpio[clavePath]].filter(Boolean).join(";");
	}
	return limpio;
}

function leerFicha(carpeta) {
	try {
		return JSON.parse(readFileSync(join(carpeta, FICHA), "utf8"));
	} catch {
		return undefined;
	}
}

export function yaEsta(destino, id, huella) {
	const ficha = leerFicha(destino);
	return ficha?.id === id && ficha?.huella === huella;
}

function carpetaDeTrabajo(destino) {
	const trabajo = `${destino}.armando-${process.pid}`;
	borrarTodo(trabajo);
	mkdirSync(trabajo, { recursive: true });
	return trabajo;
}

function colocar(armada, destino, id, huella) {
	writeFileSync(join(armada, FICHA), `${JSON.stringify({ id, huella })}\n`);
	const viejo = `${destino}.viejo-${process.pid}`;
	if (existsSync(destino)) renameSync(destino, viejo);
	renameSync(armada, destino);
	borrarTodo(viejo);
}

async function bajarAArchivo(url, archivo) {
	const r = await fetch(url, { redirect: "follow", signal: AbortSignal.timeout(ESPERA_MS) });
	if (!r.ok || !r.body) throw new Error(`HTTP ${r.status}`);
	const hash = createHash("sha256");
	const contar = new Transform({
		transform(trozo, _codificacion, listo) {
			hash.update(trozo);
			listo(null, trozo);
		},
	});
	await pipeline(Readable.fromWeb( (r.body)), contar, createWriteStream(archivo));
	return hash.digest("hex");
}

export async function bajarZip({ id, url, sha256, carpetaDelZip, destino, cache, tar = tarDeWindows() }) {
	if (yaEsta(destino, id, sha256)) return { ok: true, mensaje: `${id}: ya está` };
	mkdirSync(cache, { recursive: true });
	const zip = join(cache, `${id}-${process.pid}.zip`);
	let trabajo;
	try {
		let huella;
		try {
			huella = await bajarAArchivo(url, zip);
		} catch (error) {
			return { ok: false, mensaje: `${id}: no se pudo bajar (${ (error).message})` };
		}
		if (huella !== sha256) return { ok: false, mensaje: `${id}: la huella no coincide (${huella}); no se usa` };
		trabajo = carpetaDeTrabajo(destino);
		const r = spawnSync(tar, ["-xf", zip, "-C", trabajo], { encoding: "utf8", windowsHide: true });
		const contenido = carpetaDelZip ? join(trabajo, carpetaDelZip) : trabajo;
		if (r.status !== 0 || !existsSync(contenido)) return { ok: false, mensaje: `${id}: no se pudo descomprimir` };
		colocar(contenido, destino, id, sha256);
		return { ok: true, mensaje: `${id}: instalado, huella comprobada` };
	} finally {
		borrarTodo(zip);
		if (trabajo) borrarTodo(trabajo);
	}
}

export function instalarCandado({ id, candado, destino, node, npm, cache, env = process.env }) {
	const lock = join(candado, "package-lock.json");
	if (!existsSync(lock) || !existsSync(join(candado, "package.json"))) return { ok: false, mensaje: `${id}: falta su candado (${candado})` };
	const huella = huellaDeTexto(readFileSync(lock));
	if (yaEsta(destino, id, huella)) return { ok: true, mensaje: `${id}: ya está` };
	mkdirSync(cache, { recursive: true });
	const npmrcUsuario = join(cache, "npmrc-usuario-vacio");
	const npmrcGlobal = join(cache, "npmrc-global-vacio");
	writeFileSync(npmrcUsuario, "");
	writeFileSync(npmrcGlobal, "");
	const trabajo = carpetaDeTrabajo(destino);
	try {
		copyFileSync(join(candado, "package.json"), join(trabajo, "package.json"));
		copyFileSync(lock, join(trabajo, "package-lock.json"));
		const opciones = ["ci", "--ignore-scripts", "--legacy-peer-deps", "--no-audit", "--no-fund", "--update-notifier=false", "--loglevel=error", `--cache=${join(cache, "npm")}`, `--userconfig=${npmrcUsuario}`, `--globalconfig=${npmrcGlobal}`];
		const r = spawnSync(node, [npm, ...opciones], { cwd: trabajo, encoding: "utf8", env: ambienteLimpio(env, resolve(node, "..")), windowsHide: true, maxBuffer: 64 * 1024 * 1024 });
		if (r.status !== 0) {
			const motivo = `${r.stderr ?? ""}${r.stdout ?? ""}`.trim().split(/\r?\n/).slice(-1)[0] || `código ${r.status}`;
			return { ok: false, mensaje: `${id}: npm no pudo instalar su candado (${motivo})` };
		}
		colocar(trabajo, destino, id, huella);
		return { ok: true, mensaje: `${id}: instalado desde su candado` };
	} finally {
		borrarTodo(trabajo);
	}
}

async function instalarMemoriam(raiz, destino) {
	const { archivo, sha256 } = JSON.parse(readFileSync(join(raiz, "memoriam", "huella-del-motor.json"), "utf8"));
	const programa = join(destino, archivo);
	if (existsSync(programa) && huellaDeTexto(readFileSync(programa)) === sha256) return { ok: true, mensaje: "memoriam: ya está" };
	const r = await bajarPrograma({ raiz, destino });
	return { ok: r.ok, mensaje: `memoriam: ${r.ok ? "instalado, huella comprobada" : r.mensaje}` };
}

export const piezasConCandado = (bajadas, extras) => bajadas.filter((b) => b.candado && (b.cuando === "siempre" || extras.includes(b.cuando)));

export const piezasDeLaTerminal = (bajadas, sinTerminal) => (sinTerminal ? bajadas.filter((b) => b.cuando === "sin-terminal") : []);

export async function instalarProgramas({ carpeta, version, extras = [], chromeParaPruebas = false, sinTerminal = false, raiz = RAIZ, avisar = console.log }) {
	const { bajadas } = JSON.parse(readFileSync(join(raiz, "config", "instalacion", "bajadas.json"), "utf8"));
	const lugar = (b) => join(carpeta, b.destino.replace("{version}", version));
	const deId = (id) => bajadas.find((b) => b.id === id);
	const carpetaNode = lugar(deId("node"));
	const node = join(carpetaNode, "node.exe");
	const npm = join(carpetaNode, "node_modules", "npm", "bin", "npm-cli.js");
	const cache = join(carpeta, "cache");
	let todo = true;
	const anotar = (r, inicio) => {
		avisar(`${r.ok ? "  " : "  ✖ "}${r.mensaje} (${((Date.now() - inicio) / 1000).toFixed(1)} s)`);
		if (!r.ok) todo = false;
	};
	for (const b of piezasConCandado(bajadas, extras)) {
		const inicio = Date.now();
		anotar(instalarCandado({ id: b.id, candado: join(raiz, b.candado), destino: lugar(b), node, npm, cache }), inicio);
	}
	let inicio = Date.now();
	const busqueda = await bajarHerramientas(resolve(lugar(deId("busqueda")), ".."));
	anotar({ ok: busqueda.ok, mensaje: `fd y ripgrep: ${busqueda.mensaje}` }, inicio);
	inicio = Date.now();
	anotar(await instalarMemoriam(raiz, lugar(deId("memoriam"))), inicio);
	const zips = [...(chromeParaPruebas ? [deId("chrome")] : []), ...piezasDeLaTerminal(bajadas, sinTerminal)];
	for (const b of zips) {
		inicio = Date.now();
		anotar(await bajarZip({ id: b.id, url: b.url, sha256: b.sha256, carpetaDelZip: b.carpetaDelZip, destino: lugar(b), cache }), inicio);
	}
	return todo;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
	const [carpeta, version] = process.argv.slice(2).filter((a) => !a.startsWith("--"));
	if (!carpeta || !version) {
		console.log("Uso: node programas.mjs <carpeta de nzc-shell> <versión> [--extras=claude,revision,navegador] [--chrome-para-pruebas] [--sin-terminal]");
		process.exit(2);
	}
	const extras = (process.argv.find((a) => a.startsWith("--extras="))?.slice("--extras=".length) ?? "").split(",").filter(Boolean);
	const todo = await instalarProgramas({ carpeta: resolve(carpeta), version, extras, chromeParaPruebas: process.argv.includes("--chrome-para-pruebas"), sinTerminal: process.argv.includes("--sin-terminal") });
	process.exitCode = todo ? 0 : 1;
}
