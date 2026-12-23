import test from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { execFileSync, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const RAIZ = fileURLToPath(new URL("..", import.meta.url));
const BIOME = join(RAIZ, "config", "revision", "node_modules", "@biomejs", "biome", "bin", "biome");
const CODIGO = /\.(ts|tsx|mts|cts|js|jsx|mjs|cjs)$/i;

function codigoGuardado(repo) {
	const salida = execFileSync("git", ["ls-files", "-z"], { cwd: repo, encoding: "utf8" });
	return salida.split("\0").filter((a) => CODIGO.test(a));
}

function revisadosPorBiome(repo) {
	const r = spawnSync(process.execPath, [BIOME, "lint", "--colors=off", "--verbose", "--max-diagnostics=0"], { cwd: repo, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
	const texto = (r.stdout ?? "") + (r.stderr ?? "");
	const bloque = texto.split("Files processed:")[1]?.split(/VERBOSE|Files fixed:/)[0] ?? "";
	return new Set([...bloque.matchAll(/^\s*- (.+?)\s*$/gm)].map((m) => m[1].replaceAll("\\", "/")));
}

function sinRevisar(repo, alcance) {
	const revisados = revisadosPorBiome(repo);
	return codigoGuardado(repo).filter((a) => alcance.test(a) && !revisados.has(a));
}

const hayBiome = existsSync(BIOME);

test("nzc-shell: Biome revisa todo su código guardado, también los .mjs de config y de las pruebas", { skip: !hayBiome && "falta Biome (instalar.ps1)" }, () => {
	assert.deepEqual(sinRevisar(RAIZ, /./), []);
});

const MEMORIAM = join(RAIZ, "memoriam");
test("Memoriam: Biome revisa todo el código del paquete de Pi, también los .js y las pruebas", { skip: (!hayBiome && "falta Biome") || (!existsSync(join(MEMORIAM, "biome.json")) && "falta el submódulo memoriam") }, () => {
	assert.deepEqual(sinRevisar(MEMORIAM, /^pi\//), []);
});
