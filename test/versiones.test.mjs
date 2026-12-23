import "./sin-instalacion-aislada.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { piFijo, versionDelRepo } from "../config/lanzador/aislado.mjs";
import { crearAtajos, textosDeAtajos } from "../config/lanzador/instalar-nzc.mjs";
import { activar, carpetaDeVersion, codigoDeVersion, comprobarVersion, copiarCodigo, leerPuntero, limpiarVersiones, quitarVersion, volver } from "../config/instalacion/versiones.mjs";
import { borrarCarpeta } from "./borrar-carpeta.mjs";

const RAIZ = fileURLToPath(new URL("..", import.meta.url));
const VERSIONES = join(RAIZ, "config", "instalacion", "versiones.mjs");

function carpetaNzc(t) {
	const c = mkdtempSync(join(tmpdir(), "nzc-versiones-"));
	t.after(() => borrarCarpeta(c, { reintentos: 10 }));
	return join(c, "nzc shell José");
}

function ponerNode(carpeta, version) {
	const node = join(carpetaDeVersion(carpeta, version), "node", process.platform === "win32" ? "node.exe" : "node");
	mkdirSync(dirname(node), { recursive: true });
	copyFileSync(process.execPath, node);
	return node;
}

function versionFalsa(carpeta, version, { responde = version } = {}) {
	ponerNode(carpeta, version);
	const lanzador = join(codigoDeVersion(carpeta, version), "config", "lanzador", "nzc.mjs");
	mkdirSync(dirname(lanzador), { recursive: true });
	writeFileSync(lanzador, `if (process.argv[2] === "--nzc-comprobar") { console.log(${JSON.stringify(`nzc-shell ${responde} lista: Pi 0`)}); process.exit(${responde === version ? 0 : 1}); }\n`);
}

const correr = (args, env = process.env) => spawnSync(process.execPath, [VERSIONES, ...args], { encoding: "utf8", env });

test("activar: la versión nueva queda como actual y la que se usaba como la de antes; volver las cambia", (t) => {
	const c = carpetaNzc(t);
	versionFalsa(c, "1.0.0");
	const primera = correr(["activar", c, "1.0.0"]);
	assert.equal(primera.status, 0, primera.stdout + primera.stderr);
	assert.deepEqual(leerPuntero(c), { actual: "1.0.0", anterior: undefined });
	versionFalsa(c, "1.1.0");
	const segunda = correr(["activar", c, "1.1.0"]);
	assert.equal(segunda.status, 0, segunda.stdout + segunda.stderr);
	assert.match(segunda.stdout, /la de antes, 1\.0\.0, queda para volver con nzc volver/);
	assert.deepEqual(leerPuntero(c), { actual: "1.1.0", anterior: "1.0.0" });
	const atras = volver(c);
	assert.ok(atras.ok, atras.mensaje);
	assert.deepEqual(leerPuntero(c), { actual: "1.0.0", anterior: "1.1.0" });
	assert.ok(volver(c).ok, "y se puede ir y volver");
	assert.deepEqual(leerPuntero(c), { actual: "1.1.0", anterior: "1.0.0" });
});

test("una versión que falla su comprobación no se activa, se borra y el puntero queda donde estaba", (t) => {
	const c = carpetaNzc(t);
	versionFalsa(c, "1.0.0");
	assert.equal(correr(["activar", c, "1.0.0"]).status, 0);
	versionFalsa(c, "2.0.0", { responde: "9.9.9" });
	const r = correr(["activar", c, "2.0.0"]);
	assert.equal(r.status, 1);
	assert.match(r.stdout, /no pasó su comprobación .*no se activó y se borró lo que se instaló; sigue la 1\.0\.0/);
	assert.deepEqual(leerPuntero(c), { actual: "1.0.0", anterior: undefined });
	assert.equal(existsSync(carpetaDeVersion(c, "2.0.0")), false, "no deja nada");
	assert.ok(existsSync(carpetaDeVersion(c, "1.0.0")));
	assert.throws(() => carpetaDeVersion(c, ".."), /no es un número de versión/, "un texto que no es una versión nunca sale de versiones");
	const raro = correr(["activar", c, "..\\.."]);
	assert.equal(raro.status, 2);
	assert.match(raro.stdout, /no es un número de versión/);
	assert.ok(existsSync(carpetaDeVersion(c, "1.0.0")), "y no se borró nada");
	const sinNode = comprobarVersion(c, "3.0.0");
	assert.equal(sinNode.ok, false);
	assert.match(sinNode.mensaje, /falta su Node/);
});

test("si activar corre con el Node de la versión que falla, no puede borrarla: sale con 3 para que la borre el instalador", (t) => {
	const c = carpetaNzc(t);
	versionFalsa(c, "2.0.0", { responde: "9.9.9" });
	const suNode = join(carpetaDeVersion(c, "2.0.0"), "node", process.platform === "win32" ? "node.exe" : "node");
	const r = spawnSync(suNode, [VERSIONES, "activar", c, "2.0.0"], { encoding: "utf8" });
	assert.equal(r.status, 3, r.stdout + r.stderr);
	assert.match(r.stdout, /no se activó$/m);
	assert.deepEqual(leerPuntero(c), { actual: undefined, anterior: undefined });
	const instalador = readFileSync(join(RAIZ, "instalar.ps1"), "utf8");
	assert.match(instalador, /if \(\$LASTEXITCODE -eq 3\) \{\r?\n\t\tRemove-Item -LiteralPath \(Join-Path \$carpetaNzc "versiones\\\$version"\) -Recurse -Force/, "el instalador la borra");
});

test("volver: sin versión de antes, o si la de antes ya no pasa su comprobación, no cambia nada", (t) => {
	const c = carpetaNzc(t);
	versionFalsa(c, "1.0.0");
	activar(c, "1.0.0");
	assert.match(volver(c).mensaje, /no hay una versión anterior/);
	versionFalsa(c, "1.1.0");
	activar(c, "1.1.0");
	borrarCarpeta(join(carpetaDeVersion(c, "1.0.0"), "node"));
	const r = volver(c);
	assert.equal(r.ok, false);
	assert.match(r.mensaje, /la versión 1\.0\.0 no pasó su comprobación .*sigue la 1\.1\.0/);
	assert.deepEqual(leerPuntero(c), { actual: "1.1.0", anterior: "1.0.0" });
});

test("al activar se borran las versiones viejas; la actual, la de antes y una en uso quedan", { skip: process.platform !== "win32" }, async (t) => {
	const c = carpetaNzc(t);
	for (const v of ["1.0.0", "1.1.0", "1.2.0", "1.3.0"]) versionFalsa(c, v);
	activar(c, "1.0.0");
	activar(c, "1.1.0");
	const node = join(carpetaDeVersion(c, "1.1.0"), "node", "node.exe");
	const abierta = spawn(node, ["-e", "setTimeout(() => {}, 60000)"], { stdio: "ignore" });
	t.after(() => abierta.kill());
	await new Promise((listo) => abierta.once("spawn", listo));
	activar(c, "1.3.0");
	activar(c, "1.2.0");
	assert.deepEqual(leerPuntero(c), { actual: "1.2.0", anterior: "1.3.0" });
	const { quitadas, enUso } = limpiarVersiones(c);
	assert.deepEqual(quitadas, ["1.0.0"]);
	assert.deepEqual(enUso, ["1.1.0"], "la versión de la pestaña abierta no se borra");
	assert.ok(existsSync(node), "y la pestaña sigue con su versión");
	assert.equal(quitarVersion(c, "1.2.0"), false, "la actual nunca se borra");
	abierta.kill();
	await new Promise((listo) => abierta.once("exit", listo));
	assert.deepEqual(limpiarVersiones(c).quitadas, ["1.1.0"], "al cerrarse, se borra en la siguiente");
});

test("copiar el código: los archivos de Git, Memoriam incluida, armados al lado; sin Memoriam no copia", (t) => {
	const c = carpetaNzc(t);
	const repo = join(dirname(c), "repo");
	mkdirSync(join(repo, "memoriam", "pi"), { recursive: true });
	writeFileSync(join(repo, "package.json"), "{}");
	writeFileSync(join(repo, "suelto.txt"), "no está en Git");
	const git = (...args) => execFileSync("git", ["-C", repo, ...args], { encoding: "utf8" });
	git("init", "-q");
	git("add", "package.json");
	assert.match(copiarCodigo(repo, codigoDeVersion(c, "1.0.0")).mensaje, /falta Memoriam/);
	writeFileSync(join(repo, "memoriam", "pi", "package.json"), "{}");
	git("add", ".");
	git("rm", "-q", "--cached", "suelto.txt");
	const destino = codigoDeVersion(c, "1.0.0");
	const r = copiarCodigo(repo, destino);
	assert.ok(r.ok, r.mensaje);
	assert.ok(existsSync(join(destino, "memoriam", "pi", "package.json")));
	assert.equal(existsSync(join(destino, "suelto.txt")), false, "solo lo que está en Git");
	writeFileSync(join(repo, "package.json"), '{"cambio":1}');
	assert.ok(copiarCodigo(repo, destino).ok, "copiar de nuevo reemplaza el código");
	assert.equal(readFileSync(join(destino, "package.json"), "utf8"), '{"cambio":1}');
	assert.ok(!existsSync(`${destino}.armando-${process.pid}`) && !existsSync(`${destino}.viejo-${process.pid}`), "sin restos");
});

function piFalso(carpeta, version, numero = piFijo()) {
	const pi = join(carpetaDeVersion(carpeta, version), "pi", "node_modules", "@earendil-works", "pi-coding-agent");
	mkdirSync(join(pi, "dist"), { recursive: true });
	writeFileSync(join(pi, "package.json"), JSON.stringify({ name: "@earendil-works/pi-coding-agent", version: numero, bin: { pi: "dist/cli.js" } }));
	writeFileSync(
		join(pi, "dist", "cli.js"),
		`if (process.argv[2] === "--version") { console.log(${JSON.stringify(numero)}); process.exit(0); }
require("node:fs").writeFileSync(process.env.NZC_PRUEBA_SALIDA, JSON.stringify({ args: process.argv.slice(2), carpeta: process.env.NZC_SHELL_CARPETA, version: process.env.NZC_SHELL_VERSION, script: __filename }));
process.exit(7);\n`,
	);
}

test("de punta a punta: el código del repositorio en su versión se comprueba con su lanzador, y nzc abre la versión del puntero", { skip: process.platform !== "win32" }, (t) => {
	const c = carpetaNzc(t);
	const version = versionDelRepo();
	const copia = copiarCodigo(RAIZ, codigoDeVersion(c, version));
	assert.ok(copia.ok, copia.mensaje);
	ponerNode(c, version);
	piFalso(c, version, "0.0.1");
	const casa = join(dirname(c), "casa");
	mkdirSync(casa);
	const env = { ...process.env, USERPROFILE: casa, HOME: casa, NZC_PRUEBA_SALIDA: join(dirname(c), "salida.json") };
	for (const v of ["WT_SESSION", "WT_PROFILE_ID", "NZC_SHELL_CARPETA"]) delete env[v];
	const mal = correr(["activar", c, version], env);
	assert.equal(mal.status, 1);
	assert.match(mal.stdout, /no pasó su comprobación \(nzc: en .* hay Pi 0\.0\.1/);
	assert.equal(existsSync(carpetaDeVersion(c, version)), false);
	assert.ok(copiarCodigo(RAIZ, codigoDeVersion(c, version)).ok);
	ponerNode(c, version);
	piFalso(c, version);
	const bien = correr(["activar", c, version], env);
	assert.equal(bien.status, 0, bien.stdout + bien.stderr);
	assert.match(bien.stdout, new RegExp(`nzc-shell ${version.replace(/\./g, "\\.")} lista: Pi ${piFijo().replace(/\./g, "\\.")}; activa`));
	const bin = join(c, "bin");
	crearAtajos(bin);
	const r = spawnSync("cmd.exe", ["/d", "/c", join(bin, "nzc.cmd"), "--uno"], { env, cwd: dirname(c), encoding: "utf8" });
	assert.equal(r.status, 7, r.stdout + r.stderr);
	const visto = JSON.parse(readFileSync(env.NZC_PRUEBA_SALIDA, "utf8"));
	assert.deepEqual(visto.args, ["--uno"]);
	assert.equal(visto.carpeta.toLowerCase(), c.toLowerCase(), "la carpeta de nzc-shell, entera y sin «bin\\..»");
	assert.equal(visto.version, version);
	assert.ok(visto.script.toLowerCase().startsWith(carpetaDeVersion(c, version).toLowerCase()), visto.script);
	const atras = spawnSync("cmd.exe", ["/d", "/c", join(bin, "nzc.cmd"), "volver"], { env, encoding: "utf8" });
	assert.equal(atras.status, 1);
	assert.match(atras.stderr, /no hay una versión anterior/);
});

test("los atajos no llevan ninguna ruta escrita: salen de su propia carpeta y del puntero", () => {
	const t = textosDeAtajos();
	assert.doesNotMatch(t["nzc.cmd"] + t.nzc + t["iniciar.ps1"], /[A-Za-z]:\\/, "sin rutas escritas");
	assert.doesNotMatch(t["nzc.cmd"], /[^\x00-\x7f]/, "cmd lee el .cmd con la página de códigos de la consola: solo ASCII");
	assert.match(t["nzc.cmd"], /actual\.txt/);
	assert.match(t["nzc.cmd"], /\r\n/);
	assert.match(t.nzc, /^#!\/bin\/sh\n/);
	assert.doesNotMatch(t.nzc, /\r/);
	assert.ok(t["iniciar.ps1"].startsWith("\uFEFF"), "iniciar.ps1 con BOM, para Windows PowerShell 5.1");
});

test("sin versión activa, el atajo lo dice y no abre nada", { skip: process.platform !== "win32" }, (t) => {
	const c = carpetaNzc(t);
	const bin = join(c, "bin");
	assert.deepEqual(crearAtajos(bin).sort(), ["iniciar.ps1", "nzc", "nzc.cmd"]);
	assert.deepEqual(crearAtajos(bin), [], "la segunda vez no escribe nada");
	const r = spawnSync("cmd.exe", ["/d", "/c", join(bin, "nzc.cmd")], { encoding: "utf8" });
	assert.equal(r.status, 1);
	assert.match(r.stderr, /no hay una version activa/);
});

test("el arranque del perfil (bin\\iniciar.ps1) carga el de la versión del puntero, con la carpeta de nzc-shell", { skip: process.platform !== "win32" }, (t) => {
	const c = carpetaNzc(t);
	crearAtajos(join(c, "bin"));
	const inicio = join(codigoDeVersion(c, "1.2.3"), "config", "windows-terminal", "iniciar.ps1");
	mkdirSync(dirname(inicio), { recursive: true });
	const salida = join(dirname(c), "salida.txt");
	writeFileSync(inicio, `\uFEFF[IO.File]::WriteAllText($env:NZC_PRUEBA_SALIDA, "$env:NZC_SHELL_CARPETA|$PSScriptRoot")\r\n`);
	writeFileSync(join(c, "actual.txt"), "1.2.3\n");
	const r = spawnSync("powershell.exe", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", `. '${join(c, "bin", "iniciar.ps1")}'`], { env: { ...process.env, NZC_PRUEBA_SALIDA: salida }, encoding: "utf8" });
	assert.equal(r.status, 0, r.stderr);
	const [carpeta, raizDelInicio] = readFileSync(salida, "utf8").split("|");
	assert.equal(carpeta, c);
	assert.equal(raizDelInicio, dirname(inicio), "el iniciar.ps1 de la versión, con su propia carpeta");
});
