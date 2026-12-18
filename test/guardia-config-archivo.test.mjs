import test from "node:test";
import assert from "node:assert/strict";
import { resolve } from "node:path";
import { escribeFueraDeLaZona, escriturasDelComando, rutaDeLaConsola } from "../lib/guardia.ts";

const proyecto = resolve("proyecto-de-prueba");
const casa = resolve("casa-de-prueba");
const temporal = resolve("temporal-de-prueba");
const fuera = (comando) =>
	escriturasDelComando(comando).filter((r) => escribeFueraDeLaZona(rutaDeLaConsola(r, temporal, casa), { cwd: proyecto, zona: proyecto, temporal }));

test("git config --file que escribe fuera del proyecto pide el clic", () => {
	for (const c of [
		"git config --file ~/.gitconfig user.name Otra",
		"git config -f $HOME/.gitconfig --add safe.directory '*'",
		`git config --file=${casa.replace(/\\/g, "/")}/.gitconfig user.email otra@ejemplo.com`,
		"git config set --file ~/.config/git/config user.name Otra",
		"git config --file ~/.gitconfig --unset safe.directory",
		"git -C ../otro config -f .git/config user.name Otra",
	]) assert.ok(fuera(c).length > 0, c);
});

test("escribir con ~ o $HOME es escribir fuera del proyecto", () => {
	for (const c of ["echo x >> ~/.bashrc", "cp notas.txt $HOME/.gitconfig", "tee ${HOME}/notas.txt", "touch ~"]) assert.ok(fuera(c).length > 0, c);
});

test("leer con git config --file, o escribir dentro del proyecto, no pide nada", () => {
	for (const c of [
		"git config --file ~/.gitconfig user.name",
		"git config --file ~/.gitconfig --get user.email",
		"git config -f ~/.gitconfig --list",
		"git config get --file ~/.gitconfig user.name",
		"git config -f .gitmodules submodule.memoria.url https://ejemplo.com/memoria.git",
		"git config user.name Otra",
		"echo x > notas/hoy.txt",
		"echo x > ~notas.txt",
	]) assert.deepEqual(fuera(c), [], c);
});
