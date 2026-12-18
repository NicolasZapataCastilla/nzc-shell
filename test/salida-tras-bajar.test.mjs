import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const RAIZ = fileURLToPath(new URL("..", import.meta.url));

function scripts(carpeta) {
	const lista = [];
	for (const nombre of readdirSync(carpeta)) {
		if (nombre === "node_modules") continue;
		const ruta = join(carpeta, nombre);
		if (statSync(ruta).isDirectory()) lista.push(...scripts(ruta));
		else if (nombre.endsWith(".mjs")) lista.push(ruta);
	}
	return lista;
}

test("después de esperar una bajada, ningún script de config/ sale con process.exit", () => {
	const conFetch = scripts(join(RAIZ, "config")).filter((ruta) => readFileSync(ruta, "utf8").includes("fetch("));
	assert.ok(conFetch.length >= 3, "están programas.mjs, bajar-programa.mjs y bajar-herramientas.mjs");
	for (const ruta of conFetch) {
		const texto = readFileSync(ruta, "utf8");
		const principal = texto.indexOf("=== fileURLToPath(import.meta.url)");
		if (principal < 0) continue;
		const bloque = texto.slice(principal);
		const espera = bloque.lastIndexOf("await ");
		if (espera < 0) continue;
		assert.doesNotMatch(bloque.slice(espera), /process\.exit\(/, `${relative(RAIZ, ruta)} sale con process.exit después de bajar`);
	}
});
