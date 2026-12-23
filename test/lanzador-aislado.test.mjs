import "./sin-instalacion-aislada.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync, execFileSync } from "node:child_process";
import { copyFileSync, existsSync, linkSync, mkdirSync, mkdtempSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, dirname, join } from "node:path";
import { borrar } from "../lib/borrar.ts";
import { ajustarAjustes, ambienteAislado, lugaresDe, lugaresDeLaSesion, paqueteEnLaVersion, piFijo, versionDelRepo } from "../config/lanzador/aislado.mjs";
import { fileURLToPath } from "node:url";
import { conProgramasPropios } from "../lib/mcp.ts";

const LANZADOR = fileURLToPath(new URL("../config/lanzador/nzc.mjs", import.meta.url));

const creadas = [];
const temporal = () => {
	const c = mkdtempSync(join(tmpdir(), "nzc-aislado-"));
	creadas.push(c);
	return c;
};
test.after(() => {
	for (const c of creadas) borrar(c, { carpeta: true });
});

function instalacionFalsa(c, { version = piFijo(), conPi = true, conChrome = false, paquetes = ["pi-claude-bridge", "pi-web-access"] } = {}) {
	const lugares = lugaresDe(join(c, "nzc shell José"), versionDelRepo());
	for (const nombre of paquetes) sumarPaquete(lugares, nombre);
	mkdirSync(dirname(lugares.node), { recursive: true });
	try {
		linkSync(process.execPath, lugares.node);
	} catch {
		copyFileSync(process.execPath, lugares.node);
	}
	if (conPi) {
		mkdirSync(join(lugares.pi, "dist"), { recursive: true });
		writeFileSync(join(lugares.pi, "package.json"), JSON.stringify({ name: "@earendil-works/pi-coding-agent", version, bin: { pi: "dist/cli.js" } }));
		writeFileSync(
			join(lugares.pi, "dist", "cli.js"),
			`import { writeFileSync } from "node:fs";
const e = process.env;
const clave = Object.keys(e).find((k) => k.toLowerCase() === "path");
writeFileSync(e.NZC_PRUEBA_SALIDA, JSON.stringify({ node: process.execPath, args: process.argv.slice(2), dir: e.PI_CODING_AGENT_DIR, skip: e.PI_SKIP_VERSION_CHECK, telemetria: e.PI_TELEMETRY, memoriam: e.MEMORIAM_BIN, claude: e.CLAUDE_CONFIG_DIR, sinTelemetriaClaude: e.DISABLE_TELEMETRY, sinActualizarClaude: [e.DISABLE_UPDATES, e.DISABLE_AUTOUPDATER], carpeta: e.NZC_SHELL_CARPETA, version: e.NZC_SHELL_VERSION, chrome: e.NZC_CHROME, nodeOptions: e.NODE_OPTIONS, npmConfig: e.npm_config_registry, path: e[clave] }));
process.exit(7);\n`,
		);
	}
	if (conChrome) {
		mkdirSync(dirname(lugares.chrome), { recursive: true });
		writeFileSync(lugares.chrome, "");
	}
	return lugares;
}

function sumarPaquete(lugares, nombre) {
	const carpeta = paqueteEnLaVersion(lugares, nombre);
	mkdirSync(carpeta, { recursive: true });
	writeFileSync(join(carpeta, "package.json"), JSON.stringify({ name: nombre }));
}

function ambienteDePrueba(c, lugares, extra = {}) {
	const casa = join(c, "casa");
	mkdirSync(casa, { recursive: true });
	const env = { ...process.env, USERPROFILE: casa, HOME: casa, NZC_SHELL_CARPETA: lugares.carpeta, NZC_PRUEBA_SALIDA: join(c, "salida.json"), ...extra };
	for (const v of ["WT_SESSION", "WT_PROFILE_ID"]) delete env[v];
	return { env, casa };
}

const igualRuta = (a, b) => assert.equal(a?.toLowerCase(), b?.toLowerCase());

test("con la versión instalada abre su Pi fijo con el Node propio, el ambiente de la persona y las variables propias", () => {
	const c = temporal();
	const lugares = instalacionFalsa(c);
	const otroPi = join(c, "otro-pi.mjs");
	writeFileSync(otroPi, "process.exit(3);\n");
	const { env, casa } = ambienteDePrueba(c, lugares, { NODE_OPTIONS: "--max-old-space-size=300", npm_config_registry: "https://registro.de.la.persona/", NZC_PI_CLI: otroPi });
	const r = spawnSync(process.execPath, [LANZADOR, "--version"], { env, cwd: c, encoding: "utf8" });
	assert.equal(r.status, 7, `abre el Pi de la versión, no NZC_PI_CLI ni uno del PATH (${r.stderr})`);
	const visto = JSON.parse(readFileSync(join(c, "salida.json"), "utf8"));
	igualRuta(visto.node, lugares.node);
	assert.deepEqual(visto.args, ["--version"]);
	igualRuta(visto.dir, join(casa, ".organizacion-agentica", "agent"));
	assert.equal(visto.skip, "1");
	assert.equal(visto.telemetria, "0", "sin telemetría de Pi");
	igualRuta(visto.memoriam, lugares.memoriam);
	igualRuta(visto.claude, join(casa, ".organizacion-agentica", "claude"));
	assert.equal(visto.sinTelemetriaClaude, "1");
	assert.deepEqual(visto.sinActualizarClaude, ["1", "1"], "el Claude Code del puente no se actualiza solo");
	igualRuta(visto.carpeta, lugares.carpeta);
	assert.equal(visto.version, versionDelRepo());
	assert.equal(visto.chrome, undefined, "sin Chrome for Testing no hay NZC_CHROME");
	assert.equal(visto.nodeOptions, "--max-old-space-size=300", "el NODE_OPTIONS de la persona llega igual");
	assert.equal(visto.npmConfig, "https://registro.de.la.persona/", "su configuración de npm también");
	const pathDeLaPersona = env[Object.keys(env).find((k) => k.toLowerCase() === "path")];
	assert.ok(visto.path.startsWith(pathDeLaPersona), "su PATH va primero y sin cambios");
	igualRuta(visto.path.split(delimiter).at(-1), lugares.bin);
});

test("si el Pi de la versión falta o es otro, lo dice, no abre ninguno y sale con 1", () => {
	const c = temporal();
	const lugares = instalacionFalsa(c, { version: "1.4.0" });
	const { env } = ambienteDePrueba(c, lugares);
	let r = spawnSync(process.execPath, [LANZADOR, "--version"], { env, encoding: "utf8" });
	assert.equal(r.status, 1);
	assert.match(r.stderr, new RegExp(`hay Pi 1\\.4\\.0.+usa Pi ${piFijo().replace(/\./g, "\\.")}`));
	assert.match(r.stderr, /instalar\.ps1/);
	assert.equal(existsSync(join(c, "salida.json")), false);
	borrar(lugares.pi, { carpeta: true });
	r = spawnSync(process.execPath, [LANZADOR, "--version"], { env, encoding: "utf8" });
	assert.equal(r.status, 1);
	assert.match(r.stderr, /falta Pi/);
});

test("pone al día settings.json de la carpeta de Pi de nzc-shell solo si cambia, y respeta lo demás", () => {
	const c = temporal();
	const lugares = instalacionFalsa(c);
	const { env, casa } = ambienteDePrueba(c, lugares);
	const carpetaPi = join(casa, ".organizacion-agentica", "agent");
	mkdirSync(carpetaPi, { recursive: true });
	const ajustes = join(carpetaPi, "settings.json");
	writeFileSync(ajustes, JSON.stringify({ theme: "tokyonight", packages: ["npm:pi-claude-bridge@0.10.0", "C:/nzc/versiones/0.9.0/nzc-shell/memoriam/pi", "C:/nzc/versiones/0.9.0/nzc-shell", "npm:pi-web-access@0.47.0", "npm:otro-paquete@1.0.0"] }, null, 2));
	assert.equal(spawnSync(process.execPath, [LANZADOR, "--version"], { env }).status, 7);
	const codigo = join(dirname(LANZADOR), "..", "..").replace(/\\/g, "/");
	const s = JSON.parse(readFileSync(ajustes, "utf8"));
	assert.equal(s.theme, "tokyonight");
	const enLaVersion = (nombre) => paqueteEnLaVersion(lugares, nombre).replace(/\\/g, "/");
	assert.deepEqual(s.packages, [enLaVersion("pi-claude-bridge"), `${codigo}/memoriam/pi`, codigo, enLaVersion("pi-web-access"), "npm:otro-paquete@1.0.0"], "nzc-shell y Memoriam, por la ruta del código que corre");
	igualRuta(s.npmCommand[0], lugares.node);
	assert.equal(s.npmCommand[1].split(/[\\/]/).at(-1), "npm", "Pi reconoce el gestor por el nombre del archivo");
	assert.ok(s.npmCommand.includes("--update-notifier=false"));
	assert.ok(existsSync(s.npmCommand[1]), "el archivo de npm propio existe");
	let bash;
	try {
		bash = join(execFileSync("git", ["--exec-path"], { encoding: "utf8" }).trim(), "..", "..", "..", "bin", "bash.exe");
	} catch {}
	if (bash && existsSync(bash)) assert.ok(existsSync(s.shellPath), "el bash de Git");
	const antes = statSync(ajustes).mtimeMs;
	const texto = readFileSync(ajustes, "utf8");
	assert.equal(spawnSync(process.execPath, [LANZADOR, "--version"], { env }).status, 7);
	assert.equal(readFileSync(ajustes, "utf8"), texto, "la segunda vez no cambia nada");
	assert.equal(statSync(ajustes).mtimeMs, antes, "ni lo vuelve a escribir");
});

test("ajustes: sin el extra de Claude, el puente se saca (Pi no lo baja por su cuenta); al sumarlo, vuelve primero", () => {
	const c = temporal();
	const lugares = lugaresDe(join(c, "nzc"), "0.0.0");
	const ajustes = join(c, "settings.json");
	const enLaVersion = (nombre) => paqueteEnLaVersion(lugares, nombre).replace(/\\/g, "/");
	sumarPaquete(lugares, "pi-web-access");
	writeFileSync(ajustes, JSON.stringify({ packages: ["npm:pi-claude-bridge@0.10.0", "E:/repo/memoriam/pi", "E:/repo", "npm:pi-web-access@0.47.0"] }));
	assert.deepEqual(ajustarAjustes(c, lugares, {}), ["packages"]);
	assert.deepEqual(JSON.parse(readFileSync(ajustes, "utf8")).packages, ["E:/repo/memoriam/pi", "E:/repo", enLaVersion("pi-web-access")]);
	assert.deepEqual(ajustarAjustes(c, lugares, {}), [], "la segunda vez no cambia");
	sumarPaquete(lugares, "pi-claude-bridge");
	assert.deepEqual(ajustarAjustes(c, lugares, {}), ["packages"]);
	assert.deepEqual(JSON.parse(readFileSync(ajustes, "utf8")).packages, [enLaVersion("pi-claude-bridge"), "E:/repo/memoriam/pi", "E:/repo", enLaVersion("pi-web-access")]);
	writeFileSync(ajustes, JSON.stringify({ packages: ["E:/repo", "C:/viejo/versiones/0.9.0/paquetes/node_modules/pi-claude-bridge"] }));
	ajustarAjustes(c, lugares, {});
	assert.deepEqual(JSON.parse(readFileSync(ajustes, "utf8")).packages, ["E:/repo", enLaVersion("pi-claude-bridge"), enLaVersion("pi-web-access")], "la ruta de otra versión se corrige y la búsqueda web que faltaba va al final");
});

test("ajustes: un shellPath de la persona que existe se respeta; uno que ya no existe se reemplaza; un archivo raro no se toca", () => {
	const c = temporal();
	const lugares = lugaresDe(join(c, "nzc"), "0.0.0");
	const ajustes = join(c, "settings.json");
	writeFileSync(ajustes, JSON.stringify({ shellPath: process.execPath }));
	assert.deepEqual(ajustarAjustes(c, lugares, { bash: "C:/Git/bin/bash.exe" }), []);
	writeFileSync(ajustes, JSON.stringify({ shellPath: join(c, "no-existe.exe") }));
	assert.deepEqual(ajustarAjustes(c, lugares, { bash: "C:/Git/bin/bash.exe" }), ["shellPath"]);
	assert.equal(JSON.parse(readFileSync(ajustes, "utf8")).shellPath, "C:/Git/bin/bash.exe");
	writeFileSync(ajustes, "[1, 2]");
	assert.deepEqual(ajustarAjustes(c, lugares, { bash: "C:/Git/bin/bash.exe", npmCommand: ["x"] }), []);
	assert.equal(readFileSync(ajustes, "utf8"), "[1, 2]");
});

test("ajustes: el paquete de nzc-shell y el de Memoriam apuntan al código que corre, así volver de versión los cambia", () => {
	const c = temporal();
	const lugares = lugaresDe(join(c, "nzc"), "1.0.0");
	const ajustes = join(c, "settings.json");
	const repo = join(c, "repo");
	mkdirSync(join(repo, "extensions"), { recursive: true });
	writeFileSync(join(repo, "extensions", "explorador.ts"), "");
	const repoBarras = repo.replace(/\\/g, "/");
	writeFileSync(ajustes, JSON.stringify({ packages: ["C:/nzc/versiones/1.1.0/nzc-shell/memoriam/pi", "E:/mio/paquete", "C:/nzc/versiones/1.1.0/nzc-shell", repoBarras, `${repoBarras}/memoriam/pi`] }));
	const raiz = "C:\\nzc\\versiones\\1.0.0\\nzc-shell";
	assert.deepEqual(ajustarAjustes(c, lugares, { raiz }), ["packages"]);
	assert.deepEqual(JSON.parse(readFileSync(ajustes, "utf8")).packages, ["C:/nzc/versiones/1.0.0/nzc-shell/memoriam/pi", "E:/mio/paquete", "C:/nzc/versiones/1.0.0/nzc-shell"], "sin repetir, y lo de la persona queda");
	assert.deepEqual(ajustarAjustes(c, lugares, { raiz }), [], "la segunda vez no cambia");
});

test("ambiente: respeta el MEMORIAM_BIN de la persona, no repite la carpeta bin y suma Chrome for Testing si está", () => {
	const c = temporal();
	const lugares = instalacionFalsa(c, { conPi: false, conChrome: true });
	const env = ambienteAislado({ Path: `C:\\uno${delimiter}${lugares.bin}\\`, MEMORIAM_BIN: "C:\\mio\\memoriam.exe", NZC_CHROME: "viejo" }, lugares, join(c, "casa"));
	assert.equal(env.Path, `C:\\uno${delimiter}${lugares.bin}\\`, "la carpeta bin ya estaba: no se repite");
	assert.equal(env.PATH, undefined, "se usa la misma clave del PATH");
	assert.equal(env.MEMORIAM_BIN, "C:\\mio\\memoriam.exe");
	igualRuta(env.NZC_CHROME, lugares.chrome);
	borrar(lugares.chrome);
	assert.equal(ambienteAislado({ NZC_CHROME: "viejo" }, lugares, join(c, "casa")).NZC_CHROME, undefined, "uno heredado sin Chrome for Testing se quita");
});

test("ambiente: con el Windows Terminal portátil, su carpeta va al final del PATH (las pestañas nuevas usan su wt.exe); sin él, no", () => {
	const c = temporal();
	const lugares = instalacionFalsa(c, { conPi: false });
	assert.ok(!ambienteAislado({ Path: "C:\\uno" }, lugares, join(c, "casa")).Path.includes(lugares.terminal));
	mkdirSync(lugares.terminal, { recursive: true });
	writeFileSync(join(lugares.terminal, "wt.exe"), "");
	const entradas = ambienteAislado({ Path: "C:\\uno" }, lugares, join(c, "casa")).Path.split(delimiter);
	assert.deepEqual(entradas, ["C:\\uno", lugares.bin, lugares.terminal]);
});

test("los lugares de la sesión salen de las variables que pone el lanzador", () => {
	assert.equal(lugaresDeLaSesion({}), undefined);
	const l = lugaresDeLaSesion({ NZC_SHELL_CARPETA: "C:\\nzc", NZC_SHELL_VERSION: "9.9.9" });
	assert.equal(l.node, join("C:\\nzc", "versiones", "9.9.9", "node", "node.exe"));
	assert.equal(l.handy, join("C:\\nzc", "handy", "handy.exe"));
	assert.equal(l.navegador, join("C:\\nzc", "versiones", "9.9.9", "navegador", "node_modules", "chrome-devtools-mcp"));
	assert.equal(paqueteEnLaVersion(l, "pi-web-access"), join("C:\\nzc", "versiones", "9.9.9", "web", "node_modules", "pi-web-access"));
	assert.equal(paqueteEnLaVersion(l, "@anthropic-ai/claude-agent-sdk"), join("C:\\nzc", "versiones", "9.9.9", "claude", "node_modules", "@anthropic-ai", "claude-agent-sdk"), "el kit de Claude sale con el puente");
});

test("el navegador corre desde la versión con el Node propio y, si está, con Chrome for Testing; sin su pieza o sin Chrome, no se registra", () => {
	const c = temporal();
	const lugares = instalacionFalsa(c, { conPi: false });
	const chromeDelEquipo = "C:\\Chrome\\chrome.exe";
	mkdirSync(lugares.navegador, { recursive: true });
	writeFileSync(join(lugares.navegador, "package.json"), JSON.stringify({ bin: { "chrome-devtools-mcp": "./out/bin/cdm.js" } }));
	const base = { navegador: { command: "npx", args: ["-y", "chrome-devtools-mcp@1.13.0", "--no-usage-statistics"], env: { CHROME_DEVTOOLS_MCP_NO_UPDATE_CHECKS: "1" } }, otro: { url: "https://x" } };
	assert.equal(conProgramasPropios(base, undefined, undefined), base, "sin la instalación aislada, igual");
	assert.deepEqual(conProgramasPropios(base, lugares, ""), { otro: base.otro }, "sin ningún Chrome, el navegador no se registra");
	let r = conProgramasPropios(base, lugares, chromeDelEquipo);
	assert.equal(r.navegador.command, lugares.node);
	assert.deepEqual(r.navegador.args, [join(lugares.navegador, "./out/bin/cdm.js"), "--no-usage-statistics"]);
	assert.deepEqual(r.navegador.env, { CHROME_DEVTOOLS_MCP_NO_UPDATE_CHECKS: "1" }, "sin buscar versiones nuevas");
	assert.equal(r.otro, base.otro);
	mkdirSync(dirname(lugares.chrome), { recursive: true });
	writeFileSync(lugares.chrome, "");
	r = conProgramasPropios(base, lugares, "");
	assert.deepEqual(r.navegador.args.slice(-2), ["--executablePath", lugares.chrome]);
	borrar(join(lugares.navegador, "package.json"));
	assert.deepEqual(conProgramasPropios(base, lugares, chromeDelEquipo), { otro: base.otro }, "sin el extra del navegador, no se registra");
});

test("el instalador copia el código en su versión y la comprueba y activa antes de tocar nada fuera de su carpeta; deja los atajos en bin", () => {
	const raiz = join(dirname(LANZADOR), "..", "..");
	const instalador = readFileSync(join(raiz, "instalar.ps1"), "utf8");
	const copiar = instalador.indexOf("$versionesMjs copiar $Raiz $carpetaNzc $version");
	const activar = instalador.indexOf("$versionesMjs activar $carpetaNzc $version");
	assert.ok(copiar > 0 && activar > copiar, "copia y después comprueba y activa");
	assert.ok(activar < instalador.indexOf("Paso \"3. Carpeta de Pi de nzc-shell"), "antes de la carpeta de Pi, Windows Terminal y el PATH");
	assert.match(instalador, /\$bin = Join-Path \$carpetaNzc 'bin'/);
	assert.match(instalador, /instalar-nzc\.mjs'\) \$bin\s*\}/);
	const inicio = readFileSync(join(raiz, "config", "windows-terminal", "iniciar.ps1"), "utf8");
	assert.match(inicio, /versiones\\\$versionNzc\\node\\node\.exe/);
	assert.match(inicio, /\r?\n& \$nodeNzc \$lanzadorNzc\r?\n/);
});
