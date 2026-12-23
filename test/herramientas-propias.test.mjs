import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { comoSeCorre, contarUsos, guardarPropia, lineaDePropias, propias, USOS_PARA_MCP } from "../lib/herramientas-propias.ts";

const nueva = () => join(mkdtempSync(join(tmpdir(), "propias-José ")), "herramientas");
const contar = { nombre: "contar-lineas", descripcion: "Cuenta las líneas de un archivo de texto.", lenguaje: "node", script: "console.log(1)", uso: "Argumento: la ruta del archivo. Imprime el número." };

test("guardar una herramienta deja su script, su README y el índice", () => {
	const c = nueva();
	assert.equal(guardarPropia(c, contar), undefined);
	const { archivo, comando } = comoSeCorre(c, "contar-lineas", "node");
	assert.ok(existsSync(archivo));
	assert.match(comando, /^node ".*\/herramientas\/contar-lineas\/contar-lineas\.mjs"$/);
	assert.match(readFileSync(join(c, "contar-lineas", "README.md"), "utf8"), /Cuenta las líneas[\s\S]*Cómo se corre[\s\S]*Argumento: la ruta/);
	assert.match(readFileSync(join(c, "INDICE.md"), "utf8"), /\| contar-lineas \| Cuenta las líneas de un archivo de texto\. \|/);
	assert.match(guardarPropia(c, contar) ?? "", /already exists/);
	assert.deepEqual(propias(c).map((h) => h.nombre), ["contar-lineas"]);
	assert.match(lineaDePropias(["contar-lineas"]), /contar-lineas/);
	assert.equal(lineaDePropias([]), "");
});

test("una clave escrita en el script no se guarda", () => {
	const c = nueva();
	const clave = `sk-${"ab12".repeat(8)}`;
	assert.match(guardarPropia(c, { ...contar, script: `const clave = "${clave}";` }) ?? "", /key or password/);
	assert.equal(existsSync(join(c, "contar-lineas")), false);
});

test("cada corrida se cuenta y al llegar al umbral se sugiere el MCP una sola vez", () => {
	const c = nueva();
	guardarPropia(c, contar);
	const { comando } = comoSeCorre(c, "contar-lineas", "node");
	assert.deepEqual(contarUsos(c, "ls -la"), []);
	const llegadas = [];
	for (let i = 0; i < USOS_PARA_MCP + 2; i++) llegadas.push(...contarUsos(c, `${comando} notas.txt`));
	assert.deepEqual(llegadas, ["contar-lineas"]);
	assert.equal(propias(c)[0].veces, USOS_PARA_MCP + 2);
	assert.match(readFileSync(join(c, "INDICE.md"), "utf8"), new RegExp(`\\| ${USOS_PARA_MCP + 2} \\|`));
});
