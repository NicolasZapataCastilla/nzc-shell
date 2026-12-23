import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { leerPedidos } from "../lib/pr.ts";
import { borrar } from "../lib/borrar.ts";

const RAIZ = join(import.meta.dirname, "..");
const git = (cwd, ...args) => execFileSync("git", args, { cwd, encoding: "utf8", windowsHide: true });

function repositorio() {
	const dir = mkdtempSync(join(tmpdir(), "pestaña unir "));
	git(dir, "init", "-q", "-b", "main");
	git(dir, "config", "user.email", "prueba@example.com");
	git(dir, "config", "user.name", "Prueba");
	writeFileSync(join(dir, "notas.md"), "notas\n");
	git(dir, "add", ".");
	git(dir, "commit", "-q", "-m", "inicio");
	git(dir, "checkout", "-q", "-b", "proposito-semana");
	writeFileSync(join(dir, "plan.md"), "plan\n");
	git(dir, "add", ".");
	git(dir, "commit", "-q", "-m", "plan de la semana");
	git(dir, "checkout", "-q", "main");
	return dir;
}

test("sin remoto, o con uno que no es de GitHub, la pestaña UNIR no trae la sección de GitHub; las uniones siguen", async () => {
	const dir = repositorio();
	try {
		const sinRemoto = await leerPedidos(dir);
		assert.equal(sinRemoto?.github, undefined, "sin remoto no hay sección de GitHub");
		assert.deepEqual(sinRemoto?.pedidos.map((p) => p.rama), ["proposito-semana"], "la rama con trabajo nuevo se puede unir");
		git(dir, "remote", "add", "origin", "https://gitlab.com/ejemplo/proyecto.git");
		assert.equal((await leerPedidos(dir))?.github, undefined, "con un remoto que no es de GitHub tampoco");
	} finally {
		borrar(dir, { carpeta: true });
	}
});

test("la pestaña se llama UNIR y las cinco de arriba caben enteras en el panel", () => {
	const explorador = readFileSync(join(RAIZ, "extensions", "explorador.ts"), "utf8");
	assert.match(explorador, /\{ id: "pr", nombre: "UNIR", corto: "UNIR" \}/);
	const ancho = Number(explorador.match(/^const ANCHO = (\d+);/m)[1]);
	const nombres = [...explorador.matchAll(/^\t\{ id: "(?:archivos|git|memoria|orquestacion|pr)", nombre: "([^"]+)"/gm)].map((m) => m[1]);
	assert.equal(nombres.length, 5);
	const largo = 1 + nombres.reduce((s, n) => s + n.length + 2, 0);
	assert.ok(largo <= ancho, `las pestañas ocupan ${largo} de ${ancho} columnas`);
});

test("ningún texto para la persona nombra todavía la pestaña PR", () => {
	const lugares = [["README.md"], ["lib"], ["extensions"], ["docs"], ["docs", "manual"]];
	const conPR = [];
	for (const partes of lugares) {
		const ruta = join(RAIZ, ...partes);
		const archivos = partes[0] === "README.md" ? [ruta] : readdirSync(ruta).filter((a) => /\.(md|ts)$/.test(a)).map((a) => join(ruta, a));
		for (const archivo of archivos) {
			const texto = readFileSync(archivo, "utf8");
			if (/\bPR\b/.test(texto)) conPR.push(archivo);
		}
	}
	assert.deepEqual(conPR, []);
});
