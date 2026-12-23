import test from "node:test";
import assert from "node:assert/strict";
import { filasDeCuentas, textoCortoDeConsumo } from "../lib/cuentas/resumen.ts";

const ahora = 1_800_000_000_000;
const claude = { cuenta: "claude-bridge", nombre: "Claude", via: "suscripcion", origen: "real", ventanas: [{ minutos: 10080, uso: 71.4 }, { minutos: 300, uso: 47 }], leido: ahora };
const chatgpt = { cuenta: "openai", nombre: "ChatGPT", via: "suscripcion", origen: "real", aviso: "OpenAI no publica el consumo de esta conexión", leido: ahora };
const deepseek = { cuenta: "deepseek", nombre: "DeepSeek", via: "api", origen: "sin probar", saldo: { monto: 4.2, moneda: "USD" }, leido: ahora };
const nombres = { "claude-bridge": "Claude", openai: "ChatGPT", deepseek: "DeepSeek" };

test("cada cuenta en el mismo formato: ventanas de la corta a la larga, saldo, aviso o sin lectura", () => {
	assert.equal(textoCortoDeConsumo(claude), "5h 47% · 7d 71%");
	assert.equal(textoCortoDeConsumo(deepseek), "saldo 4.20 USD (sin probar)");
	assert.equal(textoCortoDeConsumo(chatgpt), "su proveedor no lo publica");
	assert.equal(textoCortoDeConsumo(undefined), "sin lectura");
	assert.equal(textoCortoDeConsumo({ ...claude, origen: "simulado" }), "5h 47% · 7d 71% (simulado)");
	assert.equal(textoCortoDeConsumo({ cuenta: "local", nombre: "Local", via: "local", origen: "real", encendido: false, leido: ahora }), "apagado");
});

test("una fila por cuenta conectada, sin repetir, con su nombre y la del modelo en uso marcada", () => {
	const consumos = { "claude-bridge": claude, openai: chatgpt, deepseek };
	const filas = filasDeCuentas(["claude-bridge", "openai", "claude-bridge", "deepseek"], { consumoDe: (c) => consumos[c], nombreDe: (c) => nombres[c] ?? c, enUso: "openai" });
	assert.deepEqual(filas.map((f) => [f.cuenta, f.nombre, f.enUso, f.texto, f.conDato]), [
		["claude-bridge", "Claude", false, "5h 47% · 7d 71%", true],
		["openai", "ChatGPT", true, "su proveedor no lo publica", false],
		["deepseek", "DeepSeek", false, "saldo 4.20 USD (sin probar)", true],
	]);
});

test("una cuenta sin lectura sale igual, para que se sepa que está conectada", () => {
	const [f] = filasDeCuentas(["tuberia-falsa"], { consumoDe: () => undefined, nombreDe: (c) => c });
	assert.deepEqual([f.nombre, f.enUso, f.texto, f.conDato], ["tuberia-falsa", false, "sin lectura", false]);
});
