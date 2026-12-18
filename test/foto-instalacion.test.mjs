import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { compararFotos, describirDiferencias, elementosPorDefecto, tomarFoto } from "../config/instalacion/foto.mjs";
import { borrarCarpeta } from "./borrar-carpeta.mjs";

const RAIZ = fileURLToPath(new URL("..", import.meta.url));
const FOTO = join(RAIZ, "config", "instalacion", "foto.mjs");
const REG = join(process.env.SystemRoot ?? "C:\\Windows", "System32", "reg.exe");
const enWindows = process.platform === "win32";

function carpetaDePrueba(t) {
	const c = mkdtempSync(join(tmpdir(), "nzc-foto-"));
	t.after(() => borrarCarpeta(c, { reintentos: 5 }));
	return c;
}

function claveDePrueba(t, path) {
	const ruta = `HKCU\\Software\\nzc-prueba-foto-${process.pid}-${Date.now()}`;
	execFileSync(REG, ["add", ruta, "/v", "Path", "/t", "REG_EXPAND_SZ", "/d", path, "/f"], { stdio: "ignore" });
	t.after(() => spawnSync(REG, ["delete", ruta, "/f"], { stdio: "ignore" }));
	return ruta;
}

test("dos fotos seguidas de lo mismo salen iguales", { skip: !enWindows }, async (t) => {
	const c = carpetaDePrueba(t);
	writeFileSync(join(c, "a.txt"), "uno");
	mkdirSync(join(c, "sub"));
	writeFileSync(join(c, "sub", "b.txt"), "dos");
	const registro = claveDePrueba(t, "C:\\uno;C:\\dos");
	const elementos = [
		{ nombre: "archivo", tipo: "archivo", ruta: join(c, "a.txt") },
		{ nombre: "carpeta", tipo: "carpeta", ruta: c },
		{ nombre: "nombres", tipo: "nombres", ruta: c },
		{ nombre: "registro", tipo: "registro", ruta: registro },
		{ nombre: "subclaves", tipo: "subclaves", ruta: "HKCU\\Software" },
	];
	assert.deepEqual(compararFotos(await tomarFoto(elementos), await tomarFoto(elementos)), []);
});

test("nota un cambio en el PATH de una clave de registro", { skip: !enWindows }, async (t) => {
	const registro = claveDePrueba(t, "C:\\uno");
	const elementos = [{ nombre: "PATH de prueba", tipo: "registro", ruta: registro }];
	const antes = await tomarFoto(elementos);
	execFileSync(REG, ["add", registro, "/v", "Path", "/t", "REG_EXPAND_SZ", "/d", "C:\\uno;C:\\nzc\\bin", "/f"], { stdio: "ignore" });
	const diferencias = compararFotos(antes, await tomarFoto(elementos));
	assert.equal(diferencias.length, 1);
	assert.equal(diferencias[0].nombre, "PATH de prueba");
	assert.match(describirDiferencias(diferencias), /PATH de prueba/);
	assert.match(describirDiferencias(diferencias), /entró «C:\\nzc\\bin»/);
	assert.doesNotMatch(describirDiferencias(diferencias), /«C:\\uno»/, "en un PATH dice solo lo que entró y salió");
});

test("guarda los valores del registro sin expandir sus variables", { skip: !enWindows }, async (t) => {
	const registro = claveDePrueba(t, "%USERPROFILE%\\bin");
	const foto = await tomarFoto([{ nombre: "r", tipo: "registro", ruta: registro }]);
	assert.equal(foto.r.Path.valor, "%USERPROFILE%\\bin");
	assert.equal(foto.r.Path.tipo, "REG_EXPAND_SZ");
});

test("una clave, un archivo o una carpeta que no existen quedan como «no existe», y aparecer cuenta como cambio", async (t) => {
	const c = carpetaDePrueba(t);
	const elementos = [
		{ nombre: "archivo", tipo: "archivo", ruta: join(c, "no.txt") },
		{ nombre: "carpeta", tipo: "nombres", ruta: join(c, "nada") },
		...(enWindows ? [{ nombre: "clave", tipo: "registro", ruta: `HKCU\\Software\\nzc-no-existe-${process.pid}` }] : []),
	];
	const antes = await tomarFoto(elementos);
	for (const e of elementos) assert.equal(antes[e.nombre], null, e.nombre);
	writeFileSync(join(c, "no.txt"), "ahora sí");
	assert.deepEqual(
		compararFotos(antes, await tomarFoto(elementos)).map((d) => d.nombre),
		["archivo"],
	);
});

test("nota un archivo nuevo dentro de una carpeta y un cambio en un archivo de una subcarpeta", async (t) => {
	const c = carpetaDePrueba(t);
	mkdirSync(join(c, "sub"));
	writeFileSync(join(c, "sub", "b.txt"), "dos");
	const elementos = [
		{ nombre: "carpeta", tipo: "carpeta", ruta: c },
		{ nombre: "nombres", tipo: "nombres", ruta: c },
	];
	const antes = await tomarFoto(elementos);
	writeFileSync(join(c, "sub", "b.txt"), "tres");
	writeFileSync(join(c, "nuevo.txt"), "x");
	assert.deepEqual(
		compararFotos(antes, await tomarFoto(elementos)).map((d) => d.nombre),
		["carpeta", "nombres"],
	);
});

test("la foto por defecto cubre el PATH, el registro de programas y letras, Git, npm, Claude Code, Pi y Windows Terminal", () => {
	const elementos = elementosPorDefecto({ env: { USERPROFILE: "C:\\Users\\P", LOCALAPPDATA: "C:\\Users\\P\\AppData\\Local", APPDATA: "C:\\Users\\P\\AppData\\Roaming" }, casa: "C:\\Users\\P" });
	const lugares = elementos.map((e) => e.ruta);
	for (const esperado of [
		"HKCU\\Environment",
		"HKLM\\SYSTEM\\CurrentControlSet\\Control\\Session Manager\\Environment",
		"HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall",
		"HKLM\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall",
		"HKCU\\Software\\Microsoft\\Windows NT\\CurrentVersion\\Fonts",
		join("C:\\Users\\P", ".gitconfig"),
		join("C:\\Users\\P", ".npmrc"),
		join("C:\\Users\\P\\AppData\\Roaming", "npm", "node_modules"),
		join("C:\\Users\\P", ".claude", "settings.json"),
		join("C:\\Users\\P", ".local", "bin"),
		join("C:\\Users\\P", ".pi", "agent", "settings.json"),
		join("C:\\Users\\P\\AppData\\Local", "Packages", "Microsoft.WindowsTerminal_8wekyb3d8bbwe", "LocalState", "settings.json"),
		join("C:\\Users\\P\\AppData\\Local", "Microsoft", "Windows Terminal", "Fragments"),
	]) {
		assert.ok(lugares.includes(esperado), `falta ${esperado}`);
	}
	assert.equal(new Set(elementos.map((e) => e.nombre)).size, elementos.length, "cada elemento con su nombre");
});

test("la foto por defecto de este equipo sale igual dos veces seguidas", { skip: !enWindows }, async () => {
	const elementos = elementosPorDefecto();
	assert.deepEqual(compararFotos(await tomarFoto(elementos), await tomarFoto(elementos)), []);
});

test("desde la consola: tomar guarda la foto y comparar sale con 0 si es igual y con 1 si cambió", { skip: !enWindows }, (t) => {
	const c = carpetaDePrueba(t);
	const antes = join(c, "antes.json");
	const despues = join(c, "despues.json");
	const tomar = spawnSync(process.execPath, [FOTO, "tomar", antes], { encoding: "utf8" });
	assert.equal(tomar.status, 0, tomar.stderr);
	const igual = spawnSync(process.execPath, [FOTO, "comparar", antes, antes], { encoding: "utf8" });
	assert.equal(igual.status, 0, igual.stderr);
	assert.match(igual.stdout, /igual/i);
	writeFileSync(despues, JSON.stringify({ ...JSON.parse(readFileSync(antes, "utf8")), Prueba: { cambiado: true } }));
	const distinta = spawnSync(process.execPath, [FOTO, "comparar", antes, despues], { encoding: "utf8" });
	assert.equal(distinta.status, 1);
	assert.match(distinta.stdout, /Prueba/);
});

test("lo que no es del tipo esperado o no se puede leer queda dicho en la foto, sin frenar el resto", async (t) => {
	const c = mkdtempSync(join(tmpdir(), "nzc-foto-"));
	const cerrada = join(c, "cerrada");
	const icacls = join(process.env.SystemRoot ?? "C:\\Windows", "System32", "icacls.exe");
	t.after(() => {
		if (enWindows) spawnSync(icacls, [cerrada, "/remove:d", process.env.USERNAME ?? ""], { stdio: "ignore" });
		return borrarCarpeta(c, { reintentos: 5 });
	});
	writeFileSync(join(c, "a.txt"), "uno");
	mkdirSync(cerrada);
	if (enWindows) execFileSync(icacls, [cerrada, "/deny", `${process.env.USERNAME}:(RD)`], { stdio: "ignore" });
	const foto = await tomarFoto([
		...(enWindows ? [{ nombre: "cerrada", tipo: "nombres", ruta: cerrada }] : []),
		{ nombre: "no es carpeta", tipo: "carpeta", ruta: join(c, "a.txt") },
		{ nombre: "no es archivo", tipo: "archivo", ruta: c },
		{ nombre: "archivo", tipo: "archivo", ruta: join(c, "a.txt") },
	]);
	assert.equal(foto["no es carpeta"], "archivo");
	assert.equal(foto["no es archivo"], "no es un archivo");
	assert.match(String(foto.archivo), /^[0-9a-f]{64}$/);
	if (enWindows) assert.match(String(foto.cerrada), /^no se pudo leer: EPERM/);
});
