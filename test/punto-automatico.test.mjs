import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { borrar } from "../lib/borrar.ts";
import { MAX_AUTOMATICOS, automaticos, puntoAutomatico } from "../lib/puntos.ts";

const git = (cwd, ...a) => execFileSync("git", ["-c", "user.name=Prueba", "-c", "user.email=prueba@ejemplo.invalid", ...a], { cwd, encoding: "utf8" }).trim();

async function enCarpeta(fn) {
	const raiz = mkdtempSync(join(tmpdir(), "punto-"));
	try {
		git(raiz, "init", "-q", "-b", "main");
		await fn(raiz);
	} finally {
		borrar(raiz, { carpeta: true });
	}
}

test("la foto trae los cambios sin claves y no toca la rama, el índice ni el historial", () =>
	enCarpeta(async (raiz) => {
		writeFileSync(join(raiz, "a.md"), "uno\n");
		git(raiz, "add", "a.md");
		git(raiz, "commit", "-q", "-m", "inicio");
		const cabeza = git(raiz, "rev-parse", "HEAD");
		writeFileSync(join(raiz, "a.md"), "dos\n");
		writeFileSync(join(raiz, "b.md"), "nuevo\n");
		writeFileSync(join(raiz, ".env"), "CLAVE=secreta\n");
		const antes = git(raiz, "status", "--porcelain");

		const p = await puntoAutomatico(raiz, { pedido: "Cambiar a", conversacion: "c1", entrada: "e1" });

		assert.equal(git(raiz, "rev-parse", "HEAD"), cabeza);
		assert.equal(git(raiz, "status", "--porcelain"), antes);
		assert.equal(git(raiz, "rev-parse", `${p.commit}^`), cabeza, "su padre es el último guardado");
		assert.equal(git(raiz, "show", `${p.commit}:a.md`), "dos");
		assert.equal(git(raiz, "show", `${p.commit}:b.md`), "nuevo");
		assert.doesNotMatch(git(raiz, "ls-tree", "-r", "--name-only", p.commit), /\.env/);
		assert.equal(git(raiz, "rev-parse", p.ref), p.commit);
		const [guardado] = await automaticos(raiz);
		assert.deepEqual([guardado.pedido, guardado.conversacion, guardado.entrada], ["Cambiar a", "c1", "e1"]);
	}));

test("en una carpeta sin guardados, la foto no tiene padre", () =>
	enCarpeta(async (raiz) => {
		writeFileSync(join(raiz, "a.md"), "uno\n");
		const p = await puntoAutomatico(raiz, { pedido: "Primero" });
		assert.equal(git(raiz, "rev-list", "--parents", "-n", "1", p.commit), p.commit);
		assert.equal(git(raiz, "show", `${p.commit}:a.md`), "uno");
	}));

test(`se conservan los últimos ${MAX_AUTOMATICOS}: el nuevo borra el más viejo y no toca los deshechos`, () =>
	enCarpeta(async (raiz) => {
		writeFileSync(join(raiz, "a.md"), "uno\n");
		const base = await puntoAutomatico(raiz, { pedido: "Base" });
		const viejos = Array.from({ length: MAX_AUTOMATICOS }, (_, i) => `refs/puntos/auto/20000101000000${String(i).padStart(3, "0")}`);
		const ordenes = [...viejos.map((r) => `create ${r} ${base.commit}`), `create refs/puntos/deshechos/20000101000000000 ${base.commit}`];
		execFileSync("git", ["update-ref", "--stdin"], { cwd: raiz, input: `${ordenes.join("\n")}\n` });
		git(raiz, "update-ref", "-d", base.ref);

		const nuevo = await puntoAutomatico(raiz, { pedido: "Nuevo" });

		const quedan = git(raiz, "for-each-ref", "--format=%(refname)", "refs/puntos/auto/").split("\n");
		assert.equal(quedan.length, MAX_AUTOMATICOS);
		assert.ok(quedan.includes(nuevo.ref));
		assert.ok(!quedan.includes(viejos[0]), "se borra el más viejo");
		assert.ok(quedan.includes(viejos[1]));
		assert.equal(git(raiz, "for-each-ref", "--format=%(refname)", "refs/puntos/deshechos/"), "refs/puntos/deshechos/20000101000000000");
	}));
