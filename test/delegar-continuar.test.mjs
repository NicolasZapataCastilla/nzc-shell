import "./sin-variables-de-subagente.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { borrar } from "../lib/borrar.ts";
import { modelosDePi, rutaDePi } from "./tuberia-falsa/pi-temporal.mjs";
import { abrirTuberiaFalsa } from "./tuberia-falsa/servidor.mjs";

const PI = rutaDePi();
const SALTO = { skip: !PI && "Pi no está instalado" };
const PAQUETES = { "@earendil-works/pi-coding-agent": "dist/index.js", "@earendil-works/pi-tui": "node_modules/@earendil-works/pi-tui/dist/index.js", "@earendil-works/pi-ai": "node_modules/@earendil-works/pi-ai/dist/index.js" };
const RESULT = "\n\nRESULT\nstatus: done\nsummary: listo\nfiles: hoja.html\nrisks: none\nnext: none";

test("corregir a un ayudante sigue su misma conversación, con sus skills y sus archivos; al cerrar no queda nada", SALTO, async () => {
	const raizPi = join(PI, "..", "..", "..");
	(await import("node:module")).registerHooks({ resolve: (e, c, sig) => (PAQUETES[e] ? { url: pathToFileURL(join(raizPi, PAQUETES[e])).href, shortCircuit: true } : sig(e, c)) });
	const t = await abrirTuberiaFalsa();
	const temporal = mkdtempSync(join(tmpdir(), "continuar-"));
	const agente = join(temporal, "agente");
	const trabajo = join(temporal, "trabajo");
	mkdirSync(join(agente, "agents"), { recursive: true });
	mkdirSync(trabajo);
	const VARIABLES = ["PI_CODING_AGENT_DIR", "TEMP", "TMP", "TMPDIR"];
	const antes = { argv: process.argv[1], ...Object.fromEntries(VARIABLES.map((v) => [v, process.env[v]])) };
	try {
		writeFileSync(join(agente, "models.json"), JSON.stringify(modelosDePi(t.base)));
		writeFileSync(join(agente, "agents", "trabajador.md"), "---\nname: trabajador\ndescription: escribe\ntools: read, write\nlevel: ejecucion\n---\nBuild.\n");
		process.env.PI_CODING_AGENT_DIR = agente;
		process.env.TEMP = process.env.TMP = process.env.TMPDIR = temporal;
		process.argv[1] = PI;
		const { default: delegar } = await import("../extensions/delegar.ts");
		let herramienta;
		const oyentes = {};
		delegar({
			registerTool: (h) => {
				if (h.name === "delegar") herramienta = h;
			},
			on: (nombre, fn) => {
				oyentes[nombre] = [...(oyentes[nombre] ?? []), fn];
			},
			getThinkingLevel: () => "off",
			getCommands: () => [{ name: "skill:pantallas", source: "skill", sourceInfo: { path: join(temporal, "pantallas", "SKILL.md") } }],
		});
		const modelo = { provider: "tuberia-falsa", id: "falsa-alfa", reasoning: false, baseUrl: t.base };
		const rama = [{ type: "message", message: { role: "user", content: [{ type: "text", text: "Crea la hoja de la tienda" }] } }];
		const ctx = { cwd: trabajo, hasUI: false, ui: { notify: () => {} }, model: modelo, modelRegistry: { find: () => modelo, getAvailable: () => [modelo] }, sessionManager: { getBranch: () => rama }, getContextUsage: () => ({ tokens: 90_000, contextWindow: 200_000 }) };
		const pedir = async (p) => {
			const r = await herramienta.execute("1", p, undefined, () => {}, ctx);
			return { error: r.isError, texto: r.content[0].text };
		};
		const de = () => JSON.stringify(t.pedidos.at(-1).mensajes.filter((m) => m.role !== "system"));

		const sola = await pedir({ motivo: "construir", puesto: "trabajador", encargo: "Build it.", archivos: ["hoja.html"] });
		assert.match(sola.texto, /^Not delegated: a helper builds only when the person asked for it/);
		assert.equal(t.pedidos.length, 0, "no llegó a gastar nada");
		assert.match((await pedir({ motivo: "contexto", puesto: "trabajador", encargo: "x", continuar: "otro" })).texto, /there is no helper "otro"/);
		assert.match((await pedir({ motivo: "contexto", puesto: "trabajador", encargo: "x", archivos: ["a"], skills: ["nada"] })).texto, /unknown skills: nada\. Available: pantallas/);

		t.sumarGuion({ modelo: "falsa-alfa", texto: `Built.${RESULT}` });
		const uno = await pedir({ motivo: "contexto", puesto: "trabajador", encargo: "Write the sheet.", archivos: ["hoja.html"], skills: ["pantallas"] });
		assert.ok(!uno.error, uno.texto);
		assert.match(de(), /Write the sheet.*Crea la hoja de la tienda.*pantallas\/SKILL\.md/s);

		t.sumarGuion({ modelo: "falsa-alfa", texto: `Corrected.${RESULT}` });
		const dos = await pedir({ motivo: "contexto", puesto: "trabajador", encargo: "Make the button blue.", continuar: "trabajador" });
		assert.ok(!dos.error, dos.texto);
		const cuerpo = de();
		assert.match(cuerpo, /Write the sheet.*Built\..*Make the button blue/s, "recuerda lo que ya hizo");
		assert.match(cuerpo, /Make the button blue\.(?:(?!Crea la hoja).)*$/s, "la corrección no repite el pedido");
		assert.match(cuerpo, /only create or modify these files: hoja\.html/);

		t.sumarGuion({ modelo: "falsa-alfa", texto: `Other.${RESULT}` });
		const tres = await pedir({ motivo: "contexto", puesto: "trabajador", encargo: "Write the other sheet.", archivos: ["otra.html"] });
		assert.match(uno.texto, /To correct this one: continuar "trabajador"/);
		assert.match(tres.texto, /To correct this one: continuar "trabajador 2"/, "otro encargo del mismo puesto no pisa al primero");
		t.sumarGuion({ modelo: "falsa-alfa", texto: `Fixed.${RESULT}` });
		await pedir({ motivo: "contexto", puesto: "trabajador", encargo: "Bigger title.", continuar: "trabajador" });
		assert.match(de(), /Write the sheet\..*Bigger title/s);
		assert.doesNotMatch(de(), /Write the other sheet/);

		const carpetas = () => readdirSync(temporal).filter((n) => n.startsWith("oa-ayudantes-"));
		assert.equal(carpetas().length, 1);
		for (const fn of oyentes.session_shutdown) await fn({}, ctx);
		assert.equal(carpetas().length, 0);
		assert.equal(existsSync(trabajo), true);
	} finally {
		process.argv[1] = antes.argv;
		for (const v of VARIABLES) {
			if (antes[v] === undefined) delete process.env[v];
			else process.env[v] = antes[v];
		}
		await t.cerrar();
		borrar(temporal, { carpeta: true });
	}
});
