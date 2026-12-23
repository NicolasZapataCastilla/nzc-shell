import test from "node:test";
import assert from "node:assert/strict";
import { execFile, execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { borrar } from "../lib/borrar.ts";
import { leerRamas } from "../lib/git.ts";

const git = (cwd, ...a) => execFileSync("git", ["-c", "user.name=P", "-c", "user.email=p@l", ...a], { cwd, encoding: "utf8" }).trim();
const correrViejo = (cwd, args) => new Promise((listo) => {
	if (args.some((a) => a.includes("ahead-behind"))) return listo(undefined);
	execFile("git", args, { cwd, encoding: "utf8" }, (error, salida) => listo(error ? undefined : salida));
});

test("con un Git sin ahead-behind (antes de 2.41), RAMAS muestra lo mismo que con uno nuevo", async (t) => {
	const raiz = mkdtempSync(join(tmpdir(), "ramas-viejo-"));
	t.after(() => borrar(raiz, { carpeta: true }));
	const guardar = (nombre) => {
		writeFileSync(join(raiz, `${nombre}.txt`), nombre);
		git(raiz, "add", "-A");
		git(raiz, "commit", "-q", "-m", nombre);
	};
	git(raiz, "init", "-q", "-b", "main");
	guardar("uno");
	git(raiz, "branch", "quieta");
	git(raiz, "checkout", "-q", "-b", "tema");
	guardar("dos");
	guardar("tres");
	git(raiz, "checkout", "-q", "main");
	guardar("cuatro");
	const orden = (l) => l.sort((a, b) => a.nombre.localeCompare(b.nombre));
	const nuevas = orden(await leerRamas(raiz));
	assert.deepEqual(orden(await leerRamas(raiz, correrViejo)), nuevas);
	const tema = nuevas.find((r) => r.nombre === "tema");
	assert.deepEqual([tema.adelante, tema.atras, tema.sinUnir], [2, 1, 2]);
	assert.equal(nuevas.length, 3);
});
