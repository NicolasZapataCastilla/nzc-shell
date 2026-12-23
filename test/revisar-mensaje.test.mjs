import test from "node:test";
import { borrar } from "../lib/borrar.ts";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { mensajeValido, titulo } from "../config/git-hooks/revisar-mensaje.mjs";

const HOOKS = fileURLToPath(new URL("../config/git-hooks", import.meta.url));
const conHooks = ["-c", `core.hooksPath=${HOOKS}`, "-c", "user.name=Prueba", "-c", "user.email=prueba@local"];
const guardar = (cwd, mensaje) => spawnSync("git", [...conHooks, "commit", "-q", "--allow-empty", "-m", mensaje], { cwd, encoding: "utf8" });

function repo(producto) {
	const dir = mkdtempSync(join(tmpdir(), "mensaje-"));
	execFileSync("git", ["init", "-q", "-b", "main"], { cwd: dir });
	if (producto) {
		const lista = join(dir, "lista-interna.txt");
		writeFileSync(lista, "# vacía\n");
		execFileSync("git", ["config", "--local", "nzc.terminosInternos", lista], { cwd: dir });
	}
	return dir;
}

test("mensajeValido: tipos convencionales, zona, ! y mensajes de nzc-shell", () => {
	for (const m of ["feat: título de la pestaña", "fix(memoria): tildes en la búsqueda", "docs: guía", "refactor!: ficha nueva", "chore(deps)!: Pi fijo", "test: cola", "perf: menos lecturas"]) assert.ok(mensajeValido(m), m);
	for (const m of ["Unir la rama precios", "Propósito precios: cerrado", "Inicio del proyecto", "Merge branch 'x'", 'Revert "feat: algo"']) assert.ok(mensajeValido(m), m);
	for (const m of ["Título de la pestaña", "feat:sin espacio", "Feat: mayúscula", "feature: otro tipo", "fix (zona): espacio", "feat: ", ""]) assert.ok(!mensajeValido(m), m);
});

test("titulo: salta las líneas vacías y los comentarios de Git", () => {
	assert.equal(titulo("\n# Please enter the commit message\nfix: algo\n\ncuerpo"), "fix: algo");
});

test("el hook frena en un repositorio de producto y deja pasar en los demás", () => {
	const producto = repo(true);
	const otro = repo(false);
	try {
		const frenado = guardar(producto, "Título sin tipo");
		assert.notEqual(frenado.status, 0);
		assert.match(frenado.stderr, /debe empezar con su tipo/);
		assert.equal(guardar(producto, "feat: título con tipo").status, 0);
		assert.equal(guardar(producto, "Unir la rama precios").status, 0);
		assert.equal(guardar(otro, "Título sin tipo").status, 0);
	} finally {
		borrar(producto, { carpeta: true });
		borrar(otro, { carpeta: true });
	}
});
