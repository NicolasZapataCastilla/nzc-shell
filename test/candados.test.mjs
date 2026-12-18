import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const RAIZ = join(import.meta.dirname, "..");
const leerJson = (ruta) => JSON.parse(readFileSync(ruta, "utf8"));
const CANDADOS = { web: "pi-web-access", claude: "pi-claude-bridge" };
const candado = (id) => ({ pj: leerJson(join(RAIZ, "config", "instalacion", "candados", id, "package.json")), lock: leerJson(join(RAIZ, "config", "instalacion", "candados", id, "package-lock.json")) });

test("cada candado de paquetes corresponde a su package.json, y los ajustes de Pi y el instalador piden las mismas versiones", () => {
	const { bajadas } = leerJson(join(RAIZ, "config", "instalacion", "bajadas.json"));
	const ajustes = leerJson(join(RAIZ, "config", "entorno", "settings.json")).packages.filter((p) => p.startsWith("npm:")).sort();
	const esperados = [];
	for (const [id, paquete] of Object.entries(CANDADOS)) {
		const { pj, lock } = candado(id);
		assert.deepEqual(Object.keys(pj.dependencies), [paquete], `${id}: un solo paquete`);
		assert.deepEqual(lock.packages[""].dependencies, pj.dependencies, `${id}: el candado corresponde a su package.json`);
		const version = pj.dependencies[paquete];
		assert.match(version, /^\d+\.\d+\.\d+$/, `${paquete} con versión exacta`);
		assert.equal(lock.packages[`node_modules/${paquete}`].version, version, `${paquete} en el candado`);
		esperados.push(`npm:${paquete}@${version}`);
		const bajada = bajadas.find((b) => b.id === id);
		assert.equal(bajada.candado, `config/instalacion/candados/${id}`, `el instalador instala el candado ${id}`);
		assert.ok(bajada.nombre.includes(`${paquete} ${version}`), `el plan nombra ${paquete} ${version}`);
	}
	assert.deepEqual(ajustes, esperados.sort(), "config/entorno/settings.json");
	assert.equal(bajadas.find((b) => b.id === "web").cuando, "siempre", "la búsqueda web es del núcleo");
	assert.equal(bajadas.find((b) => b.id === "claude").cuando, "claude", "el puente de Claude es un extra");
});

test("las piezas que comparten los dos candados son las mismas, con su versión y su huella, y el programa de Claude va solo en el suyo", () => {
	const web = candado("web").lock.packages;
	const claude = candado("claude").lock.packages;
	for (const [ruta, pieza] of Object.entries(web)) {
		if (!ruta || !claude[ruta]) continue;
		assert.equal(claude[ruta].version, pieza.version, ruta);
		assert.equal(claude[ruta].integrity, pieza.integrity, ruta);
	}
	assert.ok(claude["node_modules/@anthropic-ai/claude-agent-sdk"], "el candado de Claude trae su programa");
	assert.equal(Object.keys(web).some((r) => r.includes("claude-agent-sdk") || r.endsWith("/pi-claude-bridge")), false, "el del núcleo, no");
});

test("el instalador deja Node.js, Pi y la letra fijos, sin winget ni instalaciones globales", () => {
	const instalador = readFileSync(join(RAIZ, "instalar.ps1"), "utf8");
	const guia = readFileSync(join(RAIZ, "docs", "instalacion.md"), "utf8");
	const { bajadas } = leerJson(join(RAIZ, "config", "instalacion", "bajadas.json"));
	const node = bajadas.find((b) => b.id === "node");
	assert.match(node.url, /^https:\/\/nodejs\.org\/dist\/v24\.11\.1\/node-v24\.11\.1-win-x64\.zip$/);
	assert.match(node.sha256, /^[0-9a-f]{64}$/);
	assert.ok(guia.includes("Node.js 24.11.1"), "la guía nombra el mismo Node.js");
	const pi = leerJson(join(RAIZ, "config", "instalacion", "candados", "pi", "package.json"));
	assert.deepEqual(pi.dependencies, { "@earendil-works/pi-coding-agent": "1.5.0" });
	assert.doesNotMatch(instalador, /winget install|npm(\.cmd)? install -g|claude\.ai\/install\.ps1/, "nada con winget, npm global ni el instalador de Claude Code");
	const letra = bajadas.find((b) => b.id === "letra");
	assert.equal(letra.url, "https://github.com/JetBrains/JetBrainsMono/releases/download/v2.304/JetBrainsMono-2.304.zip");
	assert.equal(letra.sha256, "6f6376c6ed2960ea8a963cd7387ec9d76e3f629125bc33d1fdcd7eb7012f7bbf", "la huella de JetBrains Mono 2.304");
	assert.ok(guia.includes("JetBrains Mono 2.304"), "la guía nombra la misma letra");
});

test("el instalador ya no suma al PATH la carpeta global de npm ni la de Claude Code", () => {
	const instalador = readFileSync(join(RAIZ, "instalar.ps1"), "utf8");
	assert.doesNotMatch(instalador, /npm\.cmd prefix -g|SumarCarpeta|\.local\\bin/);
});

test("el instalador sigue en PowerShell de 64 bits", () => {
	const instalador = readFileSync(join(RAIZ, "instalar.ps1"), "utf8");
	const relanzar = instalador.indexOf("-not [Environment]::Is64BitProcess");
	assert.ok(relanzar > 0 && relanzar < instalador.indexOf("Paso \"1. Programas propios"), "antes del paso 1");
	assert.ok(instalador.includes("'sysnative\\WindowsPowerShell\\v1.0\\powershell.exe') @argumentos"), "con las mismas opciones");
});
