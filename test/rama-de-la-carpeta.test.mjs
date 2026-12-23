import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, realpathSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { borrar } from "../lib/borrar.ts";
import { ramaDeLaCarpeta } from "../lib/proyectos.ts";

const git = (cwd, ...args) => execFileSync("git", ["-c", "user.name=Prueba", "-c", "user.email=prueba@example.com", ...args], { cwd, stdio: "ignore", windowsHide: true });
const igual = (a, b) => realpathSync(a).toLowerCase() === realpathSync(b).toLowerCase();

test("una sesión abierta en la carpeta aparte de un propósito reconoce su rama, también desde una subcarpeta", () => {
	const raiz = mkdtempSync(join(tmpdir(), "rama de la carpeta "));
	try {
		git(raiz, "init", "-q", "-b", "main");
		writeFileSync(join(raiz, "README.md"), "hola\n");
		git(raiz, "add", "-A");
		git(raiz, "commit", "-q", "-m", "inicio");
		const aparte = join(raiz, "worktrees", "Horario");
		git(raiz, "worktree", "add", "-q", "-b", "proposito-horario", aparte);
		mkdirSync(join(aparte, "sub"));
		const r = ramaDeLaCarpeta(aparte, { id: "horario" });
		assert.equal(r?.nombre, "proposito-horario");
		assert.ok(r && igual(r.carpeta, aparte), r?.carpeta);
		assert.ok(igual(ramaDeLaCarpeta(join(aparte, "sub"), { id: "horario" })?.carpeta ?? raiz, aparte));
		assert.equal(ramaDeLaCarpeta(aparte, { id: "precios" }), undefined);
		assert.equal(ramaDeLaCarpeta(raiz, { id: "horario" }), undefined);
		git(raiz, "worktree", "remove", "--force", aparte);
	} finally {
		borrar(raiz, { carpeta: true });
	}
});

test("fuera de un Git no hay rama", () => {
	const suelta = mkdtempSync(join(tmpdir(), "sin git "));
	try {
		assert.equal(ramaDeLaCarpeta(suelta, { id: "horario" }), undefined);
	} finally {
		borrar(suelta, { carpeta: true });
	}
});
