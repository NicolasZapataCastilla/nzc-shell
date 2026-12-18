import test from "node:test";
import assert from "node:assert/strict";
import { analizar, seccion, siguiente } from "../config/version/borrador.mjs";

test("analizar: obliga, cambios, otros y sin tipo", () => {
	const a = analizar(["feat(memoria): búsqueda con tildes", "fix: cupo del lunes", "refactor!: ficha nueva", "docs: guía", "docs: README", "chore: Pi fijo", "Título viejo"]);
	assert.deepEqual(a.obliga, [{ tipo: "refactor", zona: undefined, descripcion: "ficha nueva" }]);
	assert.deepEqual(a.cambios.map((c) => c.tipo), ["feat", "fix"]);
	assert.deepEqual(a.otros, { docs: 2, chore: 1 });
	assert.deepEqual(a.sinTipo, ["Título viejo"]);
});

test("siguiente: ! sube el del medio mientras el primero es 0; feat el del medio; lo demás el último", () => {
	assert.equal(siguiente("v0.5.0", analizar(["fix!: algo"])), "0.6.0");
	assert.equal(siguiente("v1.2.3", analizar(["fix!: algo"])), "2.0.0");
	assert.equal(siguiente("v0.5.0", analizar(["feat: algo", "fix: otro"])), "0.6.0");
	assert.equal(siguiente("v0.5.0", analizar(["fix: algo", "docs: guía"])), "0.5.1");
	assert.equal(siguiente("v0.5.0", analizar(["docs: guía"])), "0.5.1");
});

test("seccion: el borrador en Markdown, con su zona y lo que falta revisar", () => {
	const texto = seccion("0.6.0", analizar(["feat(memoria): búsqueda con tildes", "docs: guía", "Título viejo"]));
	assert.match(texto, /^## 0\.6\.0/);
	assert.match(texto, /\* \*\*nuevo \(memoria\):\*\* búsqueda con tildes\./);
	assert.match(texto, /\* \*\*además:\*\* 1 de documentación\./);
	assert.match(texto, /por revisar a mano:\n\* Título viejo/);
});

test("sin etiquetas: el número parte de la versión de su package.json, sin errores de Git", async () => {
	const { mkdtempSync, writeFileSync, mkdirSync, rmSync } = await import("node:fs");
	const { join } = await import("node:path");
	const { tmpdir } = await import("node:os");
	const { spawnSync } = await import("node:child_process");
	const guion = join(import.meta.dirname, "..", "config", "version", "borrador.mjs");
	for (const ficha of ["package.json", "pi/package.json"]) {
		const dir = mkdtempSync(join(tmpdir(), "borrador-"));
		try {
			const git = (...a) => spawnSync("git", ["-c", "user.name=Prueba", "-c", "user.email=prueba@ejemplo.invalid", ...a], { cwd: dir, encoding: "utf8" });
			git("init", "-q");
			mkdirSync(join(dir, "pi"), { recursive: true });
			writeFileSync(join(dir, ficha), JSON.stringify({ version: "0.6.0" }));
			git("add", ".");
			git("commit", "-q", "-m", "chore: inicio");
			git("commit", "-q", "--allow-empty", "-m", "feat(mapa): algo nuevo");
			const r = spawnSync(process.execPath, [guion, dir], { encoding: "utf8" });
			assert.equal(r.status, 0, r.stderr);
			assert.match(r.stdout, /^## 0\.7\.0$/m, ficha);
			assert.doesNotMatch(r.stderr, /fatal/);
		} finally {
			rmSync(dir, { recursive: true, force: true });
		}
	}
});
