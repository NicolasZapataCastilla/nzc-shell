import test from "node:test";
import { borrar } from "../lib/borrar.ts";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { avisoParaElAgente, guardadoActual, informeFijado, revisarCarpeta, subir } from "../lib/riesgo-fijado.ts";

const git = (cwd, ...a) => execFileSync("git", ["-c", "user.name=P", "-c", "user.email=p@l", "-c", "core.hooksPath=", ...a], { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
function repo() {
	const c = mkdtempSync(join(tmpdir(), "nzc-riesgo-fijado-"));
	git(c, "init", "-q", "-b", "main");
	writeFileSync(join(c, "README.md"), "# Tienda\n");
	git(c, "add", "-A");
	git(c, "commit", "-q", "-m", "inicio");
	return c;
}

test("sin cambios no se fija nada", () => {
	const c = repo();
	try {
		assert.deepEqual(revisarCarpeta(c, undefined, guardadoActual(c)), { fijado: undefined, cambio: "igual" });
	} finally {
		borrar(c, { carpeta: true });
	}
});

test("se fija con el primer cambio, sube con uno más grave y guardar o deshacer no lo baja", () => {
	const c = repo();
	try {
		const base = guardadoActual(c);
		writeFileSync(join(c, "README.md"), "# Tienda\n\nHorario de 8 a 20.\n");
		let r = revisarCarpeta(c, undefined, base, 1000);
		assert.equal(r.cambio, "nuevo");
		assert.equal(r.fijado.nivel, "casi nada");
		assert.equal(r.fijado.base, base, "la base es el guardado del inicio");
		mkdirSync(join(c, "src", "ventas"), { recursive: true });
		writeFileSync(join(c, "src", "ventas", "carrito.ts"), "export const total = (a, b) => a + b;\n");
		r = revisarCarpeta(c, r.fijado, base, 2000);
		assert.equal(r.cambio, "subio");
		assert.equal(r.fijado.nivel, "caro");
		assert.equal(r.fijado.desde, 1000, "conserva cuándo se fijó");
		git(c, "add", "-A");
		git(c, "commit", "-q", "-m", "carrito");
		r = revisarCarpeta(c, r.fijado, base);
		assert.equal(r.cambio, "igual");
		assert.equal(r.fijado.nivel, "caro", "guardar no lo baja");
		unlinkSync(join(c, "src", "ventas", "carrito.ts"));
		git(c, "add", "-A");
		git(c, "commit", "-q", "-m", "sin carrito");
		r = revisarCarpeta(c, r.fijado, base);
		assert.equal(r.fijado.nivel, "caro", "deshacer no lo baja");
		writeFileSync(join(c, "src", "caja.ts"), "import Stripe from 'stripe';\n");
		r = revisarCarpeta(c, r.fijado, base);
		assert.equal(r.cambio, "subio");
		assert.equal(r.fijado.nivel, "irreversible");
		assert.deepEqual(r.fijado.motivos.map((m) => m.archivo), ["src/caja.ts"]);
	} finally {
		borrar(c, { carpeta: true });
	}
});

test("los cambios hechos y guardados antes de la primera revisión cuentan desde la base del inicio", () => {
	const c = repo();
	try {
		const base = guardadoActual(c);
		mkdirSync(join(c, "src"), { recursive: true });
		writeFileSync(join(c, "src", "ventas.ts"), "export const iva = 0.18;\n");
		git(c, "add", "-A");
		git(c, "commit", "-q", "-m", "un comando que además guardó");
		const r = revisarCarpeta(c, undefined, base);
		assert.equal(r.fijado.nivel, "caro", "sin la base del inicio se habría medido contra el guardado nuevo y no habría cambios");
	} finally {
		borrar(c, { carpeta: true });
	}
});

test("subir nunca baja, y los textos para el agente dicen el nivel y lo que pide", () => {
	const fijo = { nivel: "irreversible", base: "abc1234def", desde: 1, motivos: [{ archivo: "src/caja.ts", nivel: "irreversible", motivo: "pagos" }] };
	assert.deepEqual(subir(fijo, { nivel: "caro", motivos: [{ archivo: "x.ts", nivel: "caro", motivo: "código" }] }, "otra"), { fijado: fijo, cambio: "igual" });
	assert.match(avisoParaElAgente(fijo, "nuevo"), /^\[ODD\] Consequence level fixed for this work: irreversible \(by: src\/caja\.ts\)\..*approval to merge/);
	assert.match(avisoParaElAgente(fijo, "subio"), /raised for this work/);
	const informe = informeFijado(fijo, { nivel: "molesto", motivos: [] });
	assert.match(informe, /Fixed level for this work: irreversible \(measured from abc1234/);
	assert.match(informe, /would be molesto, but the fixed level is what applies/);
	assert.equal(informeFijado(undefined, { nivel: "caro", motivos: [] }), "");
});
