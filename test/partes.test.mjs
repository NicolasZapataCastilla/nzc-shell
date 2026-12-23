import test from "node:test";
import { borrar } from "../lib/borrar.ts";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { agregarParte, conectarParte, parteDeLaCarpeta, partesDeLaFicha, partesEnElDisco, partesEnTexto, perfilesDelCatalogo } from "../lib/partes.ts";

const git = (cwd, ...a) => execFileSync("git", a, { cwd, encoding: "utf8" }).trim();
process.env.GIT_AUTHOR_NAME ??= "P";
process.env.GIT_AUTHOR_EMAIL ??= "p@l";
process.env.GIT_COMMITTER_NAME ??= "P";
process.env.GIT_COMMITTER_EMAIL ??= "p@l";

function proyecto() {
	const base = mkdtempSync(join(tmpdir(), "partes-"));
	const c = join(base, "26_12_N01 Ejemplo");
	mkdirSync(c);
	writeFileSync(join(c, "proyecto.json"), JSON.stringify({ nombre: "26_12_N01 Ejemplo", codigo: "26_12_N01", creado: 1 }));
	return { base, c };
}

test("el catálogo de perfiles da los nombres que sirven, sin repetir; sin catálogo, ninguno", () => {
	const base = mkdtempSync(join(tmpdir(), "catalogo-"));
	try {
		const archivo = join(base, "perfiles.json");
		assert.deepEqual(perfilesDelCatalogo(archivo), [], "sin archivo: ninguno");
		writeFileSync(archivo, JSON.stringify({ perfiles: [{ nombre: "Análisis", descripcion: "Mira los datos" }, { nombre: "análisis" }, { nombre: "a/b" }, { nombre: "0_Memoria" }, { nombre: "  Revisión  " }, { otro: 1 }] }));
		assert.deepEqual(perfilesDelCatalogo(archivo), [{ nombre: "Análisis", descripcion: "Mira los datos" }, { nombre: "Revisión" }]);
	} finally {
		borrar(base, { carpeta: true });
	}
});

test("agregar una parte: carpeta con el nombre del perfil, sin número, con su Git, su AGENTS.md y la memoria del proyecto, anotada en la ficha", async () => {
	const { base, c } = proyecto();
	try {
		const ruta = await agregarParte(c, { nombre: "Análisis", perfil: "Análisis" });
		assert.equal(ruta, join(c, "Análisis"));
		assert.ok(existsSync(join(ruta, ".git")));
		assert.equal(git(ruta, "log", "--format=%s"), "Inicio del proyecto");
		assert.match(readFileSync(join(ruta, "AGENTS.md"), "utf8"), /^# Análisis · 26_12_N01 Ejemplo\n/);
		assert.ok(!existsSync(join(ruta, "CLAUDE.md")));
		assert.equal(JSON.parse(readFileSync(join(ruta, ".engram", "config.json"), "utf8")).project_name, "26_12_N01 Ejemplo");
		assert.deepEqual(partesDeLaFicha(c), { Análisis: { perfil: "Análisis", recibeDe: [] } });
		assert.deepEqual(partesEnElDisco(c), ["Análisis"]);
	} finally {
		borrar(base, { carpeta: true });
	}
});

test("las conexiones se declaran: la segunda parte no recibe nada de la primera si no se marca", async () => {
	const { base, c } = proyecto();
	try {
		await agregarParte(c, { nombre: "Análisis", perfil: "Análisis" });
		await agregarParte(c, { nombre: "Revisión", perfil: "Revisión" });
		assert.deepEqual(partesDeLaFicha(c).Revisión.recibeDe, [], "crearla después no la conecta");
		await agregarParte(c, { nombre: "Diseño", recibeDe: ["Análisis", "Análisis"] });
		assert.deepEqual(partesDeLaFicha(c).Diseño, { recibeDe: ["Análisis"] }, "sin perfil (nombre escrito) y sin repetidos");
		conectarParte(c, "Revisión", ["Análisis", "Diseño"]);
		assert.deepEqual(partesDeLaFicha(c).Revisión, { perfil: "Revisión", recibeDe: ["Análisis", "Diseño"] }, "cambiar las conexiones conserva el perfil");
		conectarParte(c, "Revisión", []);
		assert.deepEqual(partesDeLaFicha(c).Revisión.recibeDe, [], "y se pueden quitar");
		assert.deepEqual(partesEnTexto(c), ["Análisis (perfil Análisis); no recibe el resultado de otra parte", "Diseño; recibe el resultado de: Análisis", "Revisión (perfil Revisión); no recibe el resultado de otra parte"]);
	} finally {
		borrar(base, { carpeta: true });
	}
});

test("no se crea ni se conecta lo que no corresponde", async () => {
	const { base, c } = proyecto();
	try {
		await agregarParte(c, { nombre: "Análisis" });
		await assert.rejects(agregarParte(c, { nombre: "Análisis" }), /Ya existe/);
		await assert.rejects(agregarParte(c, { nombre: "a/b" }), /no sirve/);
		await assert.rejects(agregarParte(c, { nombre: "0_Memoria" }), /no sirve/);
		await assert.rejects(agregarParte(c, { nombre: "Otra", recibeDe: ["No existe"] }), /No existe la parte/);
		assert.ok(!existsSync(join(c, "Otra")), "una conexión mala no deja la carpeta a medias");
		assert.throws(() => conectarParte(c, "Análisis", ["Análisis"]), /su propio resultado/);
		assert.throws(() => conectarParte(c, "Fantasma", []), /No existe la parte/);
		await assert.rejects(agregarParte(join(base, "sin ficha"), { nombre: "X" }), /no es la carpeta de un proyecto/);
	} finally {
		borrar(base, { carpeta: true });
	}
});

test("la parte de una carpeta: la de la parte, la de un worktree dentro de ella, y ninguna fuera de las partes", () => {
	const { base, c } = proyecto();
	try {
		for (const n of ["Sistema", "0_Memoria"]) {
			mkdirSync(join(c, n));
			git(join(c, n), "init", "-q");
		}
		mkdirSync(join(c, "Sistema", "worktrees", "proposito-1"), { recursive: true });
		assert.equal(parteDeLaCarpeta(c, join(c, "Sistema")), "Sistema");
		assert.equal(parteDeLaCarpeta(c, join(c, "Sistema", "worktrees", "proposito-1")), "Sistema");
		assert.equal(parteDeLaCarpeta(c, c), undefined, "la carpeta del proyecto no es una parte");
		assert.equal(parteDeLaCarpeta(c, join(c, "0_Memoria")), undefined, "la memoria no es una parte");
		assert.equal(parteDeLaCarpeta(c, join(base, "otra")), undefined, "fuera del proyecto");
	} finally {
		borrar(base, { carpeta: true });
	}
});
