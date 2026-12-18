import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const RAIZ = fileURLToPath(new URL("..", import.meta.url));

function codigo(carpeta) {
	const lista = [];
	for (const nombre of readdirSync(join(RAIZ, carpeta))) {
		const ruta = `${carpeta}/${nombre}`;
		if (statSync(join(RAIZ, ruta)).isDirectory()) lista.push(...codigo(ruta));
		else if (/\.(ts|js|mjs)$/.test(nombre)) lista.push(ruta);
	}
	return lista;
}

function importa(archivo) {
	const texto = readFileSync(join(RAIZ, archivo), "utf8").split(/\r?\n/).filter((l) => !l.trim().startsWith("//")).join("\n");
	return [...texto.matchAll(/(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s+)["']([^"']+)["']/g)].map((m) => m[1]);
}

function esExtension(archivo, ruta) {
	if (!ruta.startsWith(".")) return false;
	const partes = archivo.split("/").slice(0, -1);
	for (const p of ruta.split("/")) {
		if (p === "..") partes.pop();
		else if (p !== ".") partes.push(p);
	}
	return partes[0] === "extensions";
}

test("ninguna extensión importa otra extensión", () => {
	const cruces = codigo("extensions").flatMap((a) => importa(a).filter((r) => esExtension(a, r)).map((r) => `${a} → ${r}`));
	assert.deepEqual(cruces, []);
});

test("lib/ no importa extensiones", () => {
	const cruces = codigo("lib").flatMap((a) => importa(a).filter((r) => esExtension(a, r)).map((r) => `${a} → ${r}`));
	assert.deepEqual(cruces, []);
});
