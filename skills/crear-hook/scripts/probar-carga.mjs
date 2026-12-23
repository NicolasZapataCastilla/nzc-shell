#!/usr/bin/env node

import { existsSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve, sep } from "node:path";
import { pathToFileURL } from "node:url";
import { buscarPi, resumenDelError } from "../../../config/lanzador/nzc.mjs";
import { borrar } from "../../../lib/borrar.ts";

const archivo = process.argv[2] ? resolve(process.argv[2]) : undefined;
if (!archivo || !existsSync(archivo)) {
	console.error(`No encontré el archivo del hook${archivo ? `: ${archivo}` : ""}.`);
	process.exit(1);
}
const propio = process.env.NZC_PI_PAQUETE;
const deNzc = propio && existsSync(join(propio, "dist", "index.js")) ? propio : undefined;
const cli = deNzc ? undefined : process.env.NZC_PI_CLI || buscarPi();
const marca = `${sep}node_modules${sep}@earendil-works${sep}pi-coding-agent${sep}`;
const i = cli ? cli.lastIndexOf(marca) : -1;
if (!deNzc && i < 0) {
	console.error("No encontré Pi para probar el hook. Instala Pi 1.5.0 (docs/instalacion.md, paso 2).");
	process.exit(1);
}
const paquete = deNzc ?? cli.slice(0, i + marca.length - 1);
const { discoverAndLoadExtensions } = await import(pathToFileURL(join(paquete, "dist", "index.js")).href);

const vacia = mkdtempSync(join(tmpdir(), "nzc-probar-hook-"));
let errores = [];
let cargadas = 0;
try {
	const r = await discoverAndLoadExtensions([archivo], vacia, vacia);
	errores = r.errors;
	cargadas = r.extensions.length;
} catch (e) {
	errores = [{ path: archivo, error: e instanceof Error ? e.message : String(e) }];
} finally {
	borrar(vacia, { carpeta: true });
}
if (!errores.length && cargadas === 1) {
	console.log(`${archivo}: carga bien.`);
	process.exit(0);
}
for (const e of errores.length ? errores : [{ path: archivo, error: "Pi no lo reconoció como extensión." }]) {
	const { simple, tecnico } = resumenDelError(String(e.error).replace(/^Failed to load extension: /, ""));
	console.log(`${e.path ?? archivo}: no carga. ${simple}\n  ${tecnico}`);
}
process.exit(1);
