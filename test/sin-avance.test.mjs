import test from "node:test";
import assert from "node:assert/strict";
import { EXTENSION_DEL_TOPE } from "../lib/ayudante.ts";
import { fileURLToPath } from "node:url";
import { vigilarSinAvance } from "../lib/sin-avance.ts";
import { abrirTuberiaFalsa } from "./tuberia-falsa/servidor.mjs";
import { conversarConPi, rutaDePi } from "./tuberia-falsa/pi-temporal.mjs";

test("avisa a la tercera vuelta igual y frena desde la quinta, también cuando el ciclo tiene varios pasos", () => {
	for (const ciclo of [1, 2, 3, 4]) {
		const v = vigilarSinAvance();
		const pasos = Array.from({ length: ciclo }, (_, i) => ["bash", { command: `paso ${i}` }, "igual"]);
		for (let vuelta = 1; vuelta <= 5; vuelta++) {
			for (const [i, [h, e, r]] of pasos.entries()) {
				assert.equal(v.frenar(h, e), undefined, `ciclo ${ciclo}, vuelta ${vuelta}`);
				const aviso = v.anotar(h, e, r);
				assert.equal(!!aviso, vuelta > 3 || (vuelta === 3 && i === ciclo - 1), `ciclo ${ciclo}, vuelta ${vuelta}, paso ${i}`);
			}
		}
		assert.match(v.frenar(...pasos[0]), /^Blocked: this same action/);
		assert.equal(v.frenar("bash", { command: "otro camino" }), undefined, "algo distinto sí corre");
	}
});

test("si el resultado cambia o en medio hace otra cosa, no molesta", () => {
	const v = vigilarSinAvance();
	for (let i = 0; i < 30; i++) {
		assert.equal(v.frenar("bash", { command: "npm test" }), undefined);
		assert.equal(v.anotar("bash", { command: "npm test" }, `fallan ${i}`), undefined);
	}
	const w = vigilarSinAvance();
	for (let i = 0; i < 30; i++) {
		w.anotar("edit", { path: "a.ts", texto: i }, "ok");
		assert.equal(w.frenar("bash", { command: "npm test" }), undefined);
		assert.equal(w.anotar("bash", { command: "npm test" }, "falla"), undefined);
	}
});

test("un ayudante de verdad que repite lo mismo recibe el aviso, se le frena y entrega su informe", { skip: !rutaDePi() && "Pi no está instalado" }, async () => {
	const mirar = { herramienta: { nombre: "ls", argumentos: { path: "." } } };
	const t = await abrirTuberiaFalsa({ guion: [...Array.from({ length: 9 }, () => mirar), { texto: "Informe final." }] });
	const antes = process.env.OA_TOPE;
	process.env.OA_TOPE = "2000000";
	try {
		const r = await conversarConPi({ base: t.base, modelo: "falsa-beta", mensaje: "work", extra: ["-e", EXTENSION_DEL_TOPE, "--tools", "ls"] });
		assert.equal(r.codigo, 0, r.errores);
		assert.match(r.salida, /Informe final\./);
		const visto = t.pedidos.map((p) => JSON.stringify(p.mensajes));
		assert.doesNotMatch(visto[2], /repeating the same actions/);
		assert.match(visto[3], /repeating the same actions/);
		assert.match(visto[6], /Blocked: this same action already ran five times/);
		assert.equal(visto.at(-1).split("Blocked: this same action").length - 1, 4, "sigue frenado mientras insista");
	} finally {
		if (antes === undefined) delete process.env.OA_TOPE;
		else process.env.OA_TOPE = antes;
		await t.cerrar();
	}
});

test("en la conversación, la IA que repite lo mismo recibe el aviso, se le frena y, si insiste, se detiene", { skip: !rutaDePi() && "Pi no está instalado" }, async () => {
	const mirar = { herramienta: { nombre: "ls", argumentos: { path: "." } } };
	const t = await abrirTuberiaFalsa({ guion: [...Array.from({ length: 20 }, () => mirar), { texto: "Nunca llega aquí." }] });
	try {
		const extension = fileURLToPath(new URL("../extensions/sin-avance.ts", import.meta.url));
		const r = await conversarConPi({ base: t.base, modelo: "falsa-beta", mensaje: "mira", extra: ["-e", extension, "--tools", "ls"] });
		assert.doesNotMatch(r.salida, /Nunca llega aquí/);
		assert.equal(t.pedidos.length, 8, "cinco vueltas, tres frenos y se detiene");
		const ultimo = JSON.stringify(t.pedidos.at(-1).mensajes);
		assert.match(ultimo, /repeating the same actions/);
		assert.match(ultimo, /tell the person now what stopped you/);
	} finally {
		await t.cerrar();
	}
});

test("si entre un freno y otro la IA avanza, no se la detiene", { skip: !rutaDePi() && "Pi no está instalado" }, async () => {
	const mirar = { herramienta: { nombre: "ls", argumentos: { path: "." } } };
	const avance = (tanda) => Array.from({ length: 7 }, (_x, i) => ({ herramienta: { nombre: "ls", argumentos: { path: ".", limit: 10 * tanda + i + 1 } } }));
	const tanda = (n) => [...Array.from({ length: 6 }, () => mirar), ...avance(n)];
	const t = await abrirTuberiaFalsa({ guion: [...tanda(1), ...tanda(2), ...tanda(3), ...tanda(4), { texto: "Terminé el trabajo." }] });
	try {
		const extension = fileURLToPath(new URL("../extensions/sin-avance.ts", import.meta.url));
		const r = await conversarConPi({ base: t.base, modelo: "falsa-beta", mensaje: "mira", extra: ["-e", extension, "--tools", "ls"] });
		assert.match(r.salida, /Terminé el trabajo/);
		assert.match(JSON.stringify(t.pedidos.at(-1).mensajes), /already ran five times/);
	} finally {
		await t.cerrar();
	}
});
