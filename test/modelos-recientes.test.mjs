import test from "node:test";
import assert from "node:assert/strict";
import { modelosRecientes, partesDelModelo, textoDePostulantesNuevos } from "../lib/modelos-recientes.ts";

const CLAUDE = ["claude-fable-5-1", "claude-fable-5", "claude-opus-5-5", "claude-opus-5", "claude-opus-4-8", "claude-opus-4-7", "claude-opus-4-6", "claude-opus-4-5", "claude-sonnet-5-5", "claude-sonnet-5", "claude-sonnet-4-6", "claude-sonnet-4-5", "claude-haiku-5-5", "claude-haiku-5", "claude-haiku-4-5"];
const CHATGPT = ["chat-latest", "gpt-4", "gpt-4-turbo", "gpt-4.1", "gpt-4.1-mini", "gpt-4.1-nano", "gpt-4o", "gpt-4o-2024-05-13", "gpt-4o-2024-08-06", "gpt-4o-2024-11-20", "gpt-4o-mini", "gpt-5", "gpt-5-chat-latest", "gpt-5-mini", "gpt-5-nano", "gpt-5-pro", "gpt-5.1", "gpt-5.2", "gpt-5.2-pro", "gpt-5.3-codex", "gpt-5.3-codex-spark", "gpt-5.4", "gpt-5.4-mini", "gpt-5.4-nano", "gpt-5.4-pro", "gpt-5.5", "gpt-5.5-pro", "gpt-5.6-cyber", "gpt-5.6-luna", "gpt-5.6-sol", "gpt-5.6-terra", "gpt-6-astra", "gpt-6-luna", "gpt-6-sol", "gpt-6.1-sol", "gpt-6.1-terra", "gpt-daybreak-blue-latest", "gpt-daybreak-red-latest", "o1", "o1-pro", "o3", "o3-mini", "o3-pro", "o4-mini", "gpt-6-cyber", "gpt-6.2-astra", "gpt-6.2-sol"];
const ids = (lista) => lista.map((id) => ({ id }));
const visibles = (r) => r.visibles.map((m) => m.id);

test("lee la familia y la versión del nombre, y deja fuera los de fecha, los alias y los de otro formato", () => {
	assert.deepEqual(partesDelModelo("claude-opus-5-5"), { familia: "opus", version: [5, 5] });
	assert.deepEqual(partesDelModelo("claude-fable-5"), { familia: "fable", version: [5] });
	assert.deepEqual(partesDelModelo("gpt-6.1-terra"), { familia: "terra", version: [6, 1] });
	assert.deepEqual(partesDelModelo("gpt-5.5"), { familia: "gpt", version: [5, 5] });
	assert.deepEqual(partesDelModelo("gpt-5.3-codex-spark"), { familia: "codex-spark", version: [5, 3] });
	for (const id of ["claude-sonnet-4-5-20250929", "gpt-4o-2024-05-13", "gpt-5-chat-latest", "chat-latest", "gpt-daybreak-red-latest", "o3", "gpt-4o-mini", "deepseek-flash", "falsa-alfa"]) assert.equal(partesDelModelo(id), undefined, id);
});

test("Claude: las dos versiones más nuevas de cada familia, en el orden de la lista", () => {
	const r = modelosRecientes(ids(CLAUDE));
	assert.deepEqual(visibles(r), ["claude-fable-5-1", "claude-fable-5", "claude-opus-5-5", "claude-opus-5", "claude-sonnet-5-5", "claude-sonnet-5", "claude-haiku-5-5", "claude-haiku-5"]);
	assert.equal(r.escondidos, 7);
});

test("ChatGPT: solo la generación más nueva, la última versión de cada familia y sin cyber", () => {
	const r = modelosRecientes(ids(CHATGPT));
	assert.deepEqual(visibles(r), ["gpt-6-luna", "gpt-6.1-terra", "gpt-6.2-astra", "gpt-6.2-sol"]);
	assert.equal(r.escondidos, CHATGPT.length - 4);
});

test("ChatGPT: una familia nueva de la generación más nueva entra sola, y la generación siguiente deja atrás a la anterior", () => {
	assert.deepEqual(visibles(modelosRecientes(ids([...CHATGPT, "gpt-6.1-nova"]))), ["gpt-6-luna", "gpt-6.1-terra", "gpt-6.2-astra", "gpt-6.2-sol", "gpt-6.1-nova"]);
	assert.deepEqual(visibles(modelosRecientes(ids([...CHATGPT, "gpt-7-astra"]))), ["gpt-7-astra"]);
});

test("ChatGPT: el modelo en uso se muestra aunque sea viejo o de cyber", () => {
	assert.ok(visibles(modelosRecientes(ids(CHATGPT), "gpt-6-cyber")).includes("gpt-6-cyber"));
	assert.ok(visibles(modelosRecientes(ids(CHATGPT), "gpt-5.5")).includes("gpt-5.5"));
});

test("el modelo en uso se muestra aunque sea viejo", () => {
	const r = modelosRecientes(ids(CLAUDE), "claude-opus-4-5");
	assert.ok(visibles(r).includes("claude-opus-4-5"));
	assert.equal(r.escondidos, 6);
});

test("DeepSeek: solo Flash; Pro queda en Ver todos, salvo que esté en uso", () => {
	const r = modelosRecientes(ids(["deepseek-flash", "deepseek-v4-pro"]));
	assert.deepEqual(visibles(r), ["deepseek-flash"]);
	assert.equal(r.escondidos, 1);
	assert.ok(visibles(modelosRecientes(ids(["deepseek-flash", "deepseek-v4-pro"]), "deepseek-v4-pro")).includes("deepseek-v4-pro"));
});

test("una cuenta cuyos nombres no se entienden se muestra entera", () => {
	const r = modelosRecientes(ids(["falsa-alfa", "falsa-beta"]));
	assert.deepEqual(visibles(r), ["falsa-alfa", "falsa-beta"]);
	assert.equal(r.escondidos, 0);
});

test("el aviso de postulantes nuevos nombra solo los recientes de cada cuenta y dice cuántos son en total", () => {
	const texto = textoDePostulantesNuevos([...CLAUDE.map((id) => `claude-bridge/${id}`), ...CHATGPT.map((id) => `openai/${id}`)]);
	assert.match(texto, /^Hay 62 postulantes nuevos, sin medir\. Los más recientes: /);
	assert.ok(texto.includes("claude-bridge/claude-opus-5-5") && texto.includes("openai/gpt-6.2-astra"));
	assert.ok(!texto.includes("gpt-4o-2024-05-13") && !texto.includes("claude-opus-4-8"));
	assert.match(texto, /Todos, con su ficha, en ORQUESTACIÓN → POSTULANTES\.$/);
	assert.equal(textoDePostulantesNuevos(["deepseek/deepseek-flash"]), "Hay un postulante nuevo, sin medir: deepseek/deepseek-flash. Su ficha está en ORQUESTACIÓN → POSTULANTES.");
	assert.equal(textoDePostulantesNuevos(["a/x", "a/y"]), "Hay 2 postulantes nuevos, sin medir: a/x, a/y. Su ficha está en ORQUESTACIÓN → POSTULANTES.");
});
