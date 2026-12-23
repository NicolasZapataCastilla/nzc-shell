import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { anotarConsumo, consumoDe, olvidarConsumos } from "../lib/cuentas/consumo.ts";
import { anotarCabeceras, esSuscripcion, LECTORES, nombreDeLaCuenta, vigilarLectores } from "../lib/cuentas/lectores.ts";

const ahora = new Date(2026, 10, 23, 10, 0).getTime();

test("el registro trae los lectores de Claude, ChatGPT y DeepSeek, cada uno con su nombre y sus cuentas", () => {
	assert.deepEqual(LECTORES.map((l) => l.nombre), ["Claude", "ChatGPT", "DeepSeek"]);
	for (const l of LECTORES) assert.ok(l.cuentas.length > 0, l.nombre);
	assert.equal(nombreDeLaCuenta("claude-bridge"), "Claude");
	assert.equal(nombreDeLaCuenta("openai"), "ChatGPT");
	assert.equal(nombreDeLaCuenta("openai-codex"), "ChatGPT");
	assert.equal(nombreDeLaCuenta("tuberia-falsa"), undefined);
});

test("las cabeceras de Claude se anotan a la cuenta que respondió, con cualquier mayúscula", () => {
	olvidarConsumos();
	anotarCabeceras({ "Anthropic-Ratelimit-Unified-5h-Utilization": "0.25", "anthropic-ratelimit-unified-7d-utilization": "0.5" }, "anthropic", ahora);
	assert.deepEqual(consumoDe("anthropic")?.ventanas?.map((v) => [v.minutos, v.uso]), [[300, 25], [10_080, 50]]);
	anotarCabeceras({ "anthropic-ratelimit-unified-5h-utilization": "0.3" }, "claude-bridge", ahora);
	assert.equal(consumoDe("claude-bridge")?.ventanas?.find((v) => v.minutos === 300)?.uso, 30);
});

test("las cabeceras de ChatGPT se anotan a su cuenta, como sin probar; sin cabeceras no se anota nada", () => {
	olvidarConsumos();
	anotarCabeceras({ "x-codex-primary-used-percent": "40", "x-codex-primary-window-minutes": "300" }, "openai", ahora);
	const c = consumoDe("openai");
	assert.equal(c?.nombre, "ChatGPT");
	assert.equal(c?.origen, "sin probar");
	assert.deepEqual(c?.ventanas?.map((v) => [v.minutos, v.uso]), [[300, 40]]);
	anotarCabeceras({ "content-type": "text/plain" }, "deepseek", ahora);
	assert.equal(consumoDe("deepseek"), undefined);
});

test("un lector nuevo se enchufa sin tocar nada más: lee sus cabeceras y arranca su lectura", () => {
	olvidarConsumos();
	const vigilados = [];
	const falso = {
		nombre: "Falsa",
		cuentas: ["tuberia-falsa"],
		anotarCabeceras(h, proveedor, momento) {
			const uso = Number(h["x-falsa-uso"]);
			if (proveedor === "tuberia-falsa" && Number.isFinite(uso)) anotarConsumo({ cuenta: proveedor, nombre: "Falsa", via: "suscripcion", origen: "simulado", ventanas: [{ minutos: 60, uso }], leido: momento });
		},
		vigilar(modelos) {
			vigilados.push(modelos.length);
			return () => vigilados.push("detenido");
		},
	};
	anotarCabeceras({ "X-Falsa-Uso": "12" }, "tuberia-falsa", ahora, [falso]);
	assert.equal(consumoDe("tuberia-falsa")?.ventanas?.[0]?.uso, 12);
	const dejar = vigilarLectores([{ provider: "tuberia-falsa" }], [falso]);
	dejar();
	assert.deepEqual(vigilados, [1, "detenido"]);
});

test("un lector que falla no frena a los demás", () => {
	olvidarConsumos();
	const roto = { nombre: "Roto", cuentas: ["rota"], anotarCabeceras() { throw new Error("roto"); }, vigilar() { throw new Error("roto"); } };
	anotarCabeceras({ "x-codex-primary-used-percent": "10", "x-codex-primary-window-minutes": "300" }, "openai", ahora, [roto, ...LECTORES]);
	assert.equal(consumoDe("openai")?.ventanas?.[0]?.uso, 10);
	assert.doesNotThrow(() => vigilarLectores([], [roto])());
});

test("la suscripción por puente sale del registro", () => {
	assert.equal(esSuscripcion({ provider: "claude-bridge" }), true);
	assert.equal(esSuscripcion({ provider: "openai" }, () => true), true, "ChatGPT conectado con /login");
	assert.equal(esSuscripcion({ provider: "openai" }), false);
	assert.equal(esSuscripcion(undefined), false);
});

test("la barra y el cupo no nombran a ningún lector: todo pasa por el registro", () => {
	for (const archivo of ["extensions/explorador.ts", "extensions/cupo.ts"]) {
		const texto = readFileSync(new URL(`../${archivo}`, import.meta.url), "utf8");
		for (const nombre of ["anthropic-ratelimit", "x-codex", "consumoDeCabecerasChatgpt", "consumoDeClaude", "anotarUso", "vigilarUso", "hayCuentaDeClaude", "PUENTES_DE_SUSCRIPCION", "cuentas/chatgpt"])
			assert.ok(!texto.includes(nombre), `${archivo} nombra ${nombre}`);
	}
});
