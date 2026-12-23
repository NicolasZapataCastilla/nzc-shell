import test from "node:test";
import assert from "node:assert/strict";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { rutaDePi } from "./tuberia-falsa/pi-temporal.mjs";

const PI = rutaDePi();
let crearBarra;
if (PI) {
	const tui = pathToFileURL(join(PI, "..", "..", "..", "node_modules", "@earendil-works", "pi-tui", "dist", "index.js")).href;
	(await import("node:module")).registerHooks({ resolve: (e, c, sig) => (e === "@earendil-works/pi-tui" ? { url: tui, shortCircuit: true } : sig(e, c)) });
	({ crearBarra } = await import("../lib/barra.ts"));
}
const conPi = { skip: !PI && "Pi no está instalado" };

const tema = { fg: (_r, t) => t, bg: (_r, t) => t, bold: (t) => t };
const base = { modelo: "falsa-alfa", esfuerzo: undefined, contextoPorcentaje: 12, uso5h: 96, uso7d: 40, costo: 0.123, tokens: 4200, suscripcion: false, modo: "normal", razonamiento: false };

test("con lugar: el reparto al final de la fila 1 y la cuenta al final de la fila 2, con el gasto y los tokens", conPi, () => {
	const b = crearBarra(tema, () => ({ ...base, reparto: "Diario", cuenta: { nombre: "Claude", otra: true } }), () => {}, () => {});
	const [f1, f2] = b.render(110);
	assert.match(f1, /falsa-alfa .* Normal .* Diario +\$0\.123/);
	assert.match(f2, /5h .* 96% .* ⇄ Claude 👁 +4,2 mil tokens/);
});

test("sin lugar: se ocultan el reparto y la cuenta, y el gasto y los tokens se quedan", conPi, () => {
	const b = crearBarra(tema, () => ({ ...base, reparto: "Un reparto con nombre largo", cuenta: { nombre: "Una cuenta larga", otra: false, saldo: "4.20 USD" } }), () => {}, () => {});
	const [f1, f2] = b.render(64);
	assert.ok(!f1.includes("Un reparto con nombre largo") && f1.includes("$0.123"), f1);
	assert.ok(!f2.includes("⇄") && f2.includes("tokens"), f2);
	const c = crearBarra(tema, () => ({ ...base, tokens: 0, cuenta: { nombre: "Claude", otra: true, saldo: "4.20 USD" } }), () => {}, () => {});
	const [, g2] = c.render(64);
	assert.ok(g2.includes("⇄ Claude 👁") && !g2.includes("USD"), g2);
});

test("clic en el reparto y en la cuenta llaman a sus menús", conPi, () => {
	const llamados = [];
	const b = crearBarra(tema, () => ({ ...base, reparto: "Diario", cuenta: { nombre: "Claude", otra: false } }), () => llamados.push("modelo"), () => {}, undefined, undefined, undefined, { alClicReparto: () => llamados.push("reparto"), alClicCuenta: () => llamados.push("cuenta") });
	const [f1, f2] = b.render(110);
	b.handleMouse({ type: "click", button: "left", x: f1.indexOf("Diario") + 1, y: 0 });
	b.handleMouse({ type: "click", button: "left", x: f2.indexOf("⇄") + 1, y: 1 });
	b.handleMouse({ type: "click", button: "left", x: 2, y: 0 });
	assert.deepEqual(llamados, ["reparto", "cuenta", "modelo"]);
});

test("una cuenta por API muestra su saldo en lugar de 5h y 7d, sin repetirlo en el botón de la cuenta", conPi, () => {
	const b = crearBarra(tema, () => ({ ...base, uso5h: undefined, uso7d: undefined, saldo: "1.99 USD", cuenta: { nombre: "DeepSeek", otra: false, saldo: "1.99 USD" } }), () => {}, () => {});
	const [, f2] = b.render(110);
	assert.match(f2, /saldo 1\.99 USD/);
	assert.ok(!/\b5h\b|\b7d\b/.test(f2), f2);
	assert.equal(f2.split("USD").length - 1, 1, f2);
	assert.ok(f2.includes("⇄ DeepSeek"), f2);
});

test("una suscripción sigue mostrando sus ventanas aunque no tenga saldo", conPi, () => {
	const b = crearBarra(tema, () => ({ ...base, cuenta: { nombre: "ChatGPT", otra: false } }), () => {}, () => {});
	const [, f2] = b.render(110);
	assert.match(f2, /5h .*96% .*7d .*40%/);
	assert.ok(!f2.includes("saldo"), f2);
});
