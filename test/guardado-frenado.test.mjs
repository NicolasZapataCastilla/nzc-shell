import test from "node:test";
import { borrar } from "../lib/borrar.ts";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { guardar, GuardadoFrenado, textoDelControl } from "../lib/puntos.ts";

const HOOKS = fileURLToPath(new URL("../config/git-hooks", import.meta.url));
const CONFIG = { GIT_CONFIG_COUNT: "3", GIT_CONFIG_KEY_0: "core.hooksPath", GIT_CONFIG_VALUE_0: HOOKS, GIT_CONFIG_KEY_1: "user.name", GIT_CONFIG_VALUE_1: "Prueba", GIT_CONFIG_KEY_2: "user.email", GIT_CONFIG_VALUE_2: "prueba@local" };
const claveFalsa = () => "sk-" + "Ab1".repeat(11);

function conEntorno(extra, fn) {
	const antes = { ...process.env };
	Object.assign(process.env, CONFIG, extra);
	return fn().finally(() => {
		for (const k of Object.keys(process.env)) if (!(k in antes)) delete process.env[k];
		Object.assign(process.env, antes);
	});
}

function repoNuevo() {
	const dir = mkdtempSync(join(tmpdir(), "guardado-"));
	execFileSync("git", ["init", "-q", "-b", "main"], { cwd: dir });
	execFileSync("git", ["-c", "user.name=P", "-c", "user.email=p@l", "commit", "-q", "--allow-empty", "-m", "inicio"], { cwd: dir });
	return dir;
}

test("textoDelControl quita el comando de Git, los colores y los avisos de saltos de línea", () => {
	const salida = "Command failed: git commit -q -m x\nwarning: in the working copy of 'a.ts', LF will be replaced by CRLF the next time Git touches it\n\n\n\u001b[31m✖ No se guarda.\u001b[0m\n  * a.ts:1\n";
	assert.equal(textoDelControl(salida), "✖ No se guarda.\n  * a.ts:1");
});

test("un guardado con clave lanza GuardadoFrenado con el motivo limpio", async () => {
	const dir = repoNuevo();
	try {
		writeFileSync(join(dir, "config.txt"), `DEEPSEEK_API_KEY=${claveFalsa()}\n`);
		await conEntorno({}, async () => {
			await assert.rejects(guardar(dir, "con clave"), (e) => {
				assert.ok(e instanceof GuardadoFrenado);
				assert.match(e.motivo, /lleva una clave/);
				assert.match(e.motivo, /config\.txt:1/);
				assert.doesNotMatch(e.motivo, /Command failed|warning: in the working copy/);
				return true;
			});
		});
	} finally {
		borrar(dir, { carpeta: true });
	}
});

test("un guardado que pasa con un aviso del control lo entrega a alAvisar", async () => {
	const dir = repoNuevo();
	const vacia = mkdtempSync(join(tmpdir(), "sin-herramientas-"));
	try {
		writeFileSync(join(dir, "tsconfig.json"), JSON.stringify({ compilerOptions: { noEmit: true }, include: ["*.ts"] }));
		writeFileSync(join(dir, "a.ts"), "export const a = 1;\n");
		const avisos = [];
		await conEntorno({ NZC_REVISION_HERRAMIENTAS: vacia }, async () => {
			const commit = await guardar(dir, "con aviso", (a) => avisos.push(a));
			assert.ok(commit);
		});
		assert.equal(avisos.length, 1);
		assert.match(avisos[0], /^⚠ Revisión del código: falta TypeScript/);
	} finally {
		borrar(dir, { carpeta: true });
		borrar(vacia, { carpeta: true });
	}
});
