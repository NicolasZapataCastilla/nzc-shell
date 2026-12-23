import test from "node:test";
import assert from "node:assert/strict";
import { lectorChatgpt, vigilarChatgpt } from "../lib/cuentas/chatgpt.ts";
import { anotarConsumo, consumoDe, olvidarConsumos } from "../lib/cuentas/consumo.ts";
import { textoConsumo } from "../lib/postulantes.ts";
import { vigilarLectores } from "../lib/cuentas/lectores.ts";

const permisoDeChatgpt = (cuenta = "cuenta-falsa") => ["e30", Buffer.from(JSON.stringify({ "https://api.openai.com/auth": { chatgpt_account_id: cuenta } })).toString("base64url"), "firma"].join(".");
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const lecturaFalsa = (pedidos) => async (permiso, o = {}) => {
	pedidos.push({ permiso, cuenta: o.cuenta });
	return { cuenta: o.cuenta ?? "openai", nombre: "ChatGPT", via: "suscripcion", origen: "simulado", ventanas: [{ minutos: 300, uso: 12 + pedidos.length }], leido: Date.now() };
};

test("lee el consumo de ChatGPT apenas empieza y otra vez cada tanto, sin esperar un mensaje", async () => {
	olvidarConsumos();
	const pedidos = [];
	const dejar = vigilarChatgpt(async (p) => (p === "openai" ? permisoDeChatgpt() : undefined), { leer: lecturaFalsa(pedidos), cadaMs: 40 });
	await espera(15);
	assert.equal(consumoDe("openai")?.ventanas?.[0]?.uso, 13, "la primera lectura llega sin mensaje");
	await espera(100);
	dejar();
	const hechos = pedidos.length;
	assert.ok(hechos >= 2, `vuelve a leer cada tanto (${hechos})`);
	await espera(100);
	assert.equal(pedidos.length, hechos, "al dejar de vigilar no lee más");
});

test("sin permiso, o con una clave de API en vez de la sesión de ChatGPT, no pide nada a ChatGPT", async () => {
	olvidarConsumos();
	const pedidos = [];
	const sinNada = vigilarChatgpt(async () => undefined, { leer: lecturaFalsa(pedidos), cadaMs: 30 });
	await espera(80);
	sinNada();
	const conClave = vigilarChatgpt(async () => "sk-clave-de-api", { leer: lecturaFalsa(pedidos), cadaMs: 30 });
	await espera(80);
	conClave();
	assert.equal(pedidos.length, 0);
	assert.equal(consumoDe("openai"), undefined);
});

test("si la cuenta se conecta después, la lectura empieza sola en la vuelta siguiente", async () => {
	olvidarConsumos();
	const pedidos = [];
	let conectada = false;
	const dejar = vigilarChatgpt(async (p) => (conectada && p === "openai" ? permisoDeChatgpt() : undefined), { leer: lecturaFalsa(pedidos), cadaMs: 30 });
	await espera(50);
	assert.equal(pedidos.length, 0);
	conectada = true;
	await espera(60);
	dejar();
	assert.ok(pedidos.length >= 1);
	assert.ok(consumoDe("openai"));
});

test("con la vía anterior conectada (openai-codex) el consumo queda en esa cuenta", async () => {
	olvidarConsumos();
	const pedidos = [];
	const dejar = vigilarChatgpt(async (p) => (p === "openai-codex" ? permisoDeChatgpt() : undefined), { leer: lecturaFalsa(pedidos), cadaMs: 1000 });
	await espera(20);
	dejar();
	assert.equal(pedidos[0]?.cuenta, "openai-codex");
	assert.ok(consumoDe("openai-codex"));
});

test("dos vigías en el mismo proceso comparten una sola lectura", async () => {
	olvidarConsumos();
	const pedidos = [];
	const permiso = async (p) => (p === "openai" ? permisoDeChatgpt() : undefined);
	const uno = vigilarChatgpt(permiso, { leer: lecturaFalsa(pedidos), cadaMs: 1000 });
	const dos = vigilarChatgpt(permiso, { leer: lecturaFalsa(pedidos), cadaMs: 1000 });
	await espera(20);
	assert.equal(pedidos.length, 1);
	uno();
	dos();
});

test("vigilarLectores le pasa al lector de ChatGPT cómo pedir el permiso", async () => {
	olvidarConsumos();
	const pedidos = [];
	const dejar = vigilarLectores([{ provider: "openai" }], [{ ...lectorChatgpt, vigilar: (_modelos, permiso) => vigilarChatgpt(permiso, { leer: lecturaFalsa(pedidos), cadaMs: 1000 }) }], async (p) => (p === "openai" ? permisoDeChatgpt() : undefined));
	await espera(20);
	dejar();
	assert.equal(pedidos.length, 1);
	assert.equal(typeof lectorChatgpt.vigilar, "function", "el lector de ChatGPT ya vigila por su cuenta");
});

const permisoSinCuenta = () => ["e30", Buffer.from(JSON.stringify({ "https://api.openai.com/auth": { per_user_salt: "x", encrypted_auth_metadata: "y" } })).toString("base64url"), "firma"].join(".");

test("con la conexión nueva de ChatGPT, que no trae el número de cuenta, anota que OpenAI no publica su consumo, sin pedir nada", async () => {
	olvidarConsumos();
	const pedidos = [];
	const dejar = vigilarChatgpt(async (p) => (p === "openai" ? permisoSinCuenta() : undefined), { leer: lecturaFalsa(pedidos), cadaMs: 1000 });
	await espera(20);
	dejar();
	assert.equal(pedidos.length, 0, "no le pide nada a ChatGPT");
	const c = consumoDe("openai");
	assert.equal(c?.ventanas, undefined);
	assert.match(c?.aviso ?? "", /OpenAI no publica el consumo/);
	assert.match(textoConsumo(c), /^OpenAI no publica el consumo/);
});

test("el aviso no pisa un consumo que ya llegó con ventanas", async () => {
	olvidarConsumos();
	anotarConsumo({ cuenta: "openai", nombre: "ChatGPT", via: "suscripcion", origen: "real", ventanas: [{ minutos: 300, uso: 40 }], leido: Date.now() });
	const dejar = vigilarChatgpt(async (p) => (p === "openai" ? permisoSinCuenta() : undefined), { cadaMs: 1000 });
	await espera(20);
	dejar();
	assert.equal(consumoDe("openai")?.ventanas?.[0]?.uso, 40);
});

test("con dos vigías, la lectura usa el permiso del más reciente, y uno que falla no corta la lectura", async () => {
	olvidarConsumos();
	const pedidos = [];
	const viejo = vigilarChatgpt(() => { throw new Error("sesión vieja"); }, { leer: lecturaFalsa(pedidos), cadaMs: 30 });
	const nuevo = vigilarChatgpt(async (p) => (p === "openai" ? permisoDeChatgpt("cuenta-nueva") : undefined), { leer: lecturaFalsa(pedidos), cadaMs: 30 });
	await espera(80);
	viejo();
	nuevo();
	assert.ok(pedidos.length >= 1, "lee con el permiso del vigía más reciente");
	assert.ok(consumoDe("openai"));
});
