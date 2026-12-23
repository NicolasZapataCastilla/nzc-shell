import test from "node:test";
import { borrar } from "../lib/borrar.ts";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { rutaDePi } from "./tuberia-falsa/pi-temporal.mjs";

delete process.env.OA_SUBAGENTE;

const PI = rutaDePi();
const PAQUETES = { "@earendil-works/pi-coding-agent": "dist/index.js", "@earendil-works/pi-tui": "node_modules/@earendil-works/pi-tui/dist/index.js", "@earendil-works/pi-ai": "node_modules/@earendil-works/pi-ai/dist/index.js" };
let memoria;
async function cargar() {
	if (memoria) return memoria;
	const raizPi = join(PI, "..", "..", "..");
	(await import("node:module")).registerHooks({ resolve: (e, c, sig) => (PAQUETES[e] ? { url: pathToFileURL(join(raizPi, PAQUETES[e])).href, shortCircuit: true } : sig(e, c)) });
	memoria = (await import("../extensions/memoria.ts")).default;
	return memoria;
}
const SIN_PI = { skip: !PI && "Pi no está instalado" };

const CLAVE_MOTOR = Symbol.for("memoriam.motor");

async function preparar() {
	const registrar = await cargar();
	const pedidos = [];
	globalThis[CLAVE_MOTOR] = {
		pedir: async (ruta) => {
			pedidos.push(ruta);
			return ruta.startsWith("/project/current") ? { project: "prueba" } : [];
		},
	};
	const manejadores = new Map();
	registrar({ on: (nombre, fn) => manejadores.set(nombre, fn), registerTool: () => {} });
	return { pedidos, manejadores };
}
const esperar = () => new Promise((r) => setImmediate(r));

test("sin pantalla, la pestaña MEMORIA no pide nada a Memoriam al empezar ni al terminar el turno", SIN_PI, async (t) => {
	const carpeta = mkdtempSync(join(tmpdir(), "memoria-sin-pantalla-"));
	t.mock.timers.enable({ apis: ["setTimeout"] });
	try {
		const { pedidos, manejadores } = await preparar();
		const ctx = { cwd: carpeta, hasUI: false };
		manejadores.get("session_start")({}, ctx);
		t.mock.timers.tick(3000);
		await manejadores.get("agent_end")({}, ctx);
		await esperar();
		assert.deepEqual(pedidos, []);
	} finally {
		t.mock.timers.reset();
		delete globalThis[CLAVE_MOTOR];
		borrar(carpeta, { carpeta: true });
	}
});

test("si la memoria no responde al empezar, vuelve a leer sola y recién al final lo dice", SIN_PI, async (t) => {
	const carpeta = mkdtempSync(join(tmpdir(), "memoria-tarda-"));
	t.mock.timers.enable({ apis: ["setTimeout"] });
	try {
		const { manejadores } = await preparar();
		const { acciones } = await import("../lib/acciones.ts");
		let veces = 0;
		let responde = false;
		globalThis[CLAVE_MOTOR] = {
			pedir: async (ruta) => {
				veces++;
				if (!responde) throw new Error("could not reach the server");
				return ruta.startsWith("/project/current") ? { project: "prueba" } : [];
			},
		};
		const ctx = { cwd: carpeta, hasUI: true };
		const pasar = async (ms) => {
			t.mock.timers.tick(ms);
			await esperar();
		};
		manejadores.get("session_start")({}, ctx);
		await pasar(2500);
		assert.equal(acciones().memoria.vista().estado, "cargando", "mientras reintenta no asusta");
		await pasar(1500);
		assert.equal(veces, 2);
		responde = true;
		await pasar(4000);
		assert.equal(acciones().memoria.vista().estado, "lista");
		responde = false;
		await manejadores.get("agent_end")({}, ctx);
		await esperar();
		for (const ms of [1500, 4000, 8000]) await pasar(ms);
		assert.equal(acciones().memoria.vista().estado, "error");
	} finally {
		t.mock.timers.reset();
		delete globalThis[CLAVE_MOTOR];
		borrar(carpeta, { carpeta: true });
	}
});

test("con pantalla, la pestaña MEMORIA sigue leyendo al empezar y al terminar el turno", SIN_PI, async (t) => {
	const carpeta = mkdtempSync(join(tmpdir(), "memoria-con-pantalla-"));
	t.mock.timers.enable({ apis: ["setTimeout"] });
	try {
		const { pedidos, manejadores } = await preparar();
		const ctx = { cwd: carpeta, hasUI: true };
		manejadores.get("session_start")({}, ctx);
		t.mock.timers.tick(3000);
		await esperar();
		const alEmpezar = pedidos.length;
		assert.ok(alEmpezar > 0, "lee al empezar la sesión");
		await manejadores.get("agent_end")({}, ctx);
		await esperar();
		assert.ok(pedidos.length > alEmpezar, "lee al terminar el turno");
	} finally {
		t.mock.timers.reset();
		delete globalThis[CLAVE_MOTOR];
		borrar(carpeta, { carpeta: true });
	}
});
