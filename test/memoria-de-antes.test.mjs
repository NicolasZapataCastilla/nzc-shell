import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { borrar } from "../lib/borrar.ts";
import { carpetaDeMemoriaDeClaude, motorEnDisco, notasDeAntes, traerNotas } from "../lib/memoria-de-antes.ts";

const NOTA = (tipo, descripcion, cuerpo) => `---\r\nname: x\r\ndescription: "${descripcion}"\r\nmetadata:\r\n  type: ${tipo}\r\n---\r\n${cuerpo}\r\n`;

function casaCon(t, notas) {
	const casa = join(mkdtempSync(join(tmpdir(), "antes-")), "José Pérez");
	t.after(() => borrar(join(casa, ".."), { carpeta: true }));
	const proyecto = join(casa, "Mi tienda (2027)");
	mkdirSync(proyecto, { recursive: true });
	const memoria = join(casa, ".claude", "projects", resolve(proyecto).replace(/[^a-zA-Z0-9]/g, "-"), "memory");
	mkdirSync(join(memoria, "carpeta.md"), { recursive: true });
	for (const [n, x] of Object.entries(notas)) writeFileSync(join(memoria, n), x);
	return { casa, proyecto, memoria };
}
const DOS = {
	"MEMORY.md": "- [Índice](a.md)",
	"project_pagos.md": NOTA("project", "Los pagos: se confirman a mano", "Los pagos por transferencia se confirman a mano con el número de operación."),
	"feedback_tono.md": NOTA("feedback", "Escribir corto", `Textos cortos. Clave: ghp_${"a1B2".repeat(9)}`),
};

test("lee las notas de esa carpeta, sin el índice y sin claves", (t) => {
	const { casa, proyecto } = casaCon(t, DOS);
	const notas = notasDeAntes(proyecto, casa);
	assert.deepEqual(notas.map((n) => [n.clave.replace(/-[0-9a-f]{6}$/, ""), n.titulo, n.tipo]), [["antes/feedback-tono", "Escribir corto", "preference"], ["antes/project-pagos", "Los pagos", "decision"]]);
	assert.match(notas[1].texto, /transferencia/);
	assert.equal(notas[0].texto.includes("ghp_"), false);
});

test("una carpeta sin memoria de antes no ofrece nada", (t) => {
	const { casa } = casaCon(t, {});
	assert.equal(carpetaDeMemoriaDeClaude(join(casa, "otra"), casa), undefined);
	assert.deepEqual(notasDeAntes(join(casa, "otra"), casa), []);
});

test("entran en la memoria del proyecto, se encuentran al preguntar y repetirlo no las duplica", { skip: !existsSync(motorEnDisco()) }, async (t) => {
	const { casa, proyecto, memoria } = casaCon(t, DOS);
	const antes = readdirSync(memoria).map((n) => (n.endsWith(".md") && n !== "carpeta.md" ? readFileSync(join(memoria, n), "utf8") : n));
	const notas = notasDeAntes(proyecto, casa);
	const alta = { carpetaProyecto: proyecto, parte: proyecto, id: "Mi tienda (2027)" };
	assert.equal(await traerNotas(notas, alta), 2);
	assert.equal(await traerNotas(notas, alta), 2);
	const datos = join(proyecto, "0_Memoria", ".memoria");
	const env = { ...process.env, ENGRAM_DATA_DIR: datos, ENGRAM_CLOUD_AUTOSYNC: "0" };
	assert.match(execFileSync(motorEnDisco(), ["search", "¿cómo se confirma un pago por transferencia?", "--project", alta.id], { env, cwd: datos, encoding: "utf8" }), /Los pagos/);
	const copia = join(casa, "copia.json");
	execFileSync(motorEnDisco(), ["export", copia, "--all"], { env, cwd: datos });
	assert.equal(JSON.parse(readFileSync(copia, "utf8")).observations.length, 2);
	assert.deepEqual(readdirSync(memoria).map((n) => (n.endsWith(".md") && n !== "carpeta.md" ? readFileSync(join(memoria, n), "utf8") : n)), antes);
});

test("dos notas con nombres parecidos no se pisan", (t) => {
	const { casa, proyecto } = casaCon(t, { "project_pagos.md": DOS["project_pagos.md"], "project-pagos.md": DOS["project_pagos.md"] });
	const claves = notasDeAntes(proyecto, casa).map((n) => n.clave);
	assert.equal(new Set(claves).size, 2, claves.join(", "));
});
