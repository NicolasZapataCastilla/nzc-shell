import test from "node:test";
import assert from "node:assert/strict";
import { abrirTuberiaFalsa } from "./tuberia-falsa/servidor.mjs";
import { conversarConPi, rutaDePi } from "./tuberia-falsa/pi-temporal.mjs";

const pedir = (t, cuerpo) => fetch(`${t.base}/chat/completions`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(cuerpo) });
const hola = (model, extra = {}) => ({ model, messages: [{ role: "user", content: "hola" }], ...extra });

test("la tubería falsa: dos familias, texto, herramientas y el guion en orden por modelo", async () => {
	const t = await abrirTuberiaFalsa({ guion: [{ modelo: "falsa-beta", texto: "soy beta" }, { herramienta: { nombre: "read", argumentos: { path: "a.md" } } }] });
	try {
		const modelos = await (await fetch(`${t.base}/models`)).json();
		assert.deepEqual(modelos.data.map((m) => [m.id, m.owned_by]), [["falsa-alfa", "familia-alfa"], ["falsa-beta", "familia-beta"]]);
		const alfa = await (await pedir(t, hola("falsa-alfa"))).json();
		assert.deepEqual(alfa.choices[0].message.tool_calls[0].function, { name: "read", arguments: '{"path":"a.md"}' }, "alfa salta el paso de beta");
		assert.equal(alfa.choices[0].finish_reason, "tool_calls");
		assert.equal((await (await pedir(t, hola("falsa-beta"))).json()).choices[0].message.content, "soy beta");
		assert.equal((await (await pedir(t, hola("falsa-alfa"))).json()).choices[0].message.content, "Respuesta de falsa-alfa.", "sin guion responde con su nombre");
		assert.equal((await pedir(t, hola("otro-modelo"))).status, 404);
		assert.deepEqual(t.pedidos.map((p) => p.modelo), ["falsa-alfa", "falsa-beta", "falsa-alfa", "otro-modelo"]);
	} finally { await t.cerrar(); }
});

test("la tubería falsa: respuesta por partes, con el uso al final", async () => {
	const t = await abrirTuberiaFalsa({ guion: [{ texto: "una respuesta por partes" }] });
	try {
		const texto = await (await pedir(t, hola("falsa-alfa", { stream: true }))).text();
		const trozos = texto.split("\n\n").filter((l) => l.startsWith("data: ") && !l.includes("[DONE]")).map((l) => JSON.parse(l.slice(6)));
		assert.equal(trozos.map((x) => x.choices[0]?.delta?.content ?? "").join(""), "una respuesta por partes");
		assert.equal(trozos.at(-1).usage.total_tokens, 110);
		assert.ok(texto.trimEnd().endsWith("data: [DONE]"));
	} finally { await t.cerrar(); }
});

test("la tubería falsa: errores guionados, corte de red y consumo en las cabeceras", async () => {
	const t = await abrirTuberiaFalsa({ guion: [{ error: 429 }, { error: 401 }, { error: 400 }, { error: 500 }, { corte: true }], consumo: { ventanas: [{ uso: 96, minutos: 300, reinicio: 1_900_000_000 }] } });
	try {
		const r429 = await pedir(t, hola("falsa-alfa"));
		assert.equal(r429.status, 429);
		assert.equal((await r429.json()).error.code, "rate_limit_exceeded");
		assert.equal(r429.headers.get("x-codex-primary-used-percent"), "96");
		assert.equal((await pedir(t, hola("falsa-alfa"))).status, 401);
		assert.equal((await (await pedir(t, hola("falsa-alfa"))).json()).error.code, "context_length_exceeded");
		assert.equal((await pedir(t, hola("falsa-alfa"))).status, 500);
		await assert.rejects(pedir(t, hola("falsa-alfa")), "el corte llega como falla de red");
	} finally { await t.cerrar(); }
});

test("Pi conversa con la tubería falsa sin ninguna cuenta, con cada familia", { skip: !rutaDePi() && "Pi no está instalado" }, async () => {
	const t = await abrirTuberiaFalsa({ guion: [{ modelo: "falsa-alfa", texto: "Hola, soy la familia alfa." }, { modelo: "falsa-beta", texto: "Hola, soy la familia beta." }] });
	try {
		const a = await conversarConPi({ base: t.base, modelo: "falsa-alfa", mensaje: "hola" });
		assert.equal(a.codigo, 0, a.errores);
		assert.match(a.salida, /Hola, soy la familia alfa\./);
		const b = await conversarConPi({ base: t.base, modelo: "falsa-beta", mensaje: "hola" });
		assert.equal(b.codigo, 0, b.errores);
		assert.match(b.salida, /Hola, soy la familia beta\./);
		assert.deepEqual(t.pedidos.map((p) => p.modelo), ["falsa-alfa", "falsa-beta"]);
		assert.ok(t.pedidos[0].mensajes.some((m) => m.role === "user"), "Pi mandó el pedido de la persona");
	} finally { await t.cerrar(); }
});
