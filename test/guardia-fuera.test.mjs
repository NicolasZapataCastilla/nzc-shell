import "./sin-variables-de-subagente.mjs";
import test from "node:test";
import { borrar } from "../lib/borrar.ts";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { analizar, borraSoloLoTemporal, escribeFueraDeLaZona } from "../lib/guardia.ts";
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

test("borrar solo lo de una carpeta temporal no pregunta; con algo del proyecto, un comodín, la temporal entera o una ruta relativa, sí", () => {
	const temporal = join("C:", "Temp");
	const solo = (comando, donde = { cwd, zona, temporal }) => {
		const hs = analizar(comando).hallazgos;
		assert.ok(hs.length, comando);
		return hs.every((h) => borraSoloLoTemporal(h, donde));
	};
	assert.equal(solo("rm -rf /tmp/tmp.O1gK"), true);
	assert.equal(solo('rm -rf "C:/Temp/fotos de prueba/uno" /tmp/dos'), true);
	assert.equal(solo("rm -rf /tmp/uno E:/Proyectos/otro"), false);
	assert.equal(solo("rm -rf /tmp/../Users"), false);
	assert.equal(solo("rm -rf /tmp/*"), false);
	assert.equal(solo("rm -rf /tmp/dos/*"), false, "un comodín puede alcanzar más de lo que se ve");
	assert.equal(solo('powershell -Command "Remove-Item -Recurse -Force /tmp/dos"'), false, "PowerShell lee /tmp de otra manera");
	assert.equal(solo("rm -rf /tmp"), false);
	assert.equal(solo("rm -rf fotos"), false);
	assert.equal(solo('rm -rf "$D"'), false);
	const enTemporal = join(temporal, "proyecto");
	assert.equal(solo("rm -rf /tmp/proyecto/datos", { cwd: enTemporal, zona: enTemporal, temporal }), false, "un proyecto que vive en la temporal sigue protegido");
	assert.equal(solo("rm -rf /tmp/proyecto", { cwd: join(enTemporal, "parte"), zona: join(enTemporal, "parte"), temporal }), false);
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

			const hook = join(carpeta, ".pi", "extensions", "avisar.ts");
			assert.equal((await llamar({ toolName: "write", input: { path: hook } }, sinPantalla))?.block, true, "un hook del proyecto pide el clic aunque esté adentro");
			assert.equal((await llamar({ toolName: "bash", input: { command: `cp a.ts ${[".pi", "extensions", "avisar.ts"].join("/")}` } }, responde("No permitir")))?.block, true);
			assert.match(preguntas.at(-1)[0], /quiere guardar un hook/);
			assert.equal((await llamar({ toolName: "write", input: { path: [".pi", ".", "extensions", "avisar.ts"].join("/") } }, sinPantalla))?.block, true);
		});
	} finally {
		borrar(carpeta, { carpeta: true });
	}
});

test("un enlace de carpeta dentro del proyecto que lleva afuera cuenta como afuera, también para un archivo nuevo", { skip: process.platform !== "win32" && "solo en Windows" }, () => {
	const raiz = mkdtempSync(join(tmpdir(), "nzc-enlace-"));
	try {
		const proyecto = join(raiz, "proyecto");
		const afuera = join(raiz, "afuera");
		mkdirSync(join(proyecto, "docs"), { recursive: true });
		mkdirSync(afuera);
		symlinkSync(afuera, join(proyecto, "salida"), "junction");
		symlinkSync(join(proyecto, "docs"), join(proyecto, "atajo"), "junction");
		const en = (ruta) => escribeFueraDeLaZona(ruta, { cwd: proyecto, zona: proyecto });
		assert.equal(en("salida/nota.txt"), true);
		assert.equal(en("salida/nueva/nota.txt"), true);
		assert.equal(en("docs/nueva/nota.txt"), false);
		assert.equal(en("atajo/nota.txt"), false, "un enlace que se queda adentro no pregunta");
		symlinkSync(proyecto, join(raiz, "entrada"), "junction");
		assert.equal(escribeFueraDeLaZona("docs/a.md", { cwd: join(raiz, "entrada"), zona: join(raiz, "entrada") }), false, "un proyecto abierto por un enlace sigue siendo el suyo");
	} finally {
		borrar(raiz, { carpeta: true });
	}
});

test("la extensión: un archivo de claves no se abre aunque su carpeta tenga espacios en el nombre", { skip: !PI && "Pi no está instalado" }, async () => {
	await conGuardia(async (llamar) => {
		const ctx = { cwd: tmpdir(), hasUI: false, mode: "rpc", ui: { notify() {} } };
		for (const path of ["C:\\Users\\Ana Pérez\\.ssh\\id_rsa", "Mis cosas/.env", "/c/Users/Ana Pérez/tienda/.env"]) assert.equal((await llamar({ toolName: "read", input: { path } }, ctx))?.block, true, path);
		assert.equal((await llamar({ toolName: "bash", input: { command: 'cat "C:/Users/Ana Pérez/.ssh/id_rsa"' } }, ctx))?.block, true, "también desde la consola");
		assert.equal(await llamar({ toolName: "read", input: { path: "Mis cosas/notas.md" } }, ctx), undefined);
		assert.equal(await llamar({ toolName: "bash", input: { command: 'git commit -m "quita secrets/clave.pem"' } }, ctx), undefined, "un mensaje que nombra un archivo no es abrirlo");
	});
});

test("la extensión: en modo Plan no se prueba ni se registra una conexión; verlas, sí", { skip: !PI && "Pi no está instalado" }, async () => {
	const { ponerModo, modo } = await import("../lib/modo.ts");
	const antes = modo();
	try {
		ponerModo("plan", false);
		await conGuardia(async (llamar) => {
			const ctx = { cwd: tmpdir(), hasUI: false, mode: "rpc", ui: { notify() {} } };
			assert.equal((await llamar({ toolName: "conexiones", input: { accion: "probar", conexion: "x" } }, ctx))?.block, true);
			assert.equal((await llamar({ toolName: "conexiones", input: { accion: "crear" } }, ctx))?.block, true);
			assert.equal(await llamar({ toolName: "conexiones", input: { accion: "listar" } }, ctx), undefined);
		});
	} finally {
		ponerModo(antes, false);
	}
});

test("la extensión: la ruta que da la consola llega a write, edit y read como ruta de Windows", { skip: (!PI && "Pi no está instalado") || (process.platform !== "win32" && "solo en Windows") }, async () => {
	const carpeta = mkdtempSync(join(tmpdir(), "nzc-consola-"));
	try {
		await conGuardia(async (llamar) => {
			const sinPantalla = { cwd: carpeta, hasUI: false, mode: "rpc", ui: { notify() {} } };
			for (const toolName of ["write", "edit", "read"]) {
				const evento = { toolName, input: { path: "/tmp/borrador/SKILL.md" } };
				assert.equal(await llamar(evento, sinPantalla), undefined, `${toolName}: la temporal no es afuera`);
				assert.equal(evento.input.path, join(tmpdir(), "borrador", "SKILL.md"), `${toolName}: la misma carpeta que ve la consola`);
			}
			const afuera = { toolName: "write", input: { path: "/c/Otro/a.md" } };
			assert.equal((await llamar(afuera, sinPantalla))?.block, true, "fuera del proyecto sigue frenado");
			const adentro = { toolName: "write", input: { path: "notas/a.md" } };
			await llamar(adentro, sinPantalla);
			assert.equal(adentro.input.path, "notas/a.md", "una ruta normal no cambia");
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
