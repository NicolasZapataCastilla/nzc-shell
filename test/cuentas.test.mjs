import test from "node:test";
import assert from "node:assert/strict";
import { anotarConsumo, claveDeVentana, consumoDe, consumos, esCorta, nombreVentana, olvidarConsumos, vigilarConsumos } from "../lib/cuentas/consumo.ts";
import { anotarUso, consumoDeClaude } from "../lib/cuentas/claude.ts";
import { consumoDeCabecerasChatgpt, consumoDeUsoChatgpt, cuentaDelPermiso, leerChatgpt } from "../lib/cuentas/chatgpt.ts";
import { consumoDeSaldoDeepseek, leerSaldoDeepseek } from "../lib/cuentas/api.ts";
import { leerLocal } from "../lib/cuentas/local.ts";
import { CUPO_POR_DEFECTO, claveVentana, estadoDelCupo, motivoParaElModelo, textoSaldo, textoVentana, topesEnTexto } from "../lib/cupo.ts";
import { abrirTuberiaFalsa } from "./tuberia-falsa/servidor.mjs";

const HORA = 3_600_000;
const DIA = 24 * HORA;
const ahora = new Date(2026, 10, 23, 10, 0).getTime();
const seg = (ms) => Math.floor(ms / 1000);

test("la forma común: nombres y claves de ventanas, y corta o larga", () => {
	assert.equal(nombreVentana(300), "5 horas");
	assert.equal(nombreVentana(10_080), "7 días");
	assert.equal(nombreVentana(60), "1 hora");
	assert.equal(nombreVentana(90), "90 minutos");
	assert.equal(claveDeVentana(300), "5h");
	assert.equal(claveDeVentana(10_080), "7d");
	assert.equal(esCorta(300), true);
	assert.equal(esCorta(10_080), false);
});

test("lo último de cada cuenta se comparte, y avisa solo si cambió algo además de la hora", () => {
	olvidarConsumos();
	const vistos = [];
	const dejar = vigilarConsumos((c) => vistos.push(`${c.cuenta}:${c.encendido}`));
	const c = { cuenta: "x", nombre: "X", via: "local", origen: "simulado", encendido: true, leido: 1 };
	anotarConsumo(c);
	anotarConsumo({ ...c, leido: 2 });
	anotarConsumo({ ...c, encendido: false, leido: 3 });
	assert.deepEqual(vistos, ["x:true", "x:false"]);
	assert.equal(consumoDe("x").leido, 3, "la hora se actualiza igual");
	dejar();
	anotarConsumo({ ...c, leido: 4 });
	assert.equal(vistos.length, 2, "después de dejar de escuchar no llega nada");
	olvidarConsumos();
	assert.equal(consumoDe("x"), undefined);
});

test("Claude: su uso de siempre entra también en la forma común", () => {
	olvidarConsumos();
	const c = consumoDeClaude({ cincoHoras: 40, sieteDias: 20, reinicioCincoHoras: ahora + HORA }, "simulado", ahora);
	assert.deepEqual(c, { cuenta: "claude-bridge", nombre: "Claude", via: "suscripcion", origen: "simulado", ventanas: [{ minutos: 300, uso: 40, reinicio: ahora + HORA }, { minutos: 10_080, uso: 20, reinicio: undefined }], leido: ahora });
	anotarUso({ cincoHoras: 41 });
	assert.equal(consumoDe("claude-bridge")?.ventanas?.[0].uso, 41, "lo que anota Claude queda en lo compartido");
	assert.ok(consumos().some((x) => x.nombre === "Claude"));
	olvidarConsumos();
});

test("ChatGPT: lee las ventanas de la consulta de uso y de las cabeceras", () => {
	const r = { rate_limit: { primary_window: { used_percent: 30, limit_window_seconds: 18_000, reset_after_seconds: 600 }, secondary_window: { used_percent: 12, limit_window_seconds: 604_800, reset_at: seg(ahora + 3 * DIA) } } };
	const c = consumoDeUsoChatgpt(r, "simulado", ahora);
	assert.equal(c.nombre, "ChatGPT");
	assert.deepEqual(c.ventanas, [{ minutos: 300, uso: 30, reinicio: ahora + 600_000 }, { minutos: 10_080, uso: 12, reinicio: seg(ahora + 3 * DIA) * 1000 }]);
	assert.equal(consumoDeUsoChatgpt({}, "simulado", ahora), undefined, "sin ventanas no hay consumo");
	assert.equal(consumoDeUsoChatgpt({ rate_limit: { primary_window: { used_percent: 30 } } }, "simulado", ahora), undefined, "sin duración no se supone ventana");
	const h = consumoDeCabecerasChatgpt({ "X-Codex-Primary-Used-Percent": "55.5", "x-codex-primary-window-minutes": "300", "x-codex-primary-reset-at": String(seg(ahora + HORA)) }, "simulado", ahora);
	assert.deepEqual(h.ventanas, [{ minutos: 300, uso: 55.5, reinicio: seg(ahora + HORA) * 1000 }]);
	assert.equal(consumoDeCabecerasChatgpt({ "content-type": "text/plain" }, "simulado", ahora), undefined);
});

test("ChatGPT: la cuenta sale del permiso, y uno roto no rompe nada", () => {
	const parte = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
	assert.equal(cuentaDelPermiso(`${parte({})}.${parte({ "https://api.openai.com/auth": { chatgpt_account_id: "cuenta-1" } })}.firma`), "cuenta-1");
	assert.equal(cuentaDelPermiso("no-es-un-permiso"), undefined);
	assert.equal(cuentaDelPermiso("a.%%%.b"), undefined);
});

test("DeepSeek: el saldo, prefiriendo la moneda de los umbrales", () => {
	const r = { is_available: true, balance_infos: [{ currency: "CNY", total_balance: "110.00" }, { currency: "USD", total_balance: "15.40" }] };
	assert.deepEqual(consumoDeSaldoDeepseek(r, "simulado", ahora), { cuenta: "deepseek", nombre: "DeepSeek", via: "api", origen: "simulado", saldo: { moneda: "USD", monto: 15.4 }, leido: ahora });
	assert.deepEqual(consumoDeSaldoDeepseek({ balance_infos: [{ currency: "CNY", total_balance: "8" }] }, "simulado", ahora).saldo, { moneda: "CNY", monto: 8 });
	assert.equal(consumoDeSaldoDeepseek({ balance_infos: [{ currency: "USD", total_balance: "no" }] }, "simulado", ahora), undefined);
	assert.equal(consumoDeSaldoDeepseek(null, "simulado", ahora), undefined);
});

test("los lectores contra la tubería falsa: ChatGPT, saldo y local; con la tubería apagada no se rompe nada", async () => {
	const t = await abrirTuberiaFalsa({ consumo: { ventanas: [{ uso: 96, minutos: 300, reinicio: seg(ahora + HORA) }, { uso: 40, minutos: 10_080 }] }, saldo: 1.2 });
	try {
		const g = await leerChatgpt("permiso-falso", { url: `${t.url}/backend-api/wham/usage`, origen: "simulado", ahora: () => ahora });
		assert.deepEqual(g.ventanas.map((v) => [v.minutos, v.uso]), [[300, 96], [10_080, 40]]);
		const d = await leerSaldoDeepseek("clave-falsa", { url: `${t.url}/user/balance`, origen: "simulado", ahora: () => ahora });
		assert.deepEqual(d.saldo, { moneda: "USD", monto: 1.2 });
		const l = await leerLocal("local", "Modelo local", t.base, { origen: "simulado", ahora: () => ahora });
		assert.equal(l.encendido, true);
		assert.equal(l.origen, "simulado");
		t.cambiarSaldo(undefined);
		assert.equal(await leerSaldoDeepseek("clave-falsa", { url: `${t.url}/user/balance` }), undefined, "una respuesta de error no da saldo");
	} finally { await t.cerrar(); }
	assert.equal((await leerLocal("local", "Modelo local", t.base, { esperaMs: 1000 })).encendido, false, "apagado");
	assert.equal(await leerChatgpt("permiso-falso", { url: `${t.url}/backend-api/wham/usage`, esperaMs: 1000 }), undefined, "sin respuesta no hay consumo");
});

test("lo leído de una cuenta real sale como 'sin probar' hasta comprobarlo; ChatGPT y el saldo de DeepSeek ya se comprobaron", async () => {
	const t = await abrirTuberiaFalsa({ consumo: { ventanas: [{ uso: 5, minutos: 300 }] }, saldo: 3 });
	try {
		assert.equal((await leerChatgpt("p", { url: `${t.url}/backend-api/wham/usage` })).origen, "real");
		assert.equal((await leerSaldoDeepseek("c", { url: `${t.url}/user/balance` })).origen, "real");
		assert.equal((await leerLocal("local", "Local", t.base)).origen, "sin probar");
	} finally { await t.cerrar(); }
});

test("el cupo con N ventanas: cada una con los umbrales de su largo y el nombre de su cuenta", () => {
	const c = { cuenta: "openai", nombre: "ChatGPT", via: "suscripcion", origen: "simulado", leido: ahora, ventanas: [{ minutos: 10_080, uso: 76 }, { minutos: 300, uso: 96, reinicio: ahora + 30 * 60_000 }, { minutos: 60, uso: 81 }] };
	const e = estadoDelCupo(c, CUPO_POR_DEFECTO, ahora);
	assert.equal(e.nivel, "tope");
	assert.deepEqual(e.ventanas.map((v) => [v.nombre, v.nivel]), [["1 hora", "aviso"], ["5 horas", "tope"], ["7 días", "aviso"]], "ordenadas de la más corta a la más larga");
	assert.match(textoVentana(e.ventanas[1], ahora), /^Cupo de ChatGPT en el tope: 5 horas al 96 %, se reinicia a las 10:30\./);
	assert.match(motivoParaElModelo(e, ahora), /the ChatGPT account quota is at its cap \(5 horas al 96 %/);
	assert.notEqual(claveVentana(e.ventanas[1], ahora), claveVentana(estadoDelCupo({ cincoHoras: 96, reinicioCincoHoras: ahora + 30 * 60_000 }, CUPO_POR_DEFECTO, ahora).ventanas[0], ahora), "los avisos de dos cuentas no se pisan");
});

test("el cupo con saldo: aviso bajo 0,50 USD, tope bajo 0,20 USD; otra moneda no se compara", () => {
	const saldo = (monto, moneda = "USD") => estadoDelCupo({ cuenta: "deepseek", nombre: "DeepSeek", via: "api", origen: "simulado", leido: ahora, saldo: { monto, moneda } }, CUPO_POR_DEFECTO, ahora);
	assert.equal(saldo(5).nivel, "libre");
	assert.equal(saldo(1.99).nivel, "libre", "una recarga de 2 USD no avisa desde el primer mensaje");
	assert.equal(saldo(0.49).nivel, "aviso");
	assert.equal(saldo(0.19).nivel, "tope");
	assert.equal(saldo(0.1, "CNY").nivel, "libre");
	assert.equal(saldo(0.1, "CNY").saldo, undefined);
	assert.equal(textoSaldo(saldo(0.3).saldo), "Saldo de DeepSeek bajo: saldo de 0.30 USD.");
	assert.match(topesEnTexto(saldo(0.15)), /saldo de 0.15 USD/);
});
