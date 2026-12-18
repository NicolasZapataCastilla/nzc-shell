import test from "node:test";
import { borrar } from "../lib/borrar.ts";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { actualizarPuestos } from "../config/pi/actualizar-puestos.mjs";

test("actualiza lo que la persona no cambió y respeta lo suyo", () => {
	const raiz = mkdtempSync(join(tmpdir(), "nzc-puestos-repo-"));
	const pi = mkdtempSync(join(tmpdir(), "nzc-puestos-pi-"));
	const git = (...a) => execFileSync("git", ["-c", "user.name=P", "-c", "user.email=p@l", "-c", "core.hooksPath=", ...a], { cwd: raiz, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
	const agentes = join(raiz, "config", "entorno", "agents");
	try {
		mkdirSync(agentes, { recursive: true });
		mkdirSync(join(pi, "agents"));
		git("init", "-q", "-b", "main");
		writeFileSync(join(agentes, "verificador.md"), "versión 1\n");
		writeFileSync(join(agentes, "trabajador.md"), "trabajador 1\n");
		writeFileSync(join(agentes, "explorador.md"), "explorador 1\n");
		git("add", "-A");
		git("commit", "-q", "-m", "uno");
		writeFileSync(join(pi, "agents", "verificador.md"), "versión 1\r\n");
		writeFileSync(join(pi, "agents", "trabajador.md"), "trabajador 1, con mi ajuste\n");
		writeFileSync(join(pi, "agents", "explorador.md"), "explorador 1\n");
		writeFileSync(join(agentes, "verificador.md"), "versión 2 con FINDINGS\n");
		writeFileSync(join(agentes, "trabajador.md"), "trabajador 2\n");
		writeFileSync(join(agentes, "nuevo.md"), "nuevo\n");
		git("add", "-A");
		git("commit", "-q", "-m", "dos");
		const r = actualizarPuestos(pi, raiz);
		assert.deepEqual(r.actualizados, ["verificador.md"], "era igual a una versión anterior");
		assert.deepEqual(r.propios, ["trabajador.md"], "la persona lo cambió");
		assert.deepEqual(r.iguales, ["explorador.md"]);
		assert.equal(readFileSync(join(pi, "agents", "verificador.md"), "utf8"), "versión 2 con FINDINGS\n");
		assert.equal(readFileSync(join(pi, "agents", "trabajador.md"), "utf8"), "trabajador 1, con mi ajuste\n", "lo de la persona no se toca");
		assert.throws(() => readFileSync(join(pi, "agents", "nuevo.md")), "el nuevo lo copia el instalador, no esta pieza");
		assert.deepEqual(actualizarPuestos(pi, raiz).actualizados, [], "repetir no cambia nada");
	} finally {
		borrar(raiz, { carpeta: true });
		borrar(pi, { carpeta: true });
	}
});

test("sin carpeta de puestos no hace nada", () => {
	const pi = mkdtempSync(join(tmpdir(), "nzc-puestos-vacio-"));
	try {
		assert.deepEqual(actualizarPuestos(pi), { actualizados: [], propios: [], iguales: [] });
	} finally {
		borrar(pi, { carpeta: true });
	}
});
