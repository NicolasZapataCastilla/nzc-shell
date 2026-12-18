import test from "node:test";
import { borrar } from "../lib/borrar.ts";
import assert from "node:assert/strict";
import { copyFileSync, existsSync, mkdtempSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync, execFileSync } from "node:child_process";
import { PERFIL_DEL_ENTORNO, apartar, buscarPi, piezasQueNoCargan, resumenDelError, sePuedeApartar, vaEnPestanaNueva, vaEnVentanaPortatil, variablesDelEntorno } from "../config/lanzador/nzc.mjs";
import { crearAtajos } from "../config/lanzador/instalar-nzc.mjs";

const LANZADOR = fileURLToPath(new URL("../config/lanzador/nzc.mjs", import.meta.url));

const SIN_AISLADA = { NZC_SHELL_CARPETA: join(tmpdir(), "nzc-sin-instalar") };

function piFalso(carpeta) {
	const cli = join(carpeta, "cli-falso.mjs");
	writeFileSync(
		cli,
		`import { writeFileSync } from "node:fs";
writeFileSync(process.env.NZC_PRUEBA_SALIDA, JSON.stringify({ dir: process.env.PI_CODING_AGENT_DIR, skip: process.env.PI_SKIP_VERSION_CHECK, args: process.argv.slice(2), cwd: process.cwd() }));
process.exit(7);\n`,
	);
	return cli;
}

test("abre Pi con la carpeta de nzc-shell, le pasa lo escrito, en la carpeta actual y con su código de salida", () => {
	const c = mkdtempSync(join(tmpdir(), "nzc-"));
	try {
		const salida = join(c, "salida.json");
		const r = spawnSync(process.execPath, [LANZADOR, "--version", "dos palabras"], {
			cwd: c,
			env: { ...process.env, ...SIN_AISLADA, NZC_PI_CLI: piFalso(c), NZC_PRUEBA_SALIDA: salida, PI_CODING_AGENT_DIR: "otra" },
		});
		assert.equal(r.status, 7, "devuelve el código de salida de Pi");
		const visto = JSON.parse(readFileSync(salida, "utf8"));
		assert.equal(visto.dir, join(homedir(), ".organizacion-agentica", "agent"), "la carpeta de nzc-shell manda sobre una ya puesta");
		assert.equal(visto.skip, "1");
		assert.deepEqual(visto.args, ["--version", "dos palabras"]);
		assert.equal(visto.cwd.toLowerCase(), c.toLowerCase());
	} finally {
		borrar(c, { carpeta: true });
	}
});

test("sin Pi en el PATH lo dice en palabras simples y sale con 1", () => {
	const c = mkdtempSync(join(tmpdir(), "nzc-"));
	try {
		const env = { ...process.env, ...SIN_AISLADA, PATH: c, Path: c };
		for (const v of ["NZC_PI_CLI", "WT_SESSION", "WT_PROFILE_ID"]) delete env[v];
		const r = spawnSync(process.execPath, [LANZADOR], { env, encoding: "utf8" });
		assert.equal(r.status, 1);
		assert.match(r.stderr, /no encontré Pi/);
	} finally {
		borrar(c, { carpeta: true });
	}
});

test("encuentra Pi donde npm lo deja, según el package.json del paquete", () => {
	const c = mkdtempSync(join(tmpdir(), "nzc-"));
	try {
		const vacia = join(c, "vacia");
		const npm = join(c, "npm");
		const paquete = join(npm, "node_modules", "@earendil-works", "pi-coding-agent");
		mkdirSync(join(paquete, "dist", "bundle"), { recursive: true });
		mkdirSync(vacia);
		writeFileSync(join(paquete, "package.json"), JSON.stringify({ name: "@earendil-works/pi-coding-agent", bin: { pi: "dist/bundle/cli.js" } }));
		assert.equal(buscarPi([vacia, npm].join(process.platform === "win32" ? ";" : ":")), undefined, "sin el archivo de arranque no cuenta");
		writeFileSync(join(paquete, "dist", "bundle", "cli.js"), "");
		assert.equal(buscarPi([vacia, npm].join(process.platform === "win32" ? ";" : ":")), join(paquete, "dist", "bundle", "cli.js"));
	} finally {
		borrar(c, { carpeta: true });
	}
});

test("en Windows Terminal, desde otro perfil y sin argumentos, abre una pestaña del perfil de nzc-shell", () => {
	const otro = "{61c54bbd-c2c6-5271-96e7-009a87ff44bf}";
	const wt = (perfil, mas = {}) => ({ WT_SESSION: "x", WT_PROFILE_ID: perfil, ...mas });
	assert.equal(vaEnPestanaNueva(wt(otro), [], "win32"), true, "pestaña de Windows PowerShell");
	assert.equal(vaEnPestanaNueva(wt(PERFIL_DEL_ENTORNO), [], "win32"), false, "ya está en el perfil de nzc-shell");
	assert.equal(vaEnPestanaNueva(wt(PERFIL_DEL_ENTORNO.toUpperCase()), [], "win32"), false, "sin importar mayúsculas");
	assert.equal(vaEnPestanaNueva(wt(otro), ["--version"], "win32"), false, "con argumentos responde ahí mismo");
	assert.equal(vaEnPestanaNueva({}, [], "win32"), false, "fuera de Windows Terminal");
	assert.equal(vaEnPestanaNueva(wt(otro, { TERM_PROGRAM: "vscode" }), [], "win32"), false, "en la terminal de VS Code");
	assert.equal(vaEnPestanaNueva(wt(otro), [], "linux"), false, "fuera de Windows");
	const portatil = "C:\\nzc\\terminal\\wt.exe";
	assert.equal(vaEnVentanaPortatil({}, [], portatil, "win32"), true, "fuera de Windows Terminal, con el portátil: abre su ventana");
	assert.equal(vaEnVentanaPortatil({}, [], "", "win32"), false, "sin el portátil, ahí mismo");
	assert.equal(vaEnVentanaPortatil({}, ["--version"], portatil, "win32"), false, "con argumentos responde ahí mismo");
	assert.equal(vaEnVentanaPortatil(wt(otro), [], portatil, "win32"), false, "dentro de Windows Terminal, no");
	assert.equal(vaEnVentanaPortatil({ TERM_PROGRAM: "vscode" }, [], portatil, "win32"), false, "en la terminal de VS Code, no");
	assert.equal(vaEnVentanaPortatil({}, [], portatil, "linux"), false, "fuera de Windows, no");
	const perfil = JSON.parse(readFileSync(join(LANZADOR, "..", "..", "windows-terminal", "organizacion-agentica.json"), "utf8"));
	assert.equal(perfil.profiles[0].guid, PERFIL_DEL_ENTORNO, "el guid coincide con el del perfil instalado");
});

test("las variables de nzc-shell se suman a las de la terminal", () => {
	const v = variablesDelEntorno({ OTRA: "x", PI_CODING_AGENT_DIR: "y" }, "/casa");
	assert.equal(v.OTRA, "x");
	assert.equal(v.PI_CODING_AGENT_DIR, join("/casa", ".organizacion-agentica", "agent"));
	assert.equal(v.PI_SKIP_VERSION_CHECK, "1");
});

test("los atajos abren la versión del puntero con su Node, desde cmd y Git Bash, sin node en el PATH y aun con espacios, %, comilla y tilde en la carpeta", { skip: process.platform !== "win32" }, () => {
	const c = mkdtempSync(join(tmpdir(), "nzc-"));
	try {
		const carpeta = join(c, "100% de Ana's y José");
		const version = join(carpeta, "versiones", "1.2.3");
		mkdirSync(join(version, "node"), { recursive: true });
		copyFileSync(process.execPath, join(version, "node", "node.exe"));
		const lanzador = join(version, "nzc-shell", "config", "lanzador", "nzc.mjs");
		mkdirSync(dirname(lanzador), { recursive: true });
		writeFileSync(lanzador, `import { writeFileSync } from "node:fs";\nwriteFileSync(process.env.NZC_PRUEBA_SALIDA, JSON.stringify({ node: process.execPath, args: process.argv.slice(2), carpeta: process.env.NZC_SHELL_CARPETA })); process.exit(7);\n`);
		writeFileSync(join(carpeta, "actual.txt"), "1.2.3\n");
		const bin = join(carpeta, "bin");
		assert.deepEqual(crearAtajos(bin).sort(), ["iniciar.ps1", "nzc", "nzc.cmd"]);
		const salida = join(c, "salida.json");
		const env = { ...process.env, NZC_PRUEBA_SALIDA: salida };
		for (const k of Object.keys(env)) if (k.toLowerCase() === "path") delete env[k];
		env.Path = `${bin};${join(process.env.SystemRoot, "System32")};${process.env.SystemRoot}`;
		assert.equal(spawnSync("cmd.exe", ["/d", "/c", "where node"], { env }).status, 1, "sin node en el PATH");
		const cmd = spawnSync("cmd.exe", ["/d", "/c", "nzc", "--uno", "dos palabras"], { env, cwd: c, encoding: "utf8" });
		assert.equal(cmd.status, 7, `cmd devuelve el código del lanzador (${cmd.stderr})`);
		const visto = JSON.parse(readFileSync(salida, "utf8"));
		assert.deepEqual(visto.args, ["--uno", "dos palabras"]);
		assert.equal(visto.node.toLowerCase(), join(version, "node", "node.exe").toLowerCase(), "con el Node de la versión");
		assert.equal(visto.carpeta, carpeta, "la carpeta de nzc-shell llega entera, con su tilde");
		let bash;
		try {
			bash = join(execFileSync("git", ["--exec-path"], { encoding: "utf8" }).trim(), "..", "..", "..", "bin", "bash.exe");
		} catch {
			return;
		}
		borrar(salida);
		const sh = spawnSync(bash, ["-c", `"$0" --dos`, join(bin, "nzc").replace(/\\/g, "/")], { env, cwd: c, encoding: "utf8" });
		assert.equal(sh.status, 7, `Git Bash devuelve el código del lanzador (${sh.stderr})`);
		const vistoSh = JSON.parse(readFileSync(salida, "utf8"));
		assert.deepEqual(vistoSh.args, ["--dos"]);
		assert.equal(vistoSh.carpeta.replace(/\//g, "\\").toLowerCase(), carpeta.toLowerCase());
	} finally {
		borrar(c, { carpeta: true });
	}
});

test("sumar al PATH: agrega una vez, sin expandir las otras entradas ni duplicar", { skip: process.platform !== "win32" }, () => {
	const ubicacion = String.raw`Software\nzc-prueba-path-` + process.pid;
	const enRegistro = "HKCU\\" + ubicacion;
	const guion = join(LANZADOR, "..", "sumar-al-path.ps1");
	const sumar = (carpeta) =>
		execFileSync("powershell.exe", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", guion, "-Carpeta", carpeta, "-Ubicacion", ubicacion], { encoding: "utf8" }).trim();
	const leer = () => execFileSync("reg.exe", ["query", enRegistro, "/v", "Path"], { encoding: "utf8" });
	try {
		execFileSync("reg.exe", ["add", enRegistro, "/v", "Path", "/t", "REG_EXPAND_SZ", "/d", String.raw`%USERPROFILE%\herramienta;C:\otra`, "/f"], { stdio: "ignore" });
		assert.equal(sumar(String.raw`C:\Prueba\bin`), "sumada");
		assert.ok(leer().includes(String.raw`%USERPROFILE%\herramienta;C:\otra;C:\Prueba\bin`), "la entrada con %USERPROFILE% queda sin expandir");
		assert.match(leer(), /REG_EXPAND_SZ/);
		assert.equal(sumar(String.raw`c:\prueba\BIN\ `.trim()), "ya estaba", "sin importar mayúsculas ni la barra final");
		assert.equal(sumar(join(homedir(), "herramienta")), "ya estaba", "reconoce una entrada escrita con %USERPROFILE%");
		assert.equal(leer().match(/C:\\Prueba\\bin/gi).length, 1, "la carpeta quedó una sola vez");
	} finally {
		execFileSync("reg.exe", ["delete", enRegistro, "/f"], { stdio: "ignore" });
	}
});

const ERROR_DE_PI = (ruta) => `Error: Failed to load extension "${ruta}": Failed to load extension: ParseError: C:\\: Unexpected token, expected ")"  \n ${ruta.replace(/\\/g, "/")}:3:30\nHint: Start without extensions using "pi -ne".\n`;

function piQueEscribe(carpeta, texto, codigo) {
	const cli = join(carpeta, "cli-errores.mjs");
	writeFileSync(cli, `process.stderr.write(${JSON.stringify(texto)});\nprocess.exitCode = ${codigo};\n`);
	return cli;
}

test("si una pieza no carga, lo dice en español con la pieza y el motivo, y deja ver el error de Pi", () => {
	const c = mkdtempSync(join(tmpdir(), "nzc-"));
	try {
		const ruta = join(c, "agent", "extensions", "mi-hook.ts");
		const r = spawnSync(process.execPath, [LANZADOR, "--algo"], { cwd: c, encoding: "utf8", env: { ...process.env, ...SIN_AISLADA, NZC_PI_CLI: piQueEscribe(c, ERROR_DE_PI(ruta), 1) } });
		assert.equal(r.status, 1);
		assert.ok(r.stderr.includes(`Failed to load extension "${ruta}"`), "el error de Pi se sigue viendo");
		assert.match(r.stderr, /nzc-shell no abrió porque una pieza no carga/);
		assert.ok(r.stderr.includes("mi-hook.ts"), r.stderr);
		assert.match(r.stderr, /error de escritura.*línea 3/);
	} finally {
		borrar(c, { carpeta: true });
	}
});

test("lo que Pi escribe en la salida de errores pasa tal cual cuando no es una pieza rota", () => {
	const c = mkdtempSync(join(tmpdir(), "nzc-"));
	try {
		for (const codigo of [0, 2]) {
			const r = spawnSync(process.execPath, [LANZADOR, "--algo"], { cwd: c, encoding: "utf8", env: { ...process.env, ...SIN_AISLADA, NZC_PI_CLI: piQueEscribe(c, "un aviso\notro\n", codigo) } });
			assert.equal(r.status, codigo);
			assert.equal(r.stderr, "un aviso\notro\n");
		}
	} finally {
		borrar(c, { carpeta: true });
	}
});

test("lee cada pieza que no carga y su motivo, aunque sean varias y el motivo tenga varias líneas", () => {
	const a = "C:\\x\\extensions\\a.ts";
	const b = "C:\\x\\extensions\\b.ts";
	const texto = ERROR_DE_PI(a).replace(/Hint:.*\n/, "") + `Error: Failed to load extension "${b}": Failed to load extension: Cannot find module '../memoriam/pi/estado/nota.ts'\nRequire stack:\n- C:\\x\\lib\\puntos.ts\nHint: Start without extensions using "pi -ne".\n`;
	const piezas = piezasQueNoCargan(texto);
	assert.deepEqual(piezas.map((p) => p.ruta), [a, b]);
	assert.match(resumenDelError(piezas[0].error).simple, /error de escritura.*línea 3/);
	assert.match(resumenDelError(piezas[0].error).tecnico, /^ParseError: Unexpected token, expected "\)"/);
	assert.match(resumenDelError(piezas[1].error).simple, /le falta un archivo/i);
	assert.match(resumenDelError(piezas[1].error).tecnico, /Cannot find module '..\/memoriam\/pi\/estado\/nota.ts'/);
	assert.deepEqual(piezasQueNoCargan("Error: otra cosa\n"), []);
});

test("aparta una pieza suelta a una carpeta con la fecha y deja escrito cómo devolverla", () => {
	const c = mkdtempSync(join(tmpdir(), "nzc-"));
	try {
		const extensiones = join(c, "agent", "extensions");
		mkdirSync(extensiones, { recursive: true });
		const ruta = join(extensiones, "mi-hook.ts");
		writeFileSync(ruta, "roto(");
		mkdirSync(join(c, "node_modules", "paquete"), { recursive: true });
		writeFileSync(join(c, "node_modules", "paquete", "index.js"), "");
		assert.equal(sePuedeApartar(ruta), true);
		assert.equal(sePuedeApartar(join(c, "node_modules", "paquete", "index.js")), false, "un archivo de un paquete no se aparta");
		assert.equal(sePuedeApartar(join(extensiones, "no-existe.ts")), false);
		const destino = apartar([ruta], join(c, "apartadas"), new Date(2026, 11, 14, 9, 5, 7));
		assert.equal(destino, join(c, "apartadas", "2026-12-14 09-05-07"));
		assert.equal(existsSync(ruta), false, "ya no está donde Pi la carga");
		assert.equal(readFileSync(join(destino, "mi-hook.ts"), "utf8"), "roto(", "llega entera");
		const leeme = readFileSync(join(destino, "LEEME.txt"), "utf8");
		assert.ok(leeme.includes(extensiones), "dice de dónde vino");
	} finally {
		borrar(c, { carpeta: true });
	}
});
