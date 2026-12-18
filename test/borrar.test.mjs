import test from "node:test";
import assert from "node:assert/strict";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from "node:fs";
import { rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { borrar } from "../lib/borrar.ts";

const base = mkdtempSync(join(tmpdir(), "prueba-borrar-"));
test.after(() => rm(base, { recursive: true, force: true }));

test("borra una carpeta con tilde y todo lo que tiene", () => {
	const carpeta = join(base, "Común");
	mkdirSync(join(carpeta, "conexión", "año"), { recursive: true });
	writeFileSync(join(carpeta, "conexión", "año", "nota.txt"), "x");
	borrar(carpeta, { carpeta: true });
	assert.equal(existsSync(carpeta), false);
});

test("borra un archivo con tilde en la ruta", () => {
	const carpeta = join(base, "Ñandú");
	mkdirSync(carpeta);
	const archivo = join(carpeta, "índice.json");
	writeFileSync(archivo, "{}");
	borrar(archivo);
	assert.equal(existsSync(archivo), false);
	assert.equal(existsSync(carpeta), true);
});

test("una carpeta sin { carpeta: true } da error y queda entera", () => {
	const carpeta = join(base, "sin-pedir");
	mkdirSync(carpeta);
	writeFileSync(join(carpeta, "a.txt"), "x");
	assert.throws(() => borrar(carpeta), { code: "EISDIR" });
	assert.equal(existsSync(join(carpeta, "a.txt")), true);
});

test("lo que no existe no da error", () => {
	assert.doesNotThrow(() => borrar(join(base, "no-existe", "tampoco")));
});

test("borra un archivo de solo lectura (como los de .git)", () => {
	const carpeta = join(base, "git-común", ".git", "objects");
	mkdirSync(carpeta, { recursive: true });
	const objeto = join(carpeta, "ab12");
	writeFileSync(objeto, "x");
	chmodSync(objeto, 0o444);
	borrar(join(base, "git-común"), { carpeta: true });
	assert.equal(existsSync(join(base, "git-común")), false);
});

test("un enlace a una carpeta se quita sin vaciar la carpeta a la que apunta", () => {
	const destino = join(base, "destino-común");
	mkdirSync(destino);
	writeFileSync(join(destino, "valioso.txt"), "no se borra");
	const dentro = join(base, "con-enlace");
	mkdirSync(dentro);
	symlinkSync(destino, join(dentro, "propósitos"), "junction");
	borrar(dentro, { carpeta: true });
	assert.equal(existsSync(dentro), false);
	assert.equal(existsSync(join(destino, "valioso.txt")), true);
});
