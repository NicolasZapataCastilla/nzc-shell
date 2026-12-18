import "./sin-instalacion-aislada.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { copyFileSync, existsSync, linkSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { lugaresDe } from "../config/lanzador/aislado.mjs";
import { borrar } from "../lib/borrar.ts";
import { ambienteParaEntrar, chromeParaEntrar, entrarEnClaude, estadoDeClaude, programaDeClaude, salirDeClaude, ultimaLinea } from "../lib/cuentas/sesion-claude.ts";

const enWindows = process.platform === "win32";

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

test("se entra con el Chrome del equipo o, si no hay, con el Chrome for Testing de nzc-shell; sin ninguno, sin BROWSER", () => {
	assert.equal(chromeParaEntrar({ NZC_CHROME: "C:/nzc/chrome.exe" }, "C:/Chrome/chrome.exe"), "C:/Chrome/chrome.exe");
	assert.equal(chromeParaEntrar({ NZC_CHROME: "C:/nzc/chrome.exe" }, ""), "C:/nzc/chrome.exe");
	assert.equal(chromeParaEntrar({}, ""), undefined);
	const base = { CLAUDE_CONFIG_DIR: "C:/propia", BROWSER: "otro" };
	assert.deepEqual(ambienteParaEntrar(base, "C:/Chrome/chrome.exe"), { CLAUDE_CONFIG_DIR: "C:/propia", BROWSER: "C:/Chrome/chrome.exe" });
	assert.deepEqual(ambienteParaEntrar(base, undefined), { CLAUDE_CONFIG_DIR: "C:/propia" }, "un BROWSER heredado se quita");
	assert.equal(base.BROWSER, "otro", "no cambia el ambiente recibido");
	assert.equal(ultimaLinea("visit: https://x\r\nPaste code here if prompted > Login failed: Request failed with status code 400\r\n"), "Login failed: Request failed with status code 400");
});

test("conectar: el código pegado se le pasa a Claude Code y la cuenta queda en la carpeta propia; desconectar la borra", { skip: !enWindows }, async (t) => {
	const c = carpeta(t);
	const { programa, env, conf } = claudeFalso(c);
	assert.deepEqual(estadoDeClaude(programa, env), { conectada: false, suscripcion: undefined, correo: undefined });
	const entrada = entrarEnClaude(programa, ambienteParaEntrar(env, "C:/Chrome/chrome.exe"));
	await new Promise((r) => setTimeout(r, 1500));
	entrada.pegarCodigo("  bueno  ");
	const fin = await entrada.terminado;
	assert.equal(fin.codigo, 0, fin.salida);
	assert.equal(readFileSync(join(conf, "navegador.txt"), "utf8"), "C:/Chrome/chrome.exe", "Claude Code recibió el Chrome en BROWSER");
	assert.deepEqual(estadoDeClaude(programa, env), { conectada: true, suscripcion: "pro", correo: "ana@ejemplo.pe" });
	assert.equal(salirDeClaude(programa, env), true);
	assert.equal(estadoDeClaude(programa, env).conectada, false);
});

test("conectar: un código que no sirve deja la cuenta sin conectar y dice por qué; detener corta la espera", { skip: !enWindows }, async (t) => {
	const c = carpeta(t);
	const { programa, env, conf } = claudeFalso(c);
	const mala = entrarEnClaude(programa, ambienteParaEntrar(env, undefined));
	await new Promise((r) => setTimeout(r, 1500));
	mala.pegarCodigo("malo");
	const fin = await mala.terminado;
	assert.equal(fin.codigo, 1);
	assert.equal(ultimaLinea(fin.salida), "Invalid code");
	assert.equal(readFileSync(join(conf, "navegador.txt"), "utf8"), "", "sin Chrome, sin BROWSER");
	const cortada = entrarEnClaude(programa, env);
	await new Promise((r) => setTimeout(r, 1500));
	cortada.detener();
	assert.notEqual((await cortada.terminado).codigo, 0);
	assert.equal(existsSync(join(conf, "cuenta.json")), false);
});

test("el instalador ya no toca la carpeta de Claude Code de la persona y dice dónde se conecta Claude", () => {
	const instalador = readFileSync(join(import.meta.dirname, "..", "instalar.ps1"), "utf8");
	assert.doesNotMatch(instalador, /activar-hook|\.claude\\settings/);
	assert.match(instalador, /Conectar una cuenta\$\(if \(\$conExtras -contains 'claude'\) \{ ' \(para Claude, elige Claude\)' \}\)/);
});
