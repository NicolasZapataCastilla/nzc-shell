import test from "node:test";
import { borrar } from "../lib/borrar.ts";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { avisoDeTecho, estimarTokens, leerPresupuesto, pesoDeArranque, seccionArranque } from "../lib/arranque.ts";
import arranque from "../extensions/arranque.ts";

delete process.env.OA_SUBAGENTE;

const entrada = {
	instrucciones: "x".repeat(4000),
	archivos: [{ path: "E:/Proyectos/A/AGENTS.md", content: "y".repeat(6000) }, { path: "E:/Proyectos/A/2 Documentos/AGENTS.md", content: "z".repeat(400) }],
	herramientas: [{ name: "chica", description: "a" }, { name: "grande", description: "b".repeat(2000), parameters: { type: "object" } }],
};

test("estima a razón de unas 4 letras por token y ordena de mayor a menor", () => {
	assert.equal(estimarTokens("abcd".repeat(10)), 10);
	const p = pesoDeArranque(entrada);
	assert.equal(p.instrucciones, 1000);
	assert.equal(p.herramientas[0].nombre, "grande");
	assert.equal(p.archivos[0].caracteres, 6000);
	assert.equal(p.total, p.instrucciones + p.herramientas.reduce((s, h) => s + h.tokens, 0));
});

test("avisa solo por encima del techo, con las herramientas que más pesan", () => {
	const p = pesoDeArranque(entrada);
	assert.equal(avisoDeTecho(p, { techoArranque: p.total, metaArranque: null, topeArchivoDeContexto: 5000 }), undefined);
	const aviso = avisoDeTecho(p, { techoArranque: 100, metaArranque: null, topeArchivoDeContexto: 5000 });
	assert.match(aviso, /por encima del techo/);
	assert.match(aviso, /grande/);
});

test("la sección del arranque marca el archivo de contexto que pasa el tope y muestra lo real", () => {
	const s = seccionArranque(pesoDeArranque(entrada), { techoArranque: 100, metaArranque: 50, topeArchivoDeContexto: 5000 }, 2345, new Map([["grande", 3]]));
	assert.match(s, /\| AGENTS\.md ⚠ en E:\/Proyectos\/A \| 6\.000/);
	assert.match(s, /Real del primer pedido según el modelo: 2\.345/);
	assert.match(s, /meta: 50/);
	assert.match(s, /\| grande \| ≈ \d+ \| 3 \|/);
});

test("el presupuesto se lee del archivo y lo que falte toma el valor por defecto", () => {
	const dir = mkdtempSync(join(tmpdir(), "presupuesto-"));
	try {
		writeFileSync(join(dir, "p.json"), JSON.stringify({ techoArranque: 1234 }));
		assert.deepEqual(leerPresupuesto(join(dir, "p.json")), { techoArranque: 1234, metaArranque: null, topeArchivoDeContexto: 5000, limiteBusquedaDeHerramientas: 3 });
		assert.equal(leerPresupuesto(join(dir, "no-existe.json")).techoArranque, 30000);
		assert.equal(leerPresupuesto().techoArranque, 18000);
	} finally {
		borrar(dir, { carpeta: true });
	}
});

test("la búsqueda de herramientas trae como máximo el límite del presupuesto, salvo que el modelo pida otra cantidad", () => {
	const manejadores = new Map();
	arranque({ on: (nombre, fn) => manejadores.set(nombre, [...(manejadores.get(nombre) ?? []), fn]) });
	const alLlamar = (toolName, input) => {
		for (const fn of manejadores.get("tool_call") ?? []) fn({ toolName, input });
		return input;
	};
	assert.equal(alLlamar("tool_search", { query: "memoria" }).limit, leerPresupuesto().limiteBusquedaDeHerramientas);
	assert.equal(alLlamar("tool_search", { query: "memoria", limit: 6 }).limit, 6);
	assert.equal(alLlamar("read", { path: "x" }).limit, undefined);
});

test("la sección del arranque dice el lugar y las herramientas diferidas", () => {
	const s = seccionArranque(pesoDeArranque(entrada), { techoArranque: 100, metaArranque: null, topeArchivoDeContexto: 5000, limiteBusquedaDeHerramientas: 3 }, undefined, new Map(), { lugar: "otra carpeta", diferidas: ["delegar", "todo"] });
	assert.match(s, /\*\*Lugar: otra carpeta\.\*\*/);
	assert.match(s, /Diferidas, al alcance de la búsqueda de herramientas \(2\): delegar, todo\./);
});

test("el aviso del techo se lee sin jerga primero y con el dato técnico después, sin rutas internas", () => {
	const p = pesoDeArranque(entrada);
	assert.equal(avisoDeTecho(p, { techoArranque: Math.ceil(p.total / 1.08), metaArranque: null, topeArchivoDeContexto: 5000 }), undefined, "por poco no interrumpe a nadie");
	const aviso = avisoDeTecho(p, { techoArranque: 100, metaArranque: null, topeArchivoDeContexto: 5000 });
	assert.match(aviso, /^Esta conversación arranca con más de lo recomendado: cada pedido gasta un poco más\./);
	assert.match(aviso, /clic en el medidor «ctx» de la barra/);
	assert.doesNotMatch(aviso, /config\/presupuesto\.json/);
});
