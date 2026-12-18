import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const texto = readFileSync(join(import.meta.dirname, "..", "config", "odd", "recordatorio.md"), "utf8");
const paso = (n) => texto.split(`\n${n}. `)[1]?.split(`\n${n + 1}. `)[0].split("\n</odd>")[0] ?? "";

test("los siete pasos siguen en orden", () => {
	for (let n = 1; n <= 7; n++) assert.ok(paso(n), `falta el paso ${n}`);
});

test("paso 6: pruebas primero cuando hay una que se pueda correr", () => {
	assert.match(paso(6), /Test first when a runnable test exists: one failing test per requested rule, and one showing that what already worked still works; without one, say why and check another way/);
});

test("paso 6: sin sobreingeniería, como ya trabaja el proyecto y con su evidencia", () => {
	assert.match(paso(6), /Work the way the project already works, name the evidence for what you build, and add a new state, flag, retry or lock only when a requirement needs it/);
});

test("paso 7: el turno no se cierra con un paso autorizado que todavía se puede correr", () => {
	assert.match(paso(7), /Do not end the turn while an authorized step can still run; stop only for a real decision or a wait/);
});
