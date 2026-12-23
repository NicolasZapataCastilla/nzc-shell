import test from "node:test";
import assert from "node:assert/strict";
import { esComprobacion, etapaTras, textoDeEtapa } from "../lib/etapa.ts";

test("un pedido explora leyendo, implementa al escribir y no vuelve a explorar por leer", () => {
	let e = "explorando";
	e = etapaTras(e, "read", { path: "a.ts" });
	assert.equal(e, "explorando");
	e = etapaTras(e, "grep", { pattern: "x" });
	assert.equal(e, "explorando");
	e = etapaTras(e, "edit", { path: "a.ts" });
	assert.equal(e, "implementando");
	e = etapaTras(e, "read", { path: "b.ts" });
	assert.equal(e, "implementando", "leer mientras implementa sigue siendo implementar");
	e = etapaTras(e, "bash", { command: "npm test" });
	assert.equal(e, "revisando");
	e = etapaTras(e, "write", { path: "a.ts" });
	assert.equal(e, "implementando", "un arreglo después de revisar vuelve a implementar");
	e = etapaTras(e, "delegar", { motivo: "verificar", puesto: "verificador" });
	assert.equal(e, "revisando");
	assert.equal(etapaTras("explorando", "delegar", { motivo: "mapear" }), "explorando");
	assert.equal(etapaTras("explorando", "delegar", { motivo: "escribir_en_paralelo" }), "implementando");
	assert.equal(etapaTras("implementando", "bash", { command: "git status" }), "implementando", "un comando cualquiera no cambia la etapa");
});

test("qué comandos cuentan como comprobar", () => {
	for (const c of ["npm test", "npm run lint", "pnpm run typecheck", "npx vitest run", "npx tsc --noEmit -p .", "pytest -q", "ruff check .", "go test ./...", "cargo test", "node --test test/*.test.mjs", "cd app && npm test", "node test/pantalla/correr.mjs memoria", "npx playwright test"])
		assert.equal(esComprobacion(c), true, c);
	for (const c of ["npm install", "npx eslint --fix .", "npx prettier --write .", "npx vitest --watch", "npx tsc", "git commit -m x", "node build.mjs", "echo npm test"])
		assert.equal(esComprobacion(c), false, c);
});

test("el texto del indicador lleva el nivel fijado salvo al explorar", () => {
	assert.equal(textoDeEtapa("explorando", "caro"), "Explorando");
	assert.equal(textoDeEtapa("implementando", "caro"), "Implementando · caro");
	assert.equal(textoDeEtapa("revisando"), "Revisando");
});
