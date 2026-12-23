import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const RAIZ = fileURLToPath(new URL("..", import.meta.url));
const REFERENCIA = readFileSync(join(RAIZ, "docs/referencia.md"), "utf8");
const SECCION = REFERENCIA.split(/^## Cómo se quita cada extensión\s*$/m)[1]?.split(/^## /m)[0] ?? "";
const FILAS = new Map(
	SECCION.split(/\r?\n/)
		.map((l) => l.match(/^\| `([\w.-]+)` \| (.+) \| (.+) \|$/))
		.filter(Boolean)
		.map((m) => [m[1], m[3]]),
);
const EXTENSIONES = readdirSync(join(RAIZ, "extensions")).filter((n) => /\.(ts|js|mjs)$/.test(n));

test("docs/referencia.md tiene la sección «Cómo se quita cada extensión»", () => {
	assert.ok(SECCION.trim(), "falta la sección");
});

test("cada extensión tiene su fila con cómo se quita", () => {
	const faltan = EXTENSIONES.filter((e) => !FILAS.get(e)?.trim());
	assert.deepEqual(faltan, []);
});

test("la tabla no nombra extensiones que no existen", () => {
	const sobran = [...FILAS.keys()].filter((e) => !EXTENSIONES.includes(e));
	assert.deepEqual(sobran, []);
});

test("los archivos que nombra cada fila existen", () => {
	const rotas = [];
	for (const [e, como] of FILAS) {
		for (const r of como.match(/(?:extensions|lib|memoriam|config|test|docs|skills)\/[\w\-./]+\.(?:json|ts|mjs|js|md)\b/g) ?? []) {
			if (!existsSync(join(RAIZ, r))) rotas.push(`${e} → ${r}`);
		}
	}
	assert.deepEqual(rotas, []);
});
