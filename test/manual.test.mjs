import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { borrar } from "../lib/borrar.ts";
import { capitulosDelManual, CARPETA_MANUAL, paraElVisor } from "../lib/manual.ts";

test("los capítulos salen en el orden de su número, con el título de su primer encabezado", () => {
	const dir = mkdtempSync(join(tmpdir(), "manual-prueba-"));
	try {
		writeFileSync(join(dir, "01-la-entrada.md"), "[← Volver al README](../../README.md)\n\n# La entrada\n\nTexto.\n");
		writeFileSync(join(dir, "00-antes-de-entrar.md"), "[← Volver al README](../../README.md)\n\n# Antes de entrar\n");
		writeFileSync(join(dir, "notas.txt"), "no es un capítulo");
		assert.deepEqual(capitulosDelManual(dir).map((c) => c.titulo), ["Antes de entrar", "La entrada"]);
		assert.deepEqual(capitulosDelManual(join(dir, "no-existe")), [], "sin carpeta, sin capítulos");
	} finally {
		borrar(dir, { carpeta: true });
	}
});

test("en el visor, el capítulo va sin el enlace de vuelta al README", () => {
	const texto = paraElVisor("[← Volver al README](../../README.md)\n\n# Antes de entrar\n\nTexto.\n");
	assert.equal(texto, "# Antes de entrar\n\nTexto.\n");
	assert.equal(paraElVisor("# Sin enlace\n"), "# Sin enlace\n");
});

test("el manual tiene cinco partes, cada una con sus pasos en tablas Haz y Verás, su reto y qué hacer si algo no sale", () => {
	const partes = capitulosDelManual(CARPETA_MANUAL);
	assert.deepEqual(partes.map((c) => c.titulo), ["Entrar y ubicarte", "Tu proyecto y guardar", "Organizar el trabajo", "Los agentes", "Crecer y resolver"]);
	for (const [i, c] of partes.entries()) {
		const texto = readFileSync(c.archivo, "utf8");
		const orden = [`**Parte ${i + 1} de 5.**`, "**Al terminar:**", "| # | Haz | Verás |", "## Reto", "## Si algo no sale"];
		const lugares = orden.map((p) => texto.indexOf(p));
		assert.ok(lugares.every((l) => l >= 0), `${c.titulo}: le falta ${orden[lugares.findIndex((l) => l < 0)]}`);
		assert.deepEqual([...lugares].sort((a, b) => a - b), lugares, `${c.titulo}: las secciones en orden`);
		for (const fuera of ["Lo técnico detrás", "Para después"]) assert.ok(!texto.includes(fuera), `${c.titulo}: sin «${fuera}»`);
	}
});

test("los dibujos del manual caben en el visor, y el plano de la parte 1 trae las cinco partes y los dos caminos", () => {
	for (const c of capitulosDelManual(CARPETA_MANUAL)) {
		const bloques = readFileSync(c.archivo, "utf8").split("```").filter((_, i) => i % 2 === 1);
		for (const l of bloques.flatMap((b) => b.split(/\r?\n/))) assert.ok([...l].length <= 42, `${c.titulo}: «${l}» cabe en un visor de 52 columnas`);
	}
	const primera = readFileSync(capitulosDelManual(CARPETA_MANUAL)[0].archivo, "utf8").split("```");
	const plano = primera[1];
	for (const parte of ["Entrar y ubicarte", "Tu proyecto y guardar", "Organizar el trabajo", "Los agentes", "Crecer y resolver"]) assert.ok(plano.includes(parte), `el plano nombra ${parte}`);
	assert.ok(plano.includes("A  Un solo trabajo") && plano.includes("B  Con partes"), "los dos caminos");
	const pantalla = primera[3].split(/\r?\n/).filter((l) => l.trim());
	assert.ok(pantalla.length > 3 && pantalla.every((l) => [...l].length === [...pantalla[0]].length), "el dibujo de la pantalla, parejo");
});
