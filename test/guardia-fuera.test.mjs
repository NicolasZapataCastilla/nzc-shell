import "./sin-variables-de-subagente.mjs";
import test from "node:test";
import { borrar } from "../lib/borrar.ts";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { escribeFueraDeLaZona } from "../lib/guardia.ts";
import { rutaDePi } from "./tuberia-falsa/pi-temporal.mjs";

delete process.env.OA_SUBAGENTE;
process.env.PI_CODING_AGENT_DIR = mkdtempSync(join(tmpdir(), "nzc-fuera-pi-"));
test.after(() => borrar(process.env.PI_CODING_AGENT_DIR, { carpeta: true }));

const zona = join("E:", "Proyectos", "26_11_N01 Ejemplo");
const cwd = join(zona, "1 Principal");

test("dentro del proyecto, en cualquiera de sus partes, no pregunta", () => {
	assert.equal(escribeFueraDeLaZona("notas.md", { cwd, zona }), false);
	assert.equal(escribeFueraDeLaZona(join(zona, "0_Memoria", "wiki", "index.md"), { cwd, zona }), false);
	assert.equal(escribeFueraDeLaZona("../0_Memoria/notas.md", { cwd, zona }), false);
});

test("fuera del proyecto pregunta, también con rutas relativas que salen", () => {
	assert.equal(escribeFueraDeLaZona(join("E:", "Proyectos", "26_11_N02 Otro", "1 Principal", "a.md"), { cwd, zona }), true);
	assert.equal(escribeFueraDeLaZona("../../26_11_N02 Otro/a.md", { cwd, zona }), true);
	assert.equal(escribeFueraDeLaZona(`${zona} copia\\a.md`, { cwd, zona }), true);
});

test("la carpeta temporal del sistema no cuenta como afuera; una ruta vacía tampoco", () => {
	const temporal = join("C:", "Temp");
	assert.equal(escribeFueraDeLaZona(join(temporal, "prueba", "a.txt"), { cwd, zona, temporal }), false);
	assert.equal(escribeFueraDeLaZona("", { cwd, zona }), false);
});

const PI = rutaDePi();
const PAQUETES = { "@earendil-works/pi-coding-agent": "dist/index.js", "@earendil-works/pi-tui": "node_modules/@earendil-works/pi-tui/dist/index.js", "@earendil-works/pi-ai": "node_modules/@earendil-works/pi-ai/dist/index.js" };

async function conGuardia(cuerpo) {
	const raizPi = join(PI, "..", "..", "..");
	(await import("node:module")).registerHooks({ resolve: (e, c, sig) => (PAQUETES[e] ? { url: pathToFileURL(join(raizPi, PAQUETES[e])).href, shortCircuit: true } : sig(e, c)) });
	const { default: guardia } = await import("../extensions/guardia.ts");
	const manejadores = [];
	guardia({ on: (evento, f) => evento === "tool_call" && manejadores.push(f), getAllTools: () => [] });
	const llamar = async (evento, ctx) => {
		for (const f of manejadores) {
			const r = await f(evento, ctx);
			if (r) return r;
		}
		return undefined;
	};
	await cuerpo(llamar);
}

test("la extensión: escribir afuera sin pantalla se frena; con pantalla, pregunta y respeta la respuesta; leer afuera pasa", { skip: !PI && "Pi no está instalado" }, async () => {
	const carpeta = mkdtempSync(join(tmpdir(), "nzc-fuera-"));
	try {
		const otra = join("E:", "Otro proyecto", "a.md");
		await conGuardia(async (llamar) => {
			const sinPantalla = { cwd: carpeta, hasUI: false, mode: "rpc", ui: { notify() {} } };
			assert.equal((await llamar({ toolName: "write", input: { path: otra } }, sinPantalla))?.block, true);
			assert.equal(await llamar({ toolName: "read", input: { path: otra } }, sinPantalla), undefined, "leer afuera no se frena");
			assert.equal(await llamar({ toolName: "write", input: { path: join(carpeta, "a.md") } }, sinPantalla), undefined, "dentro de la carpeta de la sesión pasa");

			const preguntas = [];
			const responde = (respuesta) => ({ cwd: carpeta, hasUI: true, mode: "rpc", ui: { notify() {}, select: async (titulo, opciones) => { preguntas.push([titulo, opciones]); return respuesta; } } });
			assert.equal((await llamar({ toolName: "edit", input: { path: otra } }, responde("No permitir")))?.block, true);
			assert.equal(await llamar({ toolName: "edit", input: { path: otra } }, responde("Permitir esta vez")), undefined);
			assert.equal(preguntas.length, 2);
			assert.match(preguntas[0][0], /El agente quiere escribir fuera de este proyecto/);
			assert.deepEqual(preguntas[0][1], ["Permitir esta vez", "No permitir"]);
		});
	} finally {
		borrar(carpeta, { carpeta: true });
	}
});

test("la extensión: al negar un borrado, el agente avisa que no se hizo y se detiene, sin volver a preguntar", { skip: !PI && "Pi no está instalado" }, async () => {
	const carpeta = mkdtempSync(join(tmpdir(), "nzc-negar-"));
	try {
		await conGuardia(async (llamar) => {
			const negar = { cwd: carpeta, hasUI: true, mode: "rpc", ui: { notify() {}, select: async () => "No permitir" } };
			const r = await llamar({ toolName: "bash", input: { command: "rm -rf borrador" } }, negar);
			assert.equal(r?.block, true);
			assert.doesNotMatch(r.reason, /ask the user/i);
			assert.match(r.reason, /tell the user .* not done/i);
			assert.match(r.reason, /stop/i);
		});
	} finally {
		borrar(carpeta, { carpeta: true });
	}
});

test("la extensión: escribir fuera del proyecto con la consola pregunta como write", { skip: !PI && "Pi no está instalado" }, async () => {
	const carpeta = mkdtempSync(join(tmpdir(), "nzc-fuera-consola-"));
	try {
		await conGuardia(async (llamar) => {
			const preguntas = [];
			const responde = (respuesta) => ({ cwd: carpeta, hasUI: true, mode: "rpc", ui: { notify() {}, select: async (titulo, opciones) => { preguntas.push([titulo, opciones]); return respuesta; } } });
			assert.equal((await llamar({ toolName: "bash", input: { command: "cp nota.md \"E:/Otro proyecto/nota.md\"" } }, responde("No permitir")))?.block, true);
			assert.match(preguntas[0]?.[0] ?? "", /El agente quiere escribir fuera de este proyecto/);
			assert.equal(await llamar({ toolName: "bash", input: { command: "echo hola > /c/Windows/x.txt" } }, responde("Permitir esta vez")), undefined);
			assert.equal(preguntas.length, 2);
			assert.equal((await llamar({ toolName: "bash", input: { command: "echo hola > E:/Otro/x.md" } }, { cwd: carpeta, hasUI: false, mode: "rpc", ui: { notify() {} } }))?.block, true, "sin pantalla se frena");
			const antes = preguntas.length;
			for (const c of ["echo hola > notas.md", "cp a.md Invitados/a.md", `echo x > ${join(tmpdir(), "nzc-borrador.txt").replace(/\\/g, "/")}`, "node x.js 2>/dev/null"]) assert.equal(await llamar({ toolName: "bash", input: { command: c } }, responde("No permitir")), undefined, c);
			assert.equal(preguntas.length, antes, "dentro del proyecto o en la temporal no pregunta");
		});
	} finally {
		borrar(carpeta, { carpeta: true });
	}
});
