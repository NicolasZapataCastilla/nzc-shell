import test from "node:test";
import assert from "node:assert/strict";
import { avisoDelTope, frenoDelTope, leerTope } from "../lib/aviso-del-tope.ts";
import { EXTENSION_DEL_TOPE } from "../lib/ayudante.ts";
import { abrirTuberiaFalsa } from "./tuberia-falsa/servidor.mjs";
import { conversarConPi, rutaDePi } from "./tuberia-falsa/pi-temporal.mjs";

test("el aviso sale al 70 % y el freno al 85 %, que deja terminar los archivos", () => {
	assert.equal(avisoDelTope(1_399_999, 2_000_000), undefined);
	assert.match(avisoDelTope(1_400_000, 2_000_000), /70% of the token budget.*final report/);
	assert.equal(frenoDelTope(1_699_999, 2_000_000, "bash"), undefined);
	assert.match(frenoDelTope(1_700_000, 2_000_000, "bash"), /^Blocked: 85%/);
	assert.equal(frenoDelTope(1_900_000, 2_000_000, "edit"), undefined);
	assert.equal(frenoDelTope(1_900_000, 2_000_000, "write"), undefined);
});

test("sin tope, o con uno que no es número, no hay aviso", () => {
	for (const v of [undefined, "", "x", "0", "-5", "Infinity"]) assert.equal(leerTope(v), undefined, String(v));
	assert.equal(leerTope("2000000"), 2_000_000);
});

test("un ayudante de verdad recibe el aviso, deja de probar y entrega su informe antes del tope", { skip: !rutaDePi() && "Pi no está instalado" }, async () => {
	const mirar = { herramienta: { nombre: "ls", argumentos: { path: "." } } };
	const t = await abrirTuberiaFalsa({ guion: [mirar, mirar, mirar, { texto: "Informe final." }] });
	const antes = process.env.OA_TOPE;
	process.env.OA_TOPE = "380";
	try {
		const r = await conversarConPi({ base: t.base, modelo: "falsa-beta", mensaje: "work", extra: ["-e", EXTENSION_DEL_TOPE, "--tools", "ls"] });
		assert.equal(r.codigo, 0, r.errores);
		assert.match(r.salida, /Informe final\./);
		const visto = t.pedidos.map((p) => JSON.stringify(p.mensajes));
		assert.equal(visto.length, 4);
		assert.doesNotMatch(visto[2], /token budget/, "a mitad de camino no molesta");
		assert.match(visto[3], /Blocked: 87% of the token budget/, "la tercera prueba ya no corre");
	} finally {
		if (antes === undefined) delete process.env.OA_TOPE;
		else process.env.OA_TOPE = antes;
		await t.cerrar();
	}
});
