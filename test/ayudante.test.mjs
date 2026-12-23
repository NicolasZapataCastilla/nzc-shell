import "./sin-instalacion-aislada.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { lugaresDe } from "../config/lanzador/aislado.mjs";
import { argumentosLivianos, extensionesDePaquete, extensionesDelAyudante } from "../lib/ayudante.ts";
import { borrar } from "../lib/borrar.ts";
import { abrirTuberiaFalsa } from "./tuberia-falsa/servidor.mjs";
import { conversarConPi, rutaDePi } from "./tuberia-falsa/pi-temporal.mjs";

const paquetes = (n) => [`/npm/${n}/index.ts`];
const nombres = (lista) => lista.map((e) => e.replace(/\\/g, "/").split("/").slice(-2).join("/"));

test("el explorador con búsqueda web carga el puente, la web, la guardia y el ocultador", () => {
	const ext = nombres(extensionesDelAyudante({ herramientas: ["read", "grep", "bash", "web_search"] }, "claude-bridge/claude-haiku-5-5", paquetes));
	assert.deepEqual(ext, ["extensions/ocultar-claves.ts", "pi-claude-bridge/index.ts", "extensions/modelos-adelantados.ts", "pi-web-access/index.ts", "extensions/guardia.ts"]);
});

test("un puesto solo de lectura, sin comandos ni web, no carga la guardia ni la web", () => {
	const ext = nombres(extensionesDelAyudante({ herramientas: ["read", "grep", "find", "ls"] }, "claude-bridge/claude-sonnet-5-5", paquetes));
	assert.deepEqual(ext, ["extensions/ocultar-claves.ts", "pi-claude-bridge/index.ts", "extensions/modelos-adelantados.ts"]);
});

test("un proveedor propio de Pi (DeepSeek) no necesita puente; un escritor siempre lleva la guardia", () => {
	const ext = nombres(extensionesDelAyudante({ herramientas: ["read", "edit", "write"] }, "deepseek/deepseek-chat", paquetes));
	assert.deepEqual(ext, ["extensions/ocultar-claves.ts", "extensions/guardia.ts"]);
});

test("sin lista de herramientas (todas) carga web y guardia; sin herramientas, solo el puente", () => {
	assert.equal(extensionesDelAyudante({}, "claude-bridge/x", paquetes).length, 5);
	assert.deepEqual(nombres(extensionesDelAyudante({ sinHerramientas: true }, "claude-bridge/x", paquetes)), ["extensions/ocultar-claves.ts", "pi-claude-bridge/index.ts", "extensions/modelos-adelantados.ts"]);
});

test("con la instalación aislada, las extensiones de un paquete salen de la carpeta de la versión", (t) => {
	const c = mkdtempSync(join(tmpdir(), "nzc-ayudante-"));
	t.after(() => borrar(c, { carpeta: true }));
	const lugares = lugaresDe(join(c, "nzc"), "9.9.9");
	const puente = join(lugares.claude, "pi-claude-bridge");
	mkdirSync(puente, { recursive: true });
	writeFileSync(join(puente, "package.json"), JSON.stringify({ pi: { extensions: ["./index.ts"] } }));
	assert.deepEqual(extensionesDePaquete("pi-claude-bridge", join(c, "pi"), lugares), [join(puente, "index.ts")]);
	assert.deepEqual(extensionesDePaquete("pi-web-access", join(c, "pi"), lugares), [], "sin la pieza, nada");
});

test("los argumentos apagan extensiones, skills y MCP, y suman solo las extensiones elegidas", () => {
	const args = argumentosLivianos({ herramientas: ["read"] }, "deepseek/x", "C:/no-existe");
	assert.deepEqual(args.slice(0, 2), ["--no-extensions", "--no-skills"]);
	assert.equal(args.filter((a) => a === "-e").length, 1);
	assert.equal(args.at(-1), "--no-mcp");
	assert.ok(!argumentosLivianos({ sinHerramientas: true }, "deepseek/x", "C:/no-existe").includes("--no-mcp"));
});

test("un ayudante con un modelo de otro proveedor (la tubería falsa) corre sin cargar ningún puente", { skip: !rutaDePi() && "Pi no está instalado" }, async () => {
	const args = argumentosLivianos({ herramientas: ["read", "grep"] }, "tuberia-falsa/falsa-beta", "C:/no-existe");
	assert.ok(!args.some((a) => /claude-bridge/.test(a)), "sin el puente de Claude");
	const t = await abrirTuberiaFalsa({ guion: [{ texto: "Resumen del ayudante." }] });
	try {
		const r = await conversarConPi({ base: t.base, modelo: "falsa-beta", mensaje: "resume", extra: args });
		assert.equal(r.codigo, 0, r.errores);
		assert.match(r.salida, /Resumen del ayudante\./);
		assert.deepEqual(t.pedidos.map((p) => p.modelo), ["falsa-beta"]);
	} finally { await t.cerrar(); }
});

test("el Trabajador con DeepSeek lleva la pieza de la temperatura; con otro modelo o puesto, no", () => {
	const paquetes = () => [];
	const nombres = (l) => l.map((x) => x.split(/[\\/]/).pop());
	assert.ok(nombres(extensionesDelAyudante({ nombre: "trabajador", herramientas: ["read", "write"] }, "deepseek/deepseek-flash", paquetes)).includes("temperatura.ts"));
	assert.ok(!nombres(extensionesDelAyudante({ nombre: "trabajador", herramientas: ["read", "write"] }, "claude-bridge/claude-sonnet-5-5", paquetes)).includes("temperatura.ts"));
	assert.ok(!nombres(extensionesDelAyudante({ nombre: "explorador", herramientas: ["read"] }, "deepseek/deepseek-flash", paquetes)).includes("temperatura.ts"));
});
