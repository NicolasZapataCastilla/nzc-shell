import test from "node:test";
import assert from "node:assert/strict";
import { cuentasDeModelos, cuentaDelModelo, nombresDeModelos } from "../lib/modelos-por-cuenta.ts";

const nombres = { anthropic: "Claude", openai: "ChatGPT", "openai-codex": "ChatGPT", deepseek: "DeepSeek" };
const nombreDe = (p) => nombres[p] ?? p;
const viaDe = (m) => (m.provider === "deepseek" ? "API" : "suscripción");
const m = (provider, id) => ({ provider, id });

test("agrupa los modelos por cuenta, en el orden en que llegan, con su vía y cuántos tiene", () => {
	const lista = [m("anthropic", "opus"), m("openai", "gpt-a"), m("anthropic", "sonnet"), m("deepseek", "flash"), m("openai", "gpt-b"), m("openai", "gpt-c")];
	const cuentas = cuentasDeModelos(lista, nombreDe, viaDe);
	assert.deepEqual(cuentas.map((c) => c.etiqueta), ["Claude · suscripción · 2 modelos", "ChatGPT · suscripción · 3 modelos", "DeepSeek · API · 1 modelo"]);
	assert.deepEqual(cuentas[0].modelos.map((x) => x.id), ["opus", "sonnet"]);
	assert.equal(cuentas[1].nombre, "ChatGPT");
	assert.equal(cuentas[1].proveedor, "openai");
});

test("dos proveedores con el mismo nombre se distinguen por su proveedor", () => {
	const cuentas = cuentasDeModelos([m("openai", "gpt-a"), m("openai-codex", "gpt-x")], nombreDe, viaDe);
	assert.deepEqual(cuentas.map((c) => c.etiqueta), ["ChatGPT (openai) · suscripción · 1 modelo", "ChatGPT (openai-codex) · suscripción · 1 modelo"]);
});

test("sin vía conocida la etiqueta lleva solo el nombre y la cuenta", () => {
	const [c] = cuentasDeModelos([m("local", "qwen")], nombreDe, () => undefined);
	assert.equal(c.etiqueta, "local · 1 modelo");
});

test("encuentra la cuenta del modelo en uso, y ninguna si no hay modelo o no está en la lista", () => {
	const cuentas = cuentasDeModelos([m("anthropic", "opus"), m("openai", "gpt-a")], nombreDe, viaDe);
	assert.equal(cuentaDelModelo(cuentas, m("openai", "gpt-a"))?.nombre, "ChatGPT");
	assert.equal(cuentaDelModelo(cuentas, undefined), undefined);
	assert.equal(cuentaDelModelo(cuentas, m("deepseek", "flash")), undefined);
});

test("sin modelos no hay cuentas", () => {
	assert.deepEqual(cuentasDeModelos([], nombreDe, viaDe), []);
});

test("la lista muestra el nombre del modelo, y su código solo si no tiene nombre o dos se llaman igual", () => {
	const lista = [{ id: "deepseek-flash", name: "DeepSeek V4.1 Flash" }, { id: "a-1", name: "Igual" }, { id: "a-2", name: "Igual" }, { id: "suelto" }, { id: "mismo", name: "mismo" }];
	assert.deepEqual(lista.map(nombresDeModelos(lista)), ["DeepSeek V4.1 Flash", "a-1", "a-2", "suelto", "mismo"]);
});
