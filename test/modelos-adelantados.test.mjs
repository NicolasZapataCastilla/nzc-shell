import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { borrar } from "../lib/borrar.ts";
import { ADELANTADOS_DE_ANTHROPIC, archivoDelCatalogo, conAdelantados, preciosAlDia, conCatalogoAlDia, leerCatalogoAlDia, traerCatalogoAlDia } from "../lib/modelos-adelantados.ts";
import { modelosRecientes } from "../lib/modelos-recientes.ts";

const opus55 = { id: "claude-opus-5-5", name: "Claude Opus 5.5", contextWindow: 1000000, maxTokens: 128000, cost: { input: 4, output: 20 } };
const sonnet55 = { id: "claude-sonnet-5-5", name: "Claude Sonnet 5.5", contextWindow: 1000000, maxTokens: 128000, cost: { input: 2, output: 10 } };

test("Opus 5.6 y Sonnet 5.6 se suman con la ficha de su 5.5, con su id y su nombre", () => {
	const r = conAdelantados([opus55, sonnet55]);
	assert.deepEqual(r.map((m) => m.id), ["claude-opus-5-5", "claude-sonnet-5-5", "claude-opus-5-6", "claude-sonnet-5-6"]);
	assert.deepEqual(r[2], { ...opus55, id: "claude-opus-5-6", name: "Claude Opus 5.6" });
	assert.deepEqual(r[3], { ...sonnet55, id: "claude-sonnet-5-6", name: "Claude Sonnet 5.6" });
	assert.equal(opus55.id, "claude-opus-5-5", "la ficha de la 5.5 no cambia");
});

test("si el catálogo de Pi ya trae el modelo, manda su ficha y no se repite", () => {
	const propio = { ...opus55, id: "claude-opus-5-6", name: "Claude Opus 5.6", contextWindow: 1 };
	const r = conAdelantados([opus55, propio, sonnet55]);
	assert.equal(r.filter((m) => m.id === "claude-opus-5-6").length, 1);
	assert.equal(r.find((m) => m.id === "claude-opus-5-6").contextWindow, 1);
});

test("sin el modelo de su familia en el catálogo, no se inventa la ficha", () => {
	assert.deepEqual(conAdelantados([sonnet55]).map((m) => m.id), ["claude-sonnet-5-5", "claude-sonnet-5-6"]);
	assert.deepEqual(conAdelantados([]), []);
});

test("cada adelantado nombra un modelo de la misma familia", () => {
	for (const a of ADELANTADOS_DE_ANTHROPIC) assert.equal(a.id.split("-")[1], a.como.split("-")[1]);
});

const ficha = (id, extra = {}) => ({ id, name: id, reasoning: true, input: ["text", "image"], contextWindow: 1000000, maxTokens: 128000, thinkingLevelMap: { off: null, high: "high" }, ...extra });
const respuesta = (cuerpo, { status = 200, etag } = {}) => new Response(status === 304 ? null : typeof cuerpo === "string" ? cuerpo : JSON.stringify(cuerpo), { status, headers: etag ? { etag } : {} });
const enCarpeta = (t) => {
	const dir = mkdtempSync(join(tmpdir(), "nzc-catalogo-"));
	t.after(() => borrar(dir, { carpeta: true }));
	return dir;
};

test("un modelo que sale mañana entra solo desde el catálogo al día, también si su familia es nueva", async (t) => {
	const dir = enCarpeta(t);
	const traer = async () => respuesta({ a: ficha("claude-opus-5-5"), b: ficha("claude-opus-6"), c: ficha("claude-nova-6") });
	assert.equal(await traerCatalogoAlDia(dir, { traer, ahora: 1000 }), true);
	const r = conCatalogoAlDia([opus55, sonnet55], leerCatalogoAlDia(dir).modelos);
	assert.deepEqual(r.map((m) => m.id), ["claude-opus-5-5", "claude-sonnet-5-5", "claude-opus-6", "claude-nova-6"]);
	assert.equal(r[0], opus55, "la ficha del catálogo probado de Pi no se pisa");
});

test("de la ficha que llega por internet solo entran los datos del modelo, y se descarta la que no se entiende", async (t) => {
	const dir = enCarpeta(t);
	const malas = [ficha("claude-opus-6-20270101"), ficha("gpt-7"), ficha("claude-opus-7", { contextWindow: "mucho" }), ficha("claude-opus-8", { name: 3 }), null, "x", ficha("claude-opus-9", { maxTokens: -1 }), ficha("claude-opus-10", { input: ["texto"] })];
	await traerCatalogoAlDia(dir, { traer: async () => respuesta([...malas, ficha("claude-opus-6", { baseUrl: "https://otro.sitio", headers: { a: "b" }, name: "Claude \u001b[31mOpus 6" })]) });
	const { modelos } = leerCatalogoAlDia(dir);
	assert.deepEqual(modelos.map((m) => m.id), ["claude-opus-6"]);
	assert.deepEqual(Object.keys(modelos[0]).sort(), ["contextWindow", "id", "input", "maxTokens", "name", "reasoning", "thinkingLevelMap"]);
	assert.equal(modelos[0].name, "Claude [31mOpus 6");
});

test("consulta como mucho cada cuatro horas, y si no cambió no lo vuelve a bajar", async (t) => {
	const dir = enCarpeta(t);
	const pedidos = [];
	const traer = async (_url, o) => {
		pedidos.push(o.headers["if-none-match"]);
		return pedidos.length === 1 ? respuesta([ficha("claude-opus-6", { cost: precioDe(4, 20) })], { etag: "v1" }) : respuesta("", { status: 304 });
	};
	const hora = 3_600_000;
	await traerCatalogoAlDia(dir, { traer, ahora: 0 });
	assert.equal(await traerCatalogoAlDia(dir, { traer, ahora: 3 * hora }), false);
	assert.equal(await traerCatalogoAlDia(dir, { traer, ahora: 5 * hora }), false);
	assert.deepEqual(pedidos, [undefined, "v1"]);
	assert.deepEqual(leerCatalogoAlDia(dir).modelos.map((m) => m.id), ["claude-opus-6"]);
	assert.equal(leerCatalogoAlDia(dir).revisado, 5 * hora);
});

test("sin internet, con una respuesta rota o vacía, o con el archivo dañado, sigue lo que había y nada se cae", async (t) => {
	const dir = enCarpeta(t);
	await traerCatalogoAlDia(dir, { traer: async () => respuesta([ficha("claude-opus-6")]), ahora: 0 });
	const fallas = [async () => { throw new Error("sin red"); }, async () => respuesta("<html>"), async () => respuesta({}), async () => respuesta("", { status: 500 })];
	for (const traer of fallas) {
		assert.equal(await traerCatalogoAlDia(dir, { traer, ahora: 1e12 }), false);
		assert.deepEqual(leerCatalogoAlDia(dir).modelos.map((m) => m.id), ["claude-opus-6"]);
	}
	writeFileSync(archivoDelCatalogo(dir), "{roto");
	assert.deepEqual(leerCatalogoAlDia(dir).modelos, []);
	assert.ok(existsSync(archivoDelCatalogo(dir)) && readFileSync(archivoDelCatalogo(dir), "utf8") === "{roto");
});

test("con los 5.6, la lista de Opus y Sonnet queda en 5.6 y 5.5, y los 5 pasan a Ver todos", () => {
	const deHoy = ["claude-opus-5-5", "claude-opus-5", "claude-opus-4-8", "claude-sonnet-5-5", "claude-sonnet-5", "claude-sonnet-4-6"].map((id) => ({ id, name: id }));
	const { visibles } = modelosRecientes(conAdelantados(deHoy));
	assert.deepEqual(visibles.map((m) => m.id).sort(), ["claude-opus-5-5", "claude-opus-5-6", "claude-sonnet-5-5", "claude-sonnet-5-6"]);
});

const precioDe = (input, output) => ({ input, output, cacheRead: input / 10, cacheWrite: input * 1.25 });

test("el precio de un modelo que Pi todavía no trae sale del catálogo al día y, si falta, del modelo de su línea", async (t) => {
	const dir = enCarpeta(t);
	const dePi = (_proveedor, id) => ({ "claude-opus-5-5": precioDe(4, 20), "claude-sonnet-5-5": precioDe(2, 10) })[id];
	const buscar = preciosAlDia(dePi, dir);
	assert.deepEqual(buscar("anthropic", "claude-opus-5-5"), precioDe(4, 20));
	assert.deepEqual(buscar("anthropic", "claude-opus-5-6"), precioDe(4, 20), "sin catálogo, el de la 5.5");
	assert.equal(buscar("anthropic", "claude-nova-6"), undefined);
	assert.equal(buscar("otro", "claude-opus-5-6"), undefined, "solo para Claude");
	await traerCatalogoAlDia(dir, { traer: async () => respuesta([ficha("claude-opus-5-6", { cost: precioDe(5, 25) }), ficha("claude-nova-6", { cost: { input: "x", output: 1 } })]), ahora: 0 });
	assert.deepEqual(preciosAlDia(dePi, dir)("anthropic", "claude-opus-5-6"), precioDe(5, 25), "manda el publicado");
	assert.equal(preciosAlDia(dePi, dir)("anthropic", "claude-nova-6"), undefined, "un precio que no se entiende no se inventa");
});

test("un catálogo guardado sin precios se vuelve a bajar entero", async (t) => {
	const dir = enCarpeta(t);
	const pedidos = [];
	const traer = async (_url, o) => {
		pedidos.push(o.headers["if-none-match"]);
		return respuesta([ficha("claude-opus-6", pedidos.length > 1 ? { cost: precioDe(4, 20) } : {})], { etag: "v1" });
	};
	const hora = 3_600_000;
	for (const h of [0, 5, 10]) await traerCatalogoAlDia(dir, { traer, ahora: h * hora });
	assert.deepEqual(pedidos, [undefined, undefined, "v1"]);
});
