import "./sin-instalacion-aislada.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { copyFileSync, existsSync, linkSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { lugaresDe } from "../config/lanzador/aislado.mjs";
import { borrar } from "../lib/borrar.ts";
import { ambienteParaEntrar, enlaceDe, entrarEnClaude, estadoDeClaude, programaDeClaude, salirDeClaude, SIN_NAVEGADOR, ultimaLinea } from "../lib/cuentas/sesion-claude.ts";

const enWindows = process.platform === "win32";
const SIMULADO = "data:text/javascript," + encodeURIComponent("export const getSelectListTheme = () => ({}); export class SelectList {}; export const truncateToWidth = (s) => s; export const visibleWidth = (s) => s.length; export const wrapTextWithAnsi = (s) => [s]; export class Input {}; export const matchesKey = () => false; export const copyToClipboard = async () => {};");

function carpeta(t) {
	const c = mkdtempSync(join(tmpdir(), "nzc-claude-"));
	t.after(() => borrar(c, { carpeta: true }));
	return c;
}

function claudeFalso(c) {
	const lugares = lugaresDe(join(c, "nzc"), "9.9.9");
	const dir = join(lugares.claude, "@anthropic-ai", "claude-agent-sdk-win32-x64");
	mkdirSync(dir, { recursive: true });
	const programa = join(dir, "claude.exe");
	try {
		linkSync(process.execPath, programa);
	} catch {
		copyFileSync(process.execPath, programa);
	}
	const falso = join(c, "falso.cjs");
	writeFileSync(
		falso,
		`const fs = require("fs"), path = require("path");
const args = process.argv.slice(1).map((a) => path.basename(a));
const cuenta = path.join(process.env.CLAUDE_CONFIG_DIR, "cuenta.json");
if (args[0] === "auth" && args[1] === "status") {
	const dentro = fs.existsSync(cuenta);
	process.stdout.write(JSON.stringify({ loggedIn: dentro, ...(dentro ? JSON.parse(fs.readFileSync(cuenta, "utf8")) : {}) }));
	process.exit(dentro ? 0 : 1);
}
if (args[0] === "auth" && args[1] === "logout") { fs.rmSync(cuenta, { force: true }); process.exit(0); }
if (args[0] === "auth" && args[1] === "login") {
	fs.writeFileSync(path.join(process.env.CLAUDE_CONFIG_DIR, "navegador.txt"), process.env.BROWSER ?? "");
	process.stdout.write("Opening browser to sign in…\\nIf the browser didn't open, visit: https://claude.com/cai/oauth/authorize?code=true&state=abc\\nPaste code here if prompted > ");
	let linea = "";
	const trozo = Buffer.alloc(256);
	while (!linea.includes("\\n")) {
		let n = 0;
		try { n = fs.readSync(0, trozo, 0, trozo.length, null); } catch (e) { if (e.code === "EAGAIN") continue; process.exit(2); }
		if (!n) process.exit(3);
		linea += trozo.subarray(0, n).toString();
	}
	if (linea.trim() === "bueno") { fs.writeFileSync(cuenta, JSON.stringify({ subscriptionType: "pro", email: "ana@ejemplo.pe" })); process.exit(0); }
	process.stdout.write("\\nInvalid code\\n"); process.exit(1);
}
process.exit(9);
`,
	);
	const conf = join(c, "claude");
	mkdirSync(conf);
	const env = { ...process.env, CLAUDE_CONFIG_DIR: conf, NODE_OPTIONS: `--require "${falso.replaceAll("\\", "/")}"` };
	return { lugares, programa, env, conf };
}

test("el Claude Code es el que trae el puente en la versión; sin el extra o sin la instalación aislada, no hay", { skip: !enWindows }, (t) => {
	const c = carpeta(t);
	const lugares = lugaresDe(join(c, "nzc"), "9.9.9");
	assert.equal(programaDeClaude(lugares), undefined, "sin el extra de Claude");
	assert.equal(programaDeClaude(undefined), undefined, "sin la instalación aislada");
	const { programa } = claudeFalso(c);
	assert.equal(programaDeClaude(lugares), programa);
});

test("Claude Code no abre ningún navegador: se reemplaza el BROWSER heredado y el enlace se toma entero de su salida", () => {
	const base = { CLAUDE_CONFIG_DIR: "C:/propia", BROWSER: "otro" };
	assert.deepEqual(ambienteParaEntrar(base), { CLAUDE_CONFIG_DIR: "C:/propia", BROWSER: SIN_NAVEGADOR });
	assert.equal(base.BROWSER, "otro", "no cambia el ambiente recibido");
	assert.equal(enlaceDe("Opening browser to sign in…\n"), undefined);
	assert.equal(enlaceDe("visit: https://claude.com/cai/oauth/auth"), undefined, "a medio llegar, todavía no");
	assert.equal(enlaceDe("visit: https://claude.com/cai/oauth/authorize?code=true&state=abc\nPaste"), "https://claude.com/cai/oauth/authorize?code=true&state=abc");
	assert.equal(ultimaLinea("visit: https://x\r\nPaste code here if prompted > Login failed: Request failed with status code 400\r\n"), "Login failed: Request failed with status code 400");
});

test("conectar: el código pegado se le pasa a Claude Code y la cuenta queda en la carpeta propia; desconectar la borra", { skip: !enWindows }, async (t) => {
	const c = carpeta(t);
	const { programa, env, conf } = claudeFalso(c);
	assert.deepEqual(estadoDeClaude(programa, env), { conectada: false, suscripcion: undefined, correo: undefined });
	const entrada = entrarEnClaude(programa, ambienteParaEntrar(env));
	assert.equal(await entrada.enlace, "https://claude.com/cai/oauth/authorize?code=true&state=abc", "el enlace llega para copiarlo");
	entrada.pegarCodigo("  bueno  ");
	const fin = await entrada.terminado;
	assert.equal(fin.codigo, 0, fin.salida);
	assert.equal(readFileSync(join(conf, "navegador.txt"), "utf8"), SIN_NAVEGADOR, "Claude Code no recibe ningún navegador");
	assert.deepEqual(estadoDeClaude(programa, env), { conectada: true, suscripcion: "pro", correo: "ana@ejemplo.pe" });
	assert.equal(salirDeClaude(programa, env), true);
	assert.equal(estadoDeClaude(programa, env).conectada, false);
});

test("conectar: un código que no sirve deja la cuenta sin conectar y dice por qué; detener corta la espera", { skip: !enWindows }, async (t) => {
	const c = carpeta(t);
	const { programa, env, conf } = claudeFalso(c);
	const mala = entrarEnClaude(programa, ambienteParaEntrar(env));
	await new Promise((r) => setTimeout(r, 1500));
	mala.pegarCodigo("malo");
	const fin = await mala.terminado;
	assert.equal(fin.codigo, 1);
	assert.equal(ultimaLinea(fin.salida), "Invalid code");
	const cortada = entrarEnClaude(programa, env);
	await new Promise((r) => setTimeout(r, 1500));
	cortada.detener();
	assert.notEqual((await cortada.terminado).codigo, 0);
	assert.equal(existsSync(join(conf, "cuenta.json")), false);
});

test("conectar Claude deja el enlace en el chat y pide el código en su ventana", { skip: !enWindows }, async (t) => {
	(await import("node:module")).registerHooks({ resolve: (e, c, sig) => (e.startsWith("@earendil-works/") ? { url: SIMULADO, shortCircuit: true } : sig(e, c)) });
	const { conectarClaude } = await import("../lib/cuentas/conectar-claude.ts");
	const c = carpeta(t);
	const { env } = claudeFalso(c);
	const puestas = { CLAUDE_CONFIG_DIR: env.CLAUDE_CONFIG_DIR, NODE_OPTIONS: env.NODE_OPTIONS, NZC_SHELL_CARPETA: join(c, "nzc"), NZC_SHELL_VERSION: "9.9.9", OA_USO_SIMULADO: "1,1" };
	const antes = Object.fromEntries(Object.keys(puestas).map((k) => [k, process.env[k]]));
	Object.assign(process.env, puestas);
	t.after(() => { for (const [k, v] of Object.entries(antes)) if (v === undefined) delete process.env[k]; else process.env[k] = v; });
	const avisos = [];
	let titulo = "";
	let llego = () => {};
	const enlaceVisto = new Promise((r) => { llego = r; });
	const ui = {
		notify: (texto) => { avisos.push(texto); if (texto.includes("https://")) llego(); },
		input: async (x) => { titulo = x; await enlaceVisto; return "bueno"; },
	};
	assert.equal(await conectarClaude({ ui }), true, avisos.join("\n"));
	assert.equal(avisos[0], "Para entrar en Claude, copia este enlace y ábrelo en tu navegador:\nhttps://claude.com/cai/oauth/authorize?code=true&state=abc");
	assert.match(titulo, /Copia el enlace, ábrelo en tu navegador/);
	assert.match(avisos.at(-1), /Claude conectado: ana@ejemplo\.pe/);
});

test("el instalador ya no toca la carpeta de Claude Code de la persona y dice dónde se conecta Claude", () => {
	const instalador = readFileSync(join(import.meta.dirname, "..", "instalar.ps1"), "utf8");
	assert.doesNotMatch(instalador, /activar-hook|\.claude\\settings/);
	assert.match(instalador, /Conectar una cuenta\$\(if \(\$conExtras -contains 'claude'\) \{ ' \(para Claude, elige Claude\)' \}\)/);
});
