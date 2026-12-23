import test from "node:test";
import assert from "node:assert/strict";
import { analizar, peor } from "../lib/guardia.ts";

const nivel = (comando) => peor(analizar(comando).hallazgos);

test("git, docker, bases de datos e intérpretes dentro de cmd /c pasan por sus reglas, como en bash", () => {
	for (const [c, esperado] of [
		["cmd /c git push --force", "siempre"],
		['cmd /c "git reset --hard"', "siempre"],
		["cmd //c git clean -fd", "siempre"],
		["cmd /k git push origin +main", "siempre"],
		['cmd /c "cd C:\\proyecto && git reset --hard"', "siempre"],
		["cmd /c git push ^--force origin main", "siempre"],
		["cmd /c git config --global user.name Otra", "siempre"],
		['cmd /c git commit --no-verify -m "x"', "bloqueo"],
		["cmd /c git branch -D vieja", "preguntar"],
		["cmd /c docker compose down -v", "preguntar"],
		["cmd /c dropdb tienda", "siempre"],
		['cmd /c bash -c "git reset --hard"', "siempre"],
		['cmd /c powershell -Command "Remove-Item -Recurse C:\\proyecto\\salida"', "preguntar"],
		["cmd /c for %f in (a b) do git reset --hard", "siempre"],
		["cmd /c if exist listo.txt git push --force", "siempre"],
		["cmd /c cmd /c git push --force", "siempre"],
	]) assert.equal(nivel(c), esperado, c);
});

test("un commit dentro de cmd /c se revisa por marcas de conflicto", () => {
	assert.deepEqual(analizar('cmd /c git commit -am "x"').commits, [{ todo: true }]);
});

test("lo que ya funcionaba dentro de cmd /c sigue igual", () => {
	for (const [c, esperado] of [
		["cmd /c git status", undefined],
		["cmd /c git push origin main", undefined],
		["cmd /c dir", undefined],
		["cmd /c echo git push --force", undefined],
		["cmd /c type .env", "bloqueo"],
		["cmd /c rd /s /q C:\\", "bloqueo"],
		["cmd /c rd /s /q build", "preguntar"],
		["cmd /c format D:", "bloqueo"],
	]) assert.equal(nivel(c), esperado, c);
});
