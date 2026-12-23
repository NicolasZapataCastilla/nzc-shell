import test from "node:test";
import assert from "node:assert/strict";
import { leerSaldoDeepseek, lectorDeepseek, vigilarDeepseek } from "../lib/cuentas/api.ts";
import { consumoDe, olvidarConsumos } from "../lib/cuentas/consumo.ts";
import { LECTORES, nombreDeLaCuenta } from "../lib/cuentas/lectores.ts";
import { abrirTuberiaFalsa } from "./tuberia-falsa/servidor.mjs";

const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const lecturaFalsa = (pedidos) => async (clave) => {
	pedidos.push(clave);
	return { cuenta: "deepseek", nombre: "DeepSeek", via: "api", origen: "simulado", saldo: { moneda: "USD", monto: 2 - pedidos.length / 100 }, leido: Date.now() };
};

test("lee el saldo de DeepSeek apenas empieza y otra vez cada tanto, con la clave que guarda Pi", async () => {
	olvidarConsumos();
	const pedidos = [];
	const dejar = vigilarDeepseek(async (p) => (p === "deepseek" ? "clave-falsa" : undefined), { leer: lecturaFalsa(pedidos), cadaMs: 40 });
	await espera(15);
	assert.equal(consumoDe("deepseek")?.saldo?.monto, 1.99, "la primera lectura llega sin mensaje");
	await espera(100);
	dejar();
	const hechos = pedidos.length;
	assert.ok(hechos >= 2, `vuelve a leer cada tanto (${hechos})`);
	assert.ok(pedidos.every((c) => c === "clave-falsa"));
	await espera(100);
	assert.equal(pedidos.length, hechos, "al dejar de vigilar no lee más");
});

test("sin clave de DeepSeek no pide nada", async () => {
	olvidarConsumos();
	const pedidos = [];
	const dejar = vigilarDeepseek(async () => undefined, { leer: lecturaFalsa(pedidos), cadaMs: 30 });
	await espera(80);
	dejar();
	assert.equal(pedidos.length, 0);
	assert.equal(consumoDe("deepseek"), undefined);
});

test("DeepSeek está en el registro de lectores, y su saldo leído de la cuenta sale como real", async () => {
	assert.ok(LECTORES.includes(lectorDeepseek));
	assert.equal(nombreDeLaCuenta("deepseek"), "DeepSeek");
	const t = await abrirTuberiaFalsa({ saldo: 3 });
	try {
		assert.equal((await leerSaldoDeepseek("c", { url: `${t.url}/user/balance` })).origen, "real");
	} finally { await t.cerrar(); }
});
