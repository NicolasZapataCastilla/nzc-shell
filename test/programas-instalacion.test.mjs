import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { ambienteLimpio, bajarZip, instalarCandado, piezasConCandado, piezasDeLaTerminal } from "../config/instalacion/programas.mjs";
import { borrarCarpeta } from "./borrar-carpeta.mjs";

const RAIZ = fileURLToPath(new URL("..", import.meta.url));
const SISTEMA = join(process.env.SystemRoot ?? "C:\\Windows", "System32");
const POWERSHELL = join(SISTEMA, "WindowsPowerShell", "v1.0", "powershell.exe");
const TAR = join(SISTEMA, "tar.exe");
const PROGRAMAS = join(RAIZ, "config", "instalacion", "programas.ps1");
const enWindows = process.platform === "win32";

function carpetaDePrueba(t) {
	const c = mkdtempSync(join(tmpdir(), "nzc-programas-"));
	t.after(() => borrarCarpeta(c, { reintentos: 5 }));
	return c;
}

function zipDePrueba(c, nombre, texto) {
	const origen = join(c, `origen-${nombre}`);
	mkdirSync(join(origen, "adentro"), { recursive: true });
	writeFileSync(join(origen, "adentro", "programa.txt"), texto);
	const zip = join(c, `${nombre}.zip`);
	execFileSync(TAR, ["-a", "-c", "-f", zip, "-C", origen, "adentro"]);
	const datos = readFileSync(zip);
	return { datos, sha256: createHash("sha256").update(datos).digest("hex") };
}

async function servidor(t, archivos) {
	const pedidos = [];
	const s = createServer((req, res) => {
		pedidos.push(req.url);
		const datos = archivos[req.url];
		if (!datos) {
			res.writeHead(404);
			return res.end();
		}
		res.writeHead(200, { "content-type": "application/octet-stream" });
		res.end(datos);
	});
	await new Promise((listo) => s.listen(0, "127.0.0.1", listo));
	t.after(() => new Promise((listo) => s.close(listo)));
	return { base: `http://127.0.0.1:${s.address().port}`, pedidos };
}

const restos = (c) => readdirSync(c).filter((n) => n !== "cache" && !n.startsWith("origen-") && !n.endsWith(".zip"));

test("el ambiente limpio quita lo heredado que cambia cómo corren Node y npm, y pone primero el Node propio", () => {
	const limpio = ambienteLimpio({ Path: "C:\\Windows", NODE_OPTIONS: "--require x", node_path: "y", npm_config_registry: "z", NPM_CONFIG_CACHE: "w", COREPACK_HOME: "v", OTRA: "queda" }, "C:\\nzc\\node");
	assert.deepEqual(limpio, { Path: "C:\\nzc\\node;C:\\Windows", OTRA: "queda" });
});

test("un zip con su huella queda en su carpeta con su ficha, y la segunda vez no se vuelve a bajar", { skip: !enWindows }, async (t) => {
	const c = carpetaDePrueba(t);
	const z = zipDePrueba(c, "uno", "versión uno");
	const s = await servidor(t, { "/uno.zip": z.datos });
	const pieza = { id: "prueba", url: `${s.base}/uno.zip`, sha256: z.sha256, carpetaDelZip: "adentro", destino: join(c, "pieza"), cache: join(c, "cache") };
	const r = await bajarZip(pieza);
	assert.equal(r.ok, true, r.mensaje);
	assert.equal(readFileSync(join(c, "pieza", "programa.txt"), "utf8"), "versión uno");
	assert.deepEqual(JSON.parse(readFileSync(join(c, "pieza", ".nzc-pieza"), "utf8")), { id: "prueba", huella: z.sha256 });
	const otra = await bajarZip(pieza);
	assert.match(otra.mensaje, /ya está/);
	assert.equal(s.pedidos.length, 1, "no se volvió a bajar");
	assert.deepEqual(restos(c), ["pieza"], "no quedan carpetas de trabajo");
	assert.deepEqual(readdirSync(join(c, "cache")), [], "no queda el zip en la caché");
});

test("si la huella no coincide o la bajada falla, no queda nada a medias y lo que estaba sigue", { skip: !enWindows }, async (t) => {
	const c = carpetaDePrueba(t);
	const z = zipDePrueba(c, "uno", "versión uno");
	const s = await servidor(t, { "/uno.zip": z.datos });
	const base = { id: "prueba", carpetaDelZip: "adentro", destino: join(c, "pieza"), cache: join(c, "cache") };
	const mala = await bajarZip({ ...base, url: `${s.base}/uno.zip`, sha256: "0".repeat(64) });
	assert.equal(mala.ok, false);
	assert.match(mala.mensaje, /huella no coincide/);
	const falta = await bajarZip({ ...base, url: `${s.base}/no-esta.zip`, sha256: z.sha256 });
	assert.equal(falta.ok, false);
	assert.match(falta.mensaje, /no se pudo bajar/);
	assert.deepEqual(restos(c), [], "ni la pieza ni carpetas de trabajo");
	assert.equal((await bajarZip({ ...base, url: `${s.base}/uno.zip`, sha256: z.sha256 })).ok, true);
	await bajarZip({ ...base, url: `${s.base}/uno.zip`, sha256: "1".repeat(64) });
	assert.equal(readFileSync(join(c, "pieza", "programa.txt"), "utf8"), "versión uno");
});

test("una versión nueva reemplaza entera a la anterior", { skip: !enWindows }, async (t) => {
	const c = carpetaDePrueba(t);
	const uno = zipDePrueba(c, "uno", "versión uno");
	const dos = zipDePrueba(c, "dos", "versión dos");
	const s = await servidor(t, { "/uno.zip": uno.datos, "/dos.zip": dos.datos });
	const base = { id: "prueba", carpetaDelZip: "adentro", destino: join(c, "pieza"), cache: join(c, "cache") };
	await bajarZip({ ...base, url: `${s.base}/uno.zip`, sha256: uno.sha256 });
	writeFileSync(join(c, "pieza", "sobra.txt"), "de la versión uno");
	const r = await bajarZip({ ...base, url: `${s.base}/dos.zip`, sha256: dos.sha256 });
	assert.equal(r.ok, true, r.mensaje);
	assert.equal(readFileSync(join(c, "pieza", "programa.txt"), "utf8"), "versión dos");
	assert.equal(existsSync(join(c, "pieza", "sobra.txt")), false);
	assert.deepEqual(restos(c), ["pieza"]);
});

test("en una ruta con tilde (como C:\\Users\\José) la versión vieja, el zip y las carpetas de trabajo se borran", { skip: !enWindows }, async (t) => {
	const c = join(carpetaDePrueba(t), "José Peña");
	mkdirSync(c);
	const uno = zipDePrueba(c, "uno", "versión uno");
	const dos = zipDePrueba(c, "dos", "versión dos");
	const s = await servidor(t, { "/uno.zip": uno.datos, "/dos.zip": dos.datos });
	const base = { id: "prueba", carpetaDelZip: "adentro", destino: join(c, "pieza"), cache: join(c, "cache") };
	await bajarZip({ ...base, url: `${s.base}/uno.zip`, sha256: uno.sha256 });
	assert.equal((await bajarZip({ ...base, url: `${s.base}/dos.zip`, sha256: dos.sha256 })).ok, true);
	assert.equal(readFileSync(join(c, "pieza", "programa.txt"), "utf8"), "versión dos");
	assert.deepEqual(restos(c), ["pieza"], "sin .viejo- ni .armando-");
	assert.deepEqual(readdirSync(join(c, "cache")), [], "sin el zip");
});

test("un candado se instala con npm ci sin heredar NODE_OPTIONS ni la configuración de npm, y la segunda vez ya está", { skip: !enWindows }, (t) => {
	const c = carpetaDePrueba(t);
	const candado = join(c, "candado");
	mkdirSync(candado);
	writeFileSync(join(candado, "package.json"), JSON.stringify({ name: "prueba-candado", private: true }));
	writeFileSync(join(candado, "package-lock.json"), JSON.stringify({ name: "prueba-candado", lockfileVersion: 3, requires: true, packages: { "": { name: "prueba-candado" } } }));
	const npm = join(dirname(process.execPath), "node_modules", "npm", "bin", "npm-cli.js");
	const env = { ...process.env, NODE_OPTIONS: `--require=${join(c, "no-existe.js")}`, npm_config_registry: "http://127.0.0.1:9", npm_config_offline: "false" };
	const pieza = { id: "candado", candado, destino: join(c, "pieza"), node: process.execPath, npm, cache: join(c, "cache"), env };
	const r = instalarCandado(pieza);
	assert.equal(r.ok, true, r.mensaje);
	assert.ok(existsSync(join(c, "pieza", "package-lock.json")));
	assert.equal(JSON.parse(readFileSync(join(c, "pieza", ".nzc-pieza"), "utf8")).id, "candado");
	assert.match(instalarCandado(pieza).mensaje, /ya está/);
	assert.deepEqual(restos(c).sort(), ["candado", "pieza"]);
});

test("los candados que se instalan: los del núcleo siempre y los de un extra solo si se eligió", () => {
	const { bajadas } = JSON.parse(readFileSync(join(RAIZ, "config", "instalacion", "bajadas.json"), "utf8"));
	const ids = (extras) => piezasConCandado(bajadas, extras).map((b) => b.id);
	assert.deepEqual(ids([]), ["pi", "web"]);
	assert.deepEqual(ids(["claude", "revision", "navegador", "dictado"]), ["pi", "web", "claude", "revision", "navegador"]);
	assert.deepEqual(ids(["revision"]), ["pi", "web", "revision"]);
});

test("sin el Windows Terminal de la persona se bajan el portátil y su letra, cada uno con su huella y su carpeta", () => {
	const { bajadas } = JSON.parse(readFileSync(join(RAIZ, "config", "instalacion", "bajadas.json"), "utf8"));
	assert.deepEqual(piezasDeLaTerminal(bajadas, false), []);
	const piezas = piezasDeLaTerminal(bajadas, true);
	assert.deepEqual(piezas.map((b) => b.id), ["terminal", "letra"]);
	for (const b of piezas) {
		assert.match(b.url, /^https:\/\/github\.com\//, b.id);
		assert.match(b.sha256, /^[0-9a-f]{64}$/, b.id);
		assert.ok(b.carpetaDelZip, b.id);
	}
	assert.notEqual(piezas[0].destino, piezas[1].destino, "cada pieza en su carpeta: una no reemplaza a la otra");
});

test("un candado que falta se dice, sin crear nada", (t) => {
	const c = carpetaDePrueba(t);
	const r = instalarCandado({ id: "x", candado: join(c, "no-esta"), destino: join(c, "pieza"), node: process.execPath, npm: "npm-cli.js", cache: join(c, "cache") });
	assert.equal(r.ok, false);
	assert.match(r.mensaje, /falta su candado/);
	assert.equal(existsSync(join(c, "pieza")), false);
});

function conProgramas(codigo) {
	return new Promise((listo) => {
		const p = spawn(POWERSHELL, ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-Command", `[Console]::OutputEncoding = [Text.UTF8Encoding]::new($false); $ErrorActionPreference = 'Stop'; . '${PROGRAMAS.replaceAll("'", "''")}'; ${codigo}`]);
		let salida = "";
		let errores = "";
		p.stdout.on("data", (d) => { salida += d; });
		p.stderr.on("data", (d) => { errores += d; });
		p.on("close", (status) => listo({ status, stdout: salida, stderr: errores }));
	});
}
const ps = (texto) => `'${texto.replaceAll("'", "''")}'`;

test("la carpeta de nzc-shell: nueva o vacía se marca; con otras cosas sin marca, un enlace o un archivo, no se usa", { skip: !enWindows }, async (t) => {
	const c = carpetaDePrueba(t);
	const probar = async (ruta) => (await conProgramas(`Probar-Carpeta ${ps(ruta)}`)).stdout.trim();
	assert.equal(await probar(join(c, "nueva")), "");
	assert.ok(existsSync(join(c, "nueva", ".nzc-shell")), "queda con su marca");
	assert.equal(await probar(join(c, "nueva")), "", "con su marca, se vuelve a usar");
	mkdirSync(join(c, "vacia"));
	assert.equal(await probar(join(c, "vacia")), "");
	mkdirSync(join(c, "ajena"));
	writeFileSync(join(c, "ajena", "algo.txt"), "de la persona");
	assert.match(await probar(join(c, "ajena")), /no es de nzc-shell/);
	assert.deepEqual(readdirSync(join(c, "ajena")), ["algo.txt"], "no se tocó");
	execFileSync(join(SISTEMA, "cmd.exe"), ["/c", "mklink", "/J", join(c, "enlace"), join(c, "nueva")], { stdio: "ignore" });
	assert.match(await probar(join(c, "enlace")), /enlace/);
	writeFileSync(join(c, "archivo"), "x");
	assert.match(await probar(join(c, "archivo")), /no es una carpeta/);
});

test("la firma: acepta un programa firmado por quien se espera y rechaza otro firmante o un archivo sin firma", { skip: !enWindows }, async (t) => {
	const c = carpetaDePrueba(t);
	const firmado = POWERSHELL;
	writeFileSync(join(c, "sin-firma.exe"), "MZ");
	const r = await conProgramas(`Probar-Firma ${ps(firmado)} 'Microsoft Windows'; Probar-Firma ${ps(firmado)} 'Google LLC'; Probar-Firma ${ps(join(c, "sin-firma.exe"))} 'Google LLC'`);
	assert.deepEqual(r.stdout.trim().split(/\r?\n/), ["True", "False", "False"], r.stderr);
});

test("Node.js: se baja con su huella, se descomprime en su carpeta y la segunda vez ya está; con otra huella no queda nada", { skip: !enWindows }, async (t) => {
	const c = carpetaDePrueba(t);
	const z = zipDePrueba(c, "node", "node de prueba");
	const s = await servidor(t, { "/node.zip": z.datos });
	const instalar = (sha256) => conProgramas(`(Instalar-Zip -Id 'node' -Url ${ps(`${s.base}/node.zip`)} -Sha256 '${sha256}' -CarpetaDelZip 'adentro' -Destino ${ps(join(c, "node"))} -Cache ${ps(join(c, "cache"))}).Mensaje`);
	const mala = await instalar("0".repeat(64));
	assert.match(mala.stdout, /huella no coincide/, mala.stderr);
	assert.deepEqual(restos(c), []);
	const r = await instalar(z.sha256);
	assert.match(r.stdout, /instalado/, r.stderr);
	assert.equal(readFileSync(join(c, "node", "programa.txt"), "utf8"), "node de prueba");
	assert.match((await instalar(z.sha256)).stdout, /ya está/);
	assert.equal(s.pedidos.length, 2, "la tercera vez no se bajó");
	assert.deepEqual(restos(c), ["node"]);
});

test("las piezas de Node y de PowerShell usan la misma ficha", { skip: !enWindows }, async (t) => {
	const c = carpetaDePrueba(t);
	const z = zipDePrueba(c, "node", "node de prueba");
	const s = await servidor(t, { "/node.zip": z.datos });
	await bajarZip({ id: "node", url: `${s.base}/node.zip`, sha256: z.sha256, carpetaDelZip: "adentro", destino: join(c, "node"), cache: join(c, "cache") });
	const r = await conProgramas(`(Instalar-Zip -Id 'node' -Url ${ps(`${s.base}/node.zip`)} -Sha256 '${z.sha256}' -CarpetaDelZip 'adentro' -Destino ${ps(join(c, "node"))} -Cache ${ps(join(c, "cache"))}).Mensaje`);
	assert.match(r.stdout, /ya está/, r.stderr);
	assert.equal(s.pedidos.length, 1);
});
