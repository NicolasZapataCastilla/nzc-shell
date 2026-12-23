import test from "node:test";
import assert from "node:assert/strict";
import { analizar, peor } from "../lib/guardia.ts";

const nivel = (comando) => peor(analizar(comando).hallazgos);

test("cambiar la configuración global o del sistema de Git pregunta siempre, también en YOLO", () => {
	for (const c of [
		"git config --global --add safe.directory '*'",
		"git config --global user.email otra@ejemplo.com",
		'git config --global alias.st "status -sb"',
		"git config --global --unset safe.directory",
		"git config --global --unset-all safe.directory",
		"git config --global --replace-all safe.directory /c/otra",
		"git config --global --remove-section alias",
		"git config --global --rename-section alias atajos",
		"git config --global --edit",
		"git config --global -e",
		"git config --system credential.helper store",
		"git config set --global user.name Otra",
		"git config unset --global safe.directory",
		"git config --global --type bool core.autocrlf true",
		"git -C /c/proyecto config --global init.defaultBranch main",
		'bash -c "git config --global --add safe.directory /c/otra"',
	]) assert.equal(nivel(c), "siempre", c);
});

test("leer la configuración global de Git y cambiar la del proyecto no pide nada", () => {
	for (const c of [
		"git config --global user.name",
		"git config --global --get user.email",
		"git config --global --get-all safe.directory",
		"git config --global --get-regexp alias",
		"git config --global --list",
		"git config --global -l",
		"git config --global --list --show-origin",
		"git config --global --type bool core.autocrlf",
		"git config get --global user.name",
		"git config list --global",
		"git config user.email otra@ejemplo.com",
		"git config --local core.autocrlf false",
	]) assert.equal(nivel(c), undefined, c);
});

test("los hooks siguen bloqueados también con --global", () => {
	assert.equal(nivel("git config --global core.hooksPath ''"), "bloqueo");
	assert.equal(nivel("git config --global --unset core.hooksPath"), "bloqueo");
});
