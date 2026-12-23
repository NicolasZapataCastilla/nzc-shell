import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const RAIZ = fileURLToPath(new URL("..", import.meta.url));

const archivos = (carpeta) =>
	readdirSync(carpeta, { withFileTypes: true }).flatMap((e) => {
		const ruta = join(carpeta, e.name);
		if (e.isDirectory()) return e.name === "node_modules" || e.name === "test" ? [] : archivos(ruta);
		return /\.(ts|mjs|js)$/.test(e.name) ? [ruta] : [];
	});

function llamadas(texto) {
	const salida = [];
	for (const m of texto.matchAll(/\bexec(?:File)?Sync\(/g)) {
		let i = m.index + m[0].length;
		for (let abiertos = 1; abiertos > 0 && i < texto.length; i++) abiertos += texto[i] === "(" ? 1 : texto[i] === ")" ? -1 : 0;
		salida.push({ linea: texto.slice(0, m.index).split("\n").length, codigo: texto.slice(m.index, i) });
	}
	return salida;
}

test("ningún programa que se espera escribe sus errores en la pantalla: cada execFileSync dice su stdio", () => {
	const sueltas = [];
	for (const archivo of ["extensions", "lib", "memoriam/pi"].flatMap((c) => archivos(join(RAIZ, c)))) {
		const texto = readFileSync(archivo, "utf8");
		for (const { linea, codigo } of llamadas(texto)) {
			const conOpciones = /\bopciones\)$/.test(codigo) && /const opciones = \{[^\n]*stdio:/.test(texto);
			if (!codigo.includes("stdio") && !conOpciones) sueltas.push(`${relative(RAIZ, archivo)}:${linea}`);
		}
	}
	assert.deepEqual(sueltas, []);
});

test("lo que PowerShell escribe por el canal de errores no llega a la pantalla", { skip: process.platform !== "win32" }, () => {
	const lib = JSON.stringify(pathToFileURL(join(RAIZ, "lib", "mover-a-monolitico.ts")).href);
	const guion = JSON.stringify("Write-Progress -Activity 'Copiando' -Status 'uno'\n[Console]::Error.WriteLine('ruido')\n'si'");
	const r = spawnSync(process.execPath, ["--no-warnings", "--input-type=module", "-e", `const M = await import(${lib}); process.stdout.write(M.preguntarAPowerShell(${guion}, 30000));`], { encoding: "utf8", windowsHide: true });
	assert.equal(r.stdout, "si");
	assert.equal(r.stderr, "");
});
