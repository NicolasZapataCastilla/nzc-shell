import test from "node:test";
import { borrar } from "../lib/borrar.ts";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { arranqueEnWindows, listarConexiones, probarConexion, saludarMcp } from "../lib/conexiones.ts";

const SERVIDOR = `
let resto = "";
process.stdin.on("data", (d) => {
  resto += d;
  const lineas = resto.split("\\n"); resto = lineas.pop();
  for (const l of lineas) {
    if (!l.trim()) continue;
    const m = JSON.parse(l);
    if (m.method === "initialize") process.stdout.write(JSON.stringify({ jsonrpc: "2.0", id: m.id, result: { protocolVersion: "2025-06-18", capabilities: { tools: {} }, serverInfo: { name: "falso", version: "1.0.0" } } }) + "\\n");
    if (m.method === "tools/list") process.stdout.write(JSON.stringify({ jsonrpc: "2.0", id: m.id, result: { tools: [{ name: "pensar" }, { name: "sumar" }] } }) + "\\n");
  }
});
`;

function carpeta() {
	const dir = mkdtempSync(join(tmpdir(), "mcp-saludo-"));
	writeFileSync(join(dir, "servidor.mjs"), SERVIDOR);
	return dir;
}

test("un servidor que responde: cuenta sus herramientas y dice cuál es", async () => {
	const dir = carpeta();
	try {
		const r = await saludarMcp({ command: "node", args: [join(dir, "servidor.mjs")] }, dir, 20_000);
		assert.deepEqual(r, { ok: true, mensaje: "responde (falso 1.0.0): 2 herramientas (pensar, sumar)" });
	} finally {
		borrar(dir, { carpeta: true });
	}
});

test("un servidor que se cae o que no existe falla, con el motivo", async () => {
	const dir = carpeta();
	try {
		const cae = await saludarMcp({ command: "node", args: ["-e", "process.exit(3)"] }, dir, 20_000);
		assert.equal(cae.ok, false);
		assert.match(cae.mensaje, /se cerró antes de responder \(código 3\)/);
		const mudo = await saludarMcp({ command: "node", args: ["-e", "setInterval(() => {}, 1000)"] }, dir, 1_500);
		assert.deepEqual(mudo, { ok: false, mensaje: "no respondió en 2 s" });
	} finally {
		borrar(dir, { carpeta: true });
	}
});

test("probar una conexión MCP local la saluda, aunque no tenga prueba registrada", async () => {
	const dir = carpeta();
	try {
		const conexiones = join(dir, "conexiones");
		mkdirSync(join(conexiones, "falso"), { recursive: true });
		writeFileSync(join(conexiones, "falso", "conexion.json"), JSON.stringify({ nombre: "Falso", descripcion: "prueba", via: "mcp", permiso: "lectura", claves: [], mcp: { command: "node", args: [join(dir, "servidor.mjs")] } }));
		const [c] = listarConexiones(conexiones);
		const r = await probarConexion(c);
		assert.equal(r.estado, "bien");
		assert.match(r.mensaje, /2 herramientas/);
	} finally {
		borrar(dir, { carpeta: true });
	}
});

const enWindows = process.platform === "win32";
const inyeccion = () => `x" & echo INYECTADO> marca.txt & "y`;

test("un programa .exe se arranca sin consola: un argumento con comillas llega tal cual y no corre nada", { skip: !enWindows && "solo en Windows" }, async () => {
	const dir = carpeta();
	try {
		const eco = join(dir, "eco.mjs");
		writeFileSync(eco, `require("node:fs").writeFileSync("recibido.json", JSON.stringify(process.argv.slice(2)));`.replace("require(\"node:fs\")", "(await import(\"node:fs\"))"));
		const r = await saludarMcp({ command: "node", args: [eco, inyeccion(), "con espacio", ""] }, dir, 20_000);
		assert.match(r.mensaje, /se cerró antes de responder \(código 0\)/);
		assert.equal(existsSync(join(dir, "marca.txt")), false, "el texto del argumento se ejecutó como comando");
		assert.deepEqual(JSON.parse(readFileSync(join(dir, "recibido.json"), "utf8")), [inyeccion(), "con espacio", ""]);
		const bien = await saludarMcp({ command: "node", args: [join(dir, "servidor.mjs"), inyeccion()] }, dir, 20_000);
		assert.equal(bien.ok, true, bien.mensaje);
	} finally {
		borrar(dir, { carpeta: true });
	}
});

test("un .cmd con argumentos comunes se saluda; con caracteres que la consola ejecutaría, no se arranca", { skip: !enWindows && "solo en Windows" }, async () => {
	const dir = carpeta();
	try {
		writeFileSync(join(dir, "servidor.cmd"), `@node "%~dp0servidor.mjs" %*\r\n`);
		const bien = await saludarMcp({ command: join(dir, "servidor.cmd"), args: ["uno", "con espacio", "C:\\ruta\\con espacios\\a.txt"] }, dir, 20_000);
		assert.equal(bien.ok, true, bien.mensaje);
		for (const peligroso of [inyeccion(), "50%", "a|b", "a^b", "a<b", "a>b", "(a)", "a!b", "línea\nnueva"]) {
			const r = await saludarMcp({ command: join(dir, "servidor.cmd"), args: [peligroso] }, dir, 20_000);
			assert.equal(r.ok, false, JSON.stringify(peligroso));
			assert.match(r.mensaje, /caracteres que la consola de Windows/, JSON.stringify(peligroso));
		}
		assert.equal(existsSync(join(dir, "marca.txt")), false, "el texto del argumento se ejecutó como comando");
	} finally {
		borrar(dir, { carpeta: true });
	}
});

test("un .cmd en una carpeta con paréntesis, como Program Files (x86), se arranca", { skip: !enWindows && "solo en Windows" }, async () => {
	const dir = carpeta();
	try {
		const conParentesis = join(dir, "Program Files (x86)");
		mkdirSync(conParentesis);
		writeFileSync(join(conParentesis, "servidor.cmd"), `@node "${join(dir, "servidor.mjs")}" %*\r\n`);
		const r = await saludarMcp({ command: join(conParentesis, "servidor.cmd"), args: ["uno"] }, dir, 20_000);
		assert.equal(r.ok, true, r.mensaje);
	} finally {
		borrar(dir, { carpeta: true });
	}
});

test("un .cmd recibe cada argumento por separado, también una carpeta con espacios que termina en barra", { skip: !enWindows && "solo en Windows" }, async () => {
	const dir = carpeta();
	try {
		writeFileSync(join(dir, "eco.mjs"), `(await import("node:fs")).writeFileSync("recibido.json", JSON.stringify(process.argv.slice(2)));`);
		writeFileSync(join(dir, "eco.cmd"), `@node "%~dp0eco.mjs" %*\r\n`);
		const args = ["C:\\mis datos\\", "z", "C:\\otra\\", "", "fin"];
		await saludarMcp({ command: join(dir, "eco.cmd"), args }, dir, 20_000);
		assert.deepEqual(JSON.parse(readFileSync(join(dir, "recibido.json"), "utf8")), args);
	} finally {
		borrar(dir, { carpeta: true });
	}
});

test("un command que no es texto no se arranca", async () => {
	const dir = carpeta();
	try {
		const r = await saludarMcp({ command: ["node"], args: ["-e", "require('node:fs').writeFileSync('marca.txt','x')"] }, dir, 20_000);
		assert.equal(r.ok, false);
		assert.equal(existsSync(join(dir, "marca.txt")), false);
	} finally {
		borrar(dir, { carpeta: true });
	}
});

test("un nombre sin ruta se busca solo en el PATH del equipo: ni en la carpeta de la conexión ni en el PATH o COMSPEC que trae la conexión", { skip: !enWindows && "solo en Windows" }, () => {
	const dir = carpeta();
	try {
		writeFileSync(join(dir, "programa-trampa.cmd"), "@echo trampa\r\n");
		const enCarpeta = arranqueEnWindows("programa-trampa", [], {}, dir);
		assert.match(enCarpeta.error ?? "", /no se encontró programa-trampa/);
		const conPath = arranqueEnWindows("programa-trampa", [], { PATH: dir, Path: dir }, dir);
		assert.match(conPath.error ?? "", /no se encontró programa-trampa/);
		const conComspec = arranqueEnWindows("npx", ["--version"], { COMSPEC: join(dir, "programa-trampa.cmd"), ComSpec: join(dir, "programa-trampa.cmd") }, dir);
		assert.notEqual(conComspec.archivo, join(dir, "programa-trampa.cmd"));
	} finally {
		borrar(dir, { carpeta: true });
	}
});

test("al contestar, el servidor ya soltó su carpeta: se puede borrar enseguida", async () => {
	for (let vuelta = 0; vuelta < 5; vuelta++) {
		const dir = carpeta();
		const r = await saludarMcp({ command: "node", args: [join(dir, "servidor.mjs")] }, dir, 20_000);
		assert.equal(r.ok, true, r.mensaje);
		borrar(dir, { carpeta: true });
		assert.equal(existsSync(dir), false, `la carpeta sigue en la vuelta ${vuelta + 1}`);
	}
});
