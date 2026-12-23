import test from "node:test";
import assert from "node:assert/strict";
import { analizar, peor } from "../lib/guardia.ts";

const nivel = (comando) => peor(analizar(comando).hallazgos);

test("saltarse los hooks queda bloqueado para el agente", () => {
	for (const c of [
		'git commit --no-verify -m "x"',
		'git commit -n -m "x"',
		'git commit -anm "x"',
		"git push --no-verify origin main",
		"git -c core.hooksPath=/dev/null commit -m x",
		"git config --global core.hooksPath ''",
		"git config --unset core.hooksPath",
		"git config core.hooksPath otra",
		"git config --local -- core.hooksPath -otra",
		'bash -c "git commit --no-verify -m x"',
	]) assert.equal(nivel(c), "bloqueo", c);
});

test("guardar y subir normal no pide nada", () => {
	for (const c of ['git commit -m "Ajuste del recorrido"', "git push origin main", "git push -n origin main", "git config user.name", "git config core.hooksPath", "git config --get core.hooksPath"]) {
		assert.equal(nivel(c), undefined, c);
	}
});
