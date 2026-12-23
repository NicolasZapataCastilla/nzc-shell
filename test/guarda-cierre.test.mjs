import test from "node:test";
import { borrar } from "../lib/borrar.ts";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { avisoDeListaCompleta, cuentaDeLaLista, frenoDelCierre, tareasSinMarcar } from "../lib/guarda-plan.ts";

const nota = (lista) => ["---", "estado: en proceso", "---", "# Caja", "", "## Intención", "x", "", "## Lista", lista, "", "## Siguiente paso", "Terminar la caja.", ""].join("\n");

function carpetaCon(lista) {
	const c = mkdtempSync(join(tmpdir(), "nzc-cierre-"));
	execFileSync("git", ["init", "-q", "-b", "main"], { cwd: c, stdio: "ignore" });
	if (lista !== undefined) {
		mkdirSync(join(c, ".memoriam", "propositos", "caja"), { recursive: true });
		writeFileSync(join(c, ".memoriam", "propositos", "caja", "nota.md"), nota(lista));
	}
	return c;
}

test("las tareas sin marcar, también las de adentro; las marcadas no cuentan", () => {
	const lista = ["- [x] 1. Hecha. Prueba: a.", "- [ ] 2. Pendiente. Prueba: b.", "  - [x] 2a. Hecha.", "  - [ ] 2b. Pendiente.", "- [X] 3. Hecha.", "- [ ] Revisar el cierre sin número."].join("\n");
	assert.deepEqual(tareasSinMarcar(lista), ["2", "2b", "Revisar el cierre sin número."]);
	assert.deepEqual(tareasSinMarcar("Una línea por tarea, con lo que prueba que está hecha."), [], "la plantilla no tiene tareas");
});

test("al pedir la unión, la tarea de unir no cuenta: se marca sola al unir", () => {
	const lista = ["- [x] 1. Hecha.", "- [ ] 2. Pedir la unión a la persona."].join("\n");
	assert.deepEqual(tareasSinMarcar(lista, true), []);
	assert.deepEqual(tareasSinMarcar(lista), ["2"], "al cerrar sin rama sí cuenta");
});

test("cerrar o pedir la unión con tareas sin marcar se frena y dice qué hacer", () => {
	const c = carpetaCon("- [x] 1. Hecha. Prueba: a.\n- [ ] 2. Pendiente. Prueba: b.\n- [ ] 3. Otra. Prueba: c.");
	try {
		for (const op of ["cerrar el propósito", "pedir la unión"]) {
			const freno = frenoDelCierre(op, c, "caja");
			assert.ok(freno, op);
			assert.match(freno, /^\[ODD\] Blocked/);
			assert.match(freno, /\.memoriam\/propositos\/caja\/nota\.md/);
			assert.match(freno, /2, 3/);
			assert.match(freno, /Siguiente paso/);
			assert.match(freno, /Quedó abierto/);
		}
	} finally {
		borrar(c, { carpeta: true });
	}
});

test("con todas marcadas, sin nota o sin Git, no frena", () => {
	const marcadas = carpetaCon("- [x] 1. Hecha. Prueba: a.\n  - [x] 1a. Hecha.");
	const sinNota = carpetaCon(undefined);
	const sinGit = mkdtempSync(join(tmpdir(), "nzc-cierre-"));
	try {
		assert.equal(frenoDelCierre("cerrar el propósito", marcadas, "caja"), undefined);
		assert.equal(frenoDelCierre("cerrar el propósito", sinNota, "caja"), undefined);
		assert.equal(frenoDelCierre("cerrar el propósito", sinGit, "caja"), undefined);
	} finally {
		for (const c of [marcadas, sinNota, sinGit]) borrar(c, { carpeta: true });
	}
});

test("la cuenta de la Lista: tareas y sin marcar, también las de adentro", () => {
	assert.deepEqual(cuentaDeLaLista("- [x] 1. a.\n  - [ ] 1a. b.\n- [ ] 2. c."), { tareas: 3, sinMarcar: 2 });
	assert.deepEqual(cuentaDeLaLista("- [x] 1. a.\n  - [X] 1a. b."), { tareas: 2, sinMarcar: 0 });
	assert.deepEqual(cuentaDeLaLista("Una línea por tarea, con lo que prueba que está hecha."), { tareas: 0, sinMarcar: 0 });
});

test("el aviso de la Lista completa dice cómo cerrar, y pide la revisión solo si hace falta", () => {
	const nota = ".memoriam/propositos/caja/nota.md";
	const conRevision = avisoDeListaCompleta({ nota, nivel: "caro", pideRevision: true, enRama: false });
	assert.match(conRevision, /^\[ODD\] Every task in the Lista of \.memoriam\/propositos\/caja\/nota\.md is checked/);
	assert.match(conRevision, /caro/);
	assert.match(conRevision, /delegar with motivo "verificar"/);
	assert.match(conRevision, /estado culminado/);
	assert.match(conRevision, /Siguiente paso/);
	assert.doesNotMatch(conRevision, /pedir_union/);
	const sinRevision = avisoDeListaCompleta({ nota, nivel: "caro", pideRevision: false, enRama: true });
	assert.doesNotMatch(sinRevision, /verificar/);
	assert.match(sinRevision, /pedir_union/);
	assert.doesNotMatch(sinRevision, /estado culminado/);
});
