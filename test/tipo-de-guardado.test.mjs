import test from "node:test";
import { borrar } from "../lib/borrar.ts";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { conTipo, esRepoDeProducto, separarTipo, tipoSinIA } from "../lib/tipo-de-guardado.ts";
import { mensajeValido } from "../config/git-hooks/revisar-mensaje.mjs";

test("separarTipo: tipo, zona y ! quedan juntos; sin tipo no hay nada", () => {
	assert.deepEqual(separarTipo("feat: Título de la pestaña"), { tipo: "feat", descripcion: "Título de la pestaña" });
	assert.deepEqual(separarTipo("Fix(memoria)!: tildes"), { tipo: "fix(memoria)!", descripcion: "tildes" });
	assert.equal(separarTipo("Título de la pestaña"), undefined);
	assert.equal(separarTipo("Nombre: algo"), undefined);
});

test("tipoSinIA: solo documentos, solo pruebas o mantenimiento", () => {
	assert.equal(tipoSinIA(["README.md", "docs/x.md"]), "docs");
	assert.equal(tipoSinIA(["test/a.test.mjs"]), "test");
	assert.equal(tipoSinIA(["lib/a.ts", "README.md"]), "chore");
	assert.equal(tipoSinIA([]), "chore");
});

test("conTipo: palabra común en minúscula, sigla intacta, y el resultado pasa el revisor", () => {
	assert.equal(conTipo("feat", "Título de la pestaña"), "feat: título de la pestaña");
	assert.equal(conTipo("docs", "README con la regla"), "docs: README con la regla");
	for (const m of [conTipo("feat", "Título"), conTipo("fix(memoria)!", "Tildes"), conTipo(tipoSinIA(["a.md"]), "Cambios en a.md")]) assert.ok(mensajeValido(m), m);
});

test("esRepoDeProducto: solo con la clave local de la lista interna", () => {
	const dir = mkdtempSync(join(tmpdir(), "tipo-"));
	try {
		execFileSync("git", ["init", "-q"], { cwd: dir });
		assert.equal(esRepoDeProducto(dir), false);
		execFileSync("git", ["config", "--local", "nzc.terminosInternos", join(dir, "lista.txt")], { cwd: dir });
		assert.equal(esRepoDeProducto(dir), true);
	} finally {
		borrar(dir, { carpeta: true });
	}
});
