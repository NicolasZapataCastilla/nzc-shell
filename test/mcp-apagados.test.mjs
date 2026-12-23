import "./sin-instalacion-aislada.mjs";
import "./sin-variables-de-subagente.mjs";
import test from "node:test";
import { borrar } from "../lib/borrar.ts";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { apagadoAlAbrir, registradosDe, servidoresMcp, serversBase } from "../lib/mcp.ts";
import { completarClaves } from "../config/pi/completar-claves.mjs";

delete process.env.OA_SUBAGENTE;
const RAIZ = fileURLToPath(new URL("..", import.meta.url));
const creadas = [];
const vacia = () => {
	const dir = mkdtempSync(join(tmpdir(), "mcp-apagados-"));
	creadas.push(dir);
	return dir;
};
test.after(() => {
	for (const dir of creadas) borrar(dir, { carpeta: true });
});

test("el navegador es un servidor de base y no viene en el mcp.json que copia el instalador", () => {
	const base = serversBase();
	assert.ok(base.navegador, "navegador en config/pi/mcp-base.json");
	assert.match(base.navegador.args.join(" "), /chrome-devtools-mcp@\d+\.\d+\.\d+/, "con versión fija");
	const copia = JSON.parse(readFileSync(join(RAIZ, "config", "pi", "mcp.json"), "utf8"));
	assert.deepEqual(copia, { mcpServers: {} });
});

test("Context7 es un servidor de base remoto, sin clave ni programa local, y no lo quita el instalador", () => {
	const { context7 } = serversBase();
	assert.ok(context7, "context7 en config/pi/mcp-base.json");
	assert.equal(context7.url, "https://mcp.context7.com/mcp", "el servidor remoto oficial");
	assert.equal(context7.command, undefined, "sin programa local");
	assert.equal(context7.headers, undefined, "sin clave");
	assert.equal(context7.exposure, "codemode");
	assert.ok(typeof context7.resumen === "string" && context7.resumen.length <= 40, "resumen corto para el aviso de apagados");
	assert.match(context7.description, /docs\/ de @earendil-works\/pi-coding-agent/, "la descripción manda a la documentación local de Pi");
	assert.match(context7.description, /sin claves, datos personales ni código/, "la descripción pide consultas sin datos sensibles");
	const pi = vacia();
	writeFileSync(join(pi, "mcp.json"), JSON.stringify({ mcpServers: { context7: { url: "https://mcp.context7.com/mcp", headers: { Authorization: "Bearer clave-de-prueba" } } } }));
	completarClaves(pi);
	assert.ok(JSON.parse(readFileSync(join(pi, "mcp.json"), "utf8")).mcpServers.context7);
});

test("todo servidor se registra apagado y conserva el resto de su configuración", () => {
	const config = { command: "npx", args: ["-y", "x@1.0.0"], exposure: "codemode", enabled: true };
	assert.deepEqual(apagadoAlAbrir(config), { ...config, enabled: false });
	assert.equal(config.enabled, true, "no cambia el original");
});

test("INTEGRACIONES: un servidor de nzc-shell sin herramientas está apagado; con herramientas, prendido", () => {
	const antes = process.env.PI_CODING_AGENT_DIR;
	process.env.PI_CODING_AGENT_DIR = vacia();
	try {
		const cwd = vacia();
		assert.deepEqual(servidoresMcp([], cwd, ["navegador"]), [{ nombre: "navegador", herramientas: 0, apagado: true, delEntorno: true }]);
		const prendido = servidoresMcp([{ name: "mcp__navegador__new_page" }, { name: "mcp__navegador__take_screenshot" }], cwd, ["navegador"]);
		assert.deepEqual(prendido, [{ nombre: "navegador", herramientas: 2, apagado: false, delEntorno: true }]);
		assert.deepEqual(servidoresMcp([{ name: "mcp__navegador__new_page", exposure: "hidden" }], cwd, ["navegador"]), [{ nombre: "navegador", herramientas: 0, apagado: true, delEntorno: true }]);
		assert.deepEqual(servidoresMcp([{ name: "mcp__otro__a" }], cwd), [{ nombre: "otro", herramientas: 1, apagado: false }]);
	} finally {
		if (antes === undefined) delete process.env.PI_CODING_AGENT_DIR;
		else process.env.PI_CODING_AGENT_DIR = antes;
	}
});

test("registradosDe lee pi.getMcpServers y nunca falla", () => {
	assert.deepEqual(registradosDe({ getMcpServers: () => [{ name: "navegador" }, { name: "conexion-github" }] }), ["navegador", "conexion-github"]);
	assert.deepEqual(registradosDe(undefined), []);
	assert.deepEqual(registradosDe({ getMcpServers: () => { throw new Error("x"); } }), []);
});

test("al abrir, la extensión registra el navegador apagado", async () => {
	const { default: conexiones } = await import("../extensions/conexiones.ts");
	const registrados = new Map();
	const manejadores = new Map();
	conexiones({
		on: (nombre, fn) => manejadores.set(nombre, fn),
		registerTool: () => {},
		registerMcpServer: (nombre, config) => registrados.set(nombre, config),
		unregisterMcpServer: (nombre) => registrados.delete(nombre),
	});
	assert.equal(registrados.get("navegador")?.enabled, false);
	assert.equal(registrados.get("context7")?.enabled, false);
	assert.equal(registrados.get("context7")?.resumen, undefined, "el resumen es de nzc-shell: no va a Pi");
	manejadores.get("session_start")?.({}, { cwd: vacia() });
	assert.equal(registrados.get("navegador")?.enabled, false, "sigue apagado al abrir otra sesión");
	for (const [nombre, config] of registrados) assert.equal(config.enabled, false, `${nombre} apagado`);
});

test("/mcps prende y apaga para esta sesión volviendo a registrar con otro enabled; los de mcp.json no", async () => {
	const { estadoDe, registrarApagado, prender, prendidoPorLaPersona } = await import("../lib/mcp.ts");
	const registros = [];
	const pi = { registerMcpServer: (n, c) => registros.push([n, c.enabled]) };
	registrarApagado(pi, "prueba", { command: "npx", args: ["x@1.0.0"] });
	assert.deepEqual(registros, [["prueba", false]]);
	assert.equal(prender("prueba", true), true);
	assert.equal(prendidoPorLaPersona("prueba"), true);
	assert.deepEqual(registros.at(-1), ["prueba", true]);
	assert.equal(prender("prueba", false), true);
	assert.equal(prendidoPorLaPersona("prueba"), false);
	assert.equal(prender("de-mcp-json", true), false, "uno que no registró nzc-shell no se toca");
	prender("prueba", true);
	const cwd = vacia();
	const antes = process.env.PI_CODING_AGENT_DIR;
	process.env.PI_CODING_AGENT_DIR = vacia();
	try {
		const [s] = servidoresMcp([], cwd, ["prueba"]);
		assert.equal(s.apagado, false);
		assert.equal(estadoDe(s), "prendido · conectando o sin conexión");
	} finally {
		if (antes === undefined) delete process.env.PI_CODING_AGENT_DIR;
		else process.env.PI_CODING_AGENT_DIR = antes;
	}
	assert.equal(estadoDe({ nombre: "n", herramientas: 0, apagado: true, delEntorno: true }), "apagado · clic para prender");
	assert.equal(estadoDe({ nombre: "n", herramientas: 33, apagado: false, delEntorno: true }), "prendido · 33 herramientas");
	assert.match(estadoDe({ nombre: "n", herramientas: 3, apagado: false }), /agregado a mano/);
	registrarApagado(pi, "prueba", { command: "npx", args: ["x@1.0.0"] });
	assert.equal(prendidoPorLaPersona("prueba"), false);
});

test("al sumar o quitar una conexión, lo que la persona prendió en esta sesión sigue prendido", async () => {
	const { registrarApagado, prender, prendidoPorLaPersona } = await import("../lib/mcp.ts");
	const registros = [];
	const pi = { registerMcpServer: (n, c) => registros.push([n, c.enabled]) };
	const config = { command: "npx", args: ["x@1.0.0"] };
	registrarApagado(pi, "sigue", config);
	prender("sigue", true);
	registrarApagado(pi, "sigue", { ...config }, true);
	assert.equal(prendidoPorLaPersona("sigue"), true);
	assert.deepEqual(registros, [["sigue", false], ["sigue", true]], "no se reinicia");
	registrarApagado(pi, "sigue", { command: "npx", args: ["x@2.0.0"] }, true);
	assert.equal(prendidoPorLaPersona("sigue"), false, "con otra configuración vuelve a empezar apagado");
	prender("sigue", true);
	registrarApagado(pi, "sigue", config);
	assert.equal(prendidoPorLaPersona("sigue"), false, "al abrir, apagado");
});

test("al modelo se le dicen en una línea los MCP apagados y para qué sirven; sin apagados, nada", async () => {
	const { bloqueApagados, registrarApagado } = await import("../lib/mcp.ts");
	const aPi = [];
	registrarApagado({ registerMcpServer: (_n, c) => aPi.push(c) }, "navegador", { command: "npx", resumen: "Chrome para ver y probar páginas", description: "Navegador Chrome propio de nzc-shell: abrir páginas." });
	assert.equal(aPi[0].resumen, undefined, "el resumen es de nzc-shell: no se le pasa a Pi");
	registrarApagado({ registerMcpServer: () => {} }, "conexion-github", { command: "npx", description: "Repositorios y pedidos de cambio de GitHub, solo lectura." });
	const b = bloqueApagados([
		{ nombre: "navegador", herramientas: 0, apagado: true, delEntorno: true },
		{ nombre: "conexion-github", herramientas: 0, apagado: true, delEntorno: true },
		{ nombre: "otro", herramientas: 4, apagado: false, delEntorno: true },
		{ nombre: "a-mano", herramientas: 0, apagado: true },
	]);
	assert.equal(b, "<mcp-apagados>MCP servers that are off (turn one on with the prender_mcp tool, via tool_search): navegador (Chrome para ver y probar páginas), conexion-github (Repositorios y pedidos de cambio)</mcp-apagados>");
	assert.ok(b.length < 260, `una línea corta: ${b.length} caracteres`);
	assert.equal(bloqueApagados([{ nombre: "navegador", herramientas: 33, apagado: false, delEntorno: true }]), undefined);
});

test("＋ Agregar una herramienta le encarga a la IA buscar primero un MCP existente, con la skill", async () => {
	const { pedidoDeConexion } = await import("../lib/mcp.ts");
	const p = pedidoDeConexion("  GitHub ");
	assert.match(p, /^Conecta GitHub a este lugar con la skill conectar-herramienta/);
	assert.match(p, /primero busca si ya existe un servidor MCP/);
	const skill = readFileSync(join(RAIZ, "skills", "conectar-herramienta", "SKILL.md"), "utf8");
	assert.match(skill, /registry\.modelcontextprotocol\.io\/v0\.1\/servers\?search=/, "la skill busca en el registro oficial");
	assert.match(skill, /Review before adopting/);
	assert.match(skill, /pin the exact version/);
});

test("el instalador saca de mcp.json el navegador de nzc-shell, deja los de la persona y no repite", () => {
	const dir = vacia();
	try {
		const nuestro = { command: "npx", args: ["-y", "chrome-devtools-mcp@1.12.0", "--viewport", "800x600"], exposure: "codemode" };
		const propio = { command: "node", args: ["mi-servidor.js"] };
		const otroNavegador = { command: "uvx", args: ["chrome-devtools-mcp"] };
		writeFileSync(join(dir, "mcp.json"), JSON.stringify({ mcpServers: { navegador: nuestro, propio } }));
		assert.deepEqual(completarClaves(dir), ["mcp.json: navegador pasa a nzc-shell, apagado al abrir"]);
		assert.deepEqual(JSON.parse(readFileSync(join(dir, "mcp.json"), "utf8")), { mcpServers: { propio } });
		assert.deepEqual(completarClaves(dir), []);
		writeFileSync(join(dir, "mcp.json"), JSON.stringify({ mcpServers: { navegador: otroNavegador } }));
		assert.deepEqual(completarClaves(dir), [], "un navegador propio con otro programa no se toca");
	} finally {
		borrar(dir, { carpeta: true });
	}
});

test("una búsqueda sin resultados recuerda qué MCP están apagados y cómo pedir que se prendan", async () => {
	const { pistaDeApagados } = await import("../lib/mcp.ts");
	const pista = pistaDeApagados([
		{ nombre: "navegador", herramientas: 33, apagado: false, delEntorno: true },
		{ nombre: "conexion-pensar", herramientas: 0, apagado: true, delEntorno: true },
	]);
	assert.match(pista, /These are off: conexion-pensar\./);
	assert.match(pista, /load prender_mcp/);
	assert.equal(pistaDeApagados([{ nombre: "navegador", herramientas: 33, apagado: false, delEntorno: true }]), undefined);
});
