import test from "node:test";
import { borrar } from "../lib/borrar.ts";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { ventanasParaLaBarra } from "../lib/cuentas/consumo.ts";
import { esSuscripcion } from "../lib/cuentas/lectores.ts";
import { conSesionDeClaude, hayCuentaDeClaude, vigilarUso } from "../lib/cuentas/claude.ts";

const RAIZ = new URL("../", import.meta.url);
const PI_AI = join(process.env.APPDATA ?? "", "npm", "node_modules", "@earendil-works", "pi-coding-agent", "node_modules", "@earendil-works", "pi-ai", "dist", "index.js");

test("la suscripción: un puente conocido o una cuenta conectada con /login; una API no", () => {
	assert.equal(esSuscripcion({ provider: "claude-bridge" }), true);
	assert.equal(esSuscripcion({ provider: "openai" }, () => true), true, "ChatGPT conectado con /login");
	assert.equal(esSuscripcion({ provider: "deepseek" }, () => false), false, "una clave de API");
	assert.equal(esSuscripcion({ provider: "tuberia-falsa" }), false);
	assert.equal(esSuscripcion(undefined), false);
	assert.equal(esSuscripcion({ provider: "x" }, () => { throw new Error("sin registro"); }), false);
});

test("la barra toma la ventana corta y la larga de la cuenta en uso, con su rótulo", () => {
	const c = { cuenta: "openai", nombre: "ChatGPT", via: "suscripcion", origen: "simulado", leido: 0, ventanas: [{ minutos: 10_080, uso: 12 }, { minutos: 300, uso: 30 }] };
	assert.deepEqual(ventanasParaLaBarra(c), { corta: { minutos: 300, uso: 30 }, larga: { minutos: 10_080, uso: 12 } });
	assert.deepEqual(ventanasParaLaBarra(undefined), { corta: undefined, larga: undefined }, "sin lectura: —");
	assert.deepEqual(ventanasParaLaBarra({ ...c, ventanas: undefined, via: "api", saldo: { monto: 3, moneda: "USD" } }), { corta: undefined, larga: undefined });
});

test("sin sesión de Claude Code, sus modelos no cuentan como cuenta conectada; los de otras cuentas sí", () => {
	const dir = mkdtempSync(join(tmpdir(), "claude-sesion-"));
	try {
		const modelos = [{ provider: "claude-bridge", id: "claude-opus-5-5" }, { provider: "openai-codex", id: "gpt-5.5" }];
		assert.deepEqual(conSesionDeClaude(modelos, dir).map((m) => m.provider), ["openai-codex"]);
		writeFileSync(join(dir, ".credentials.json"), "{}");
		assert.deepEqual(conSesionDeClaude(modelos, dir).map((m) => m.provider), ["claude-bridge", "openai-codex"]);
		borrar(join(dir, ".credentials.json"));
		assert.deepEqual(conSesionDeClaude(modelos, dir, "darwin").length, 2, "en macOS la sesión va en el llavero");
	} finally { borrar(dir, { carpeta: true }); }
});

test("el lector de Claude solo arranca con cuenta de Claude", () => {
	const dir = mkdtempSync(join(tmpdir(), "claude-cuenta-"));
	try {
		const claude = [{ provider: "claude-bridge" }];
		assert.equal(hayCuentaDeClaude(claude, dir), false, "sin sesión de Claude Code");
		writeFileSync(join(dir, ".credentials.json"), "{}");
		assert.equal(hayCuentaDeClaude(claude, dir), true);
		assert.equal(hayCuentaDeClaude([{ provider: "openai" }], dir), false, "sin el puente en el catálogo");
		borrar(join(dir, ".credentials.json"));
		assert.equal(hayCuentaDeClaude(claude, dir, "darwin"), true, "en macOS la sesión va en el llavero");
	} finally { borrar(dir, { carpeta: true }); }
	delete process.env.OA_USO_SIMULADO;
	const dejar = vigilarUso(() => {}, false);
	assert.equal(globalThis[Symbol.for("organizacion-agentica.uso")].detener, undefined, "sin cuenta no lee nada");
	dejar();
});

test("el gasto equivalente: solo las suscripciones de la tabla; una API ya trae su costo", { skip: !existsSync(PI_AI) && "Pi no está instalado" }, async () => {
	(await import("node:module")).registerHooks({ resolve: (e, c, sig) => (e === "@earendil-works/pi-ai" ? { url: pathToFileURL(PI_AI).href, shortCircuit: true } : sig(e, c)) });
	const { tasarRespuesta, costoPorApi, PRECIO_DE_LISTA } = await import("../lib/costo.ts");
	assert.deepEqual(PRECIO_DE_LISTA, { "claude-bridge": "anthropic" });
	const precio = { input: 1, output: 5, cacheRead: 0.1, cacheWrite: 1.25 };
	const buscar = (p) => (p === "anthropic" ? precio : undefined);
	const M = 1_000_000;
	const uso = { input: M, output: 0, cacheRead: 0, cacheWrite: 0, totalTokens: M, cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 } };
	assert.equal(tasarRespuesta({ role: "assistant", provider: "claude-bridge", model: "m", usage: uso }, buscar).usage.cost.total, 1);
	assert.equal(tasarRespuesta({ role: "assistant", provider: "tuberia-falsa", model: "m", usage: uso }, buscar), undefined);
	assert.equal(tasarRespuesta({ role: "assistant", provider: "deepseek", model: "m", usage: { ...uso, cost: { ...uso.cost, total: 0.3 } } }, buscar), undefined);
	assert.equal(costoPorApi("claude-bridge", "m", { input: 1_000_000, output: 0, cacheRead: 0, cacheWrite: 0 }, buscar), 1);
	assert.equal(costoPorApi("openai", "m", { input: 1_000_000, output: 0, cacheRead: 0, cacheWrite: 0 }, buscar), undefined);
});

test("la plantilla de instalación no fija un modelo de inicio", () => {
	const ajustes = JSON.parse(readFileSync(new URL("config/entorno/settings.json", RAIZ), "utf8"));
	assert.equal(ajustes.defaultProvider, undefined);
	assert.equal(ajustes.defaultModel, undefined);
});

test("el Nombrador no trae siglas ni ejemplos de un rubro", () => {
	const texto = readFileSync(new URL("extensions/puntos.ts", RAIZ), "utf8");
	const instrucciones = /const NOMBRADOR[\s\S]*?instrucciones:\s*"([^"\\]*(?:\\.[^"\\]*)*)"/.exec(texto)?.[1] ?? "";
	assert.ok(instrucciones.length > 100);
	assert.doesNotMatch(instrucciones, /Perú|IGV|RUC|WSP/);
	assert.match(instrucciones, /abreviaturas y siglas conocidas/);
});
