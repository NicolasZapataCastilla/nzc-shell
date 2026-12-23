import "./sin-instalacion-aislada.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { desinstalar, MARCA, ordenDesinstalar, planDeDesinstalar, programarBorrado, TEXTO_DE_LA_MARCA, textoDelPlan } from "../config/instalacion/desinstalar.mjs";
import { anotar, ARCHIVO, leerRecibo, quitarEntrada } from "../config/instalacion/recibo.mjs";
import { borrarCarpeta } from "./borrar-carpeta.mjs";

const RAIZ = fileURLToPath(new URL("..", import.meta.url));
const enWindows = process.platform === "win32";
const SIN_PROCESOS = () => [];
const esperar = (ms) => new Promise((listo) => setTimeout(listo, ms));

function carpetaDePrueba(t) {
	const c = mkdtempSync(join(tmpdir(), "nzc-desinstalar-"));
	t.after(() => borrarCarpeta(c, { reintentos: 10 }));
	return c;
}

function instalacion(t) {
	const c = carpetaDePrueba(t);
	const carpeta = join(c, "nzc José");
	mkdirSync(join(carpeta, "bin"), { recursive: true });
	writeFileSync(join(carpeta, MARCA), TEXTO_DE_LA_MARCA);
	writeFileSync(join(carpeta, "bin", "nzc.cmd"), "@echo off\r\n");
	for (const v of ["0.10.0", "0.11.0"]) {
		mkdirSync(join(carpeta, "versiones", v, "node"), { recursive: true });
		writeFileSync(join(carpeta, "versiones", v, "node", "node.exe"), "");
	}
	writeFileSync(join(carpeta, "actual.txt"), "0.11.0\n");
	writeFileSync(join(carpeta, "anterior.txt"), "0.10.0\n");
	mkdirSync(join(carpeta, "cache"));
	const fragmento = join(c, "Fragments", "OrganizacionAgentica");
	mkdirSync(fragmento, { recursive: true });
	writeFileSync(join(fragmento, "organizacion-agentica.json"), "{}\n");
	writeFileSync(join(fragmento, "fondo-ventanas.png"), "png");
	const casa = join(c, "casa de Peña");
	mkdirSync(join(casa, ".organizacion-agentica", "sesiones"), { recursive: true });
	writeFileSync(join(casa, ".organizacion-agentica", "sesiones", "una.jsonl"), "{}\n");
	anotar(carpeta, "path", { entrada: join(carpeta, "bin"), separador: "si" });
	anotar(carpeta, "fragmento", { carpeta: fragmento });
	return { c, carpeta, fragmento, casa, datos: join(casa, ".organizacion-agentica") };
}

function acciones({ path = "quitada", regla = true, fallaPath } = {}) {
	const llamadas = [];
	return {
		llamadas,
		acciones: {
			quitarDelPath: (e) => {
				llamadas.push(["path", e]);
				if (fallaPath) throw new Error(fallaPath);
				return path;
			},
			quitarRegla: (e) => {
				llamadas.push(["regla", e]);
				return regla;
			},
			programarBorrado: (e) => {
				llamadas.push(["programar", e]);
				return 1;
			},
		},
	};
}

test("recibo: anota una entrada por tipo, el fragmento con la huella de cada archivo, y quita la que se deshizo", (t) => {
	const { carpeta, fragmento } = instalacion(t);
	const { entradas } = leerRecibo(carpeta);
	assert.deepEqual(entradas.path, { entrada: join(carpeta, "bin"), separador: "si" });
	assert.equal(entradas.fragmento.carpeta, fragmento);
	assert.deepEqual(Object.keys(entradas.fragmento.archivos).sort(), ["fondo-ventanas.png", "organizacion-agentica.json"]);
	assert.match(entradas.fragmento.archivos["fondo-ventanas.png"], /^[0-9a-f]{64}$/);
	anotar(carpeta, "path", { entrada: "otra", separador: "no" });
	assert.equal(leerRecibo(carpeta).entradas.path.entrada, "otra", "una entrada nueva reemplaza la de su tipo");
	assert.ok(leerRecibo(carpeta).entradas.fragmento, "las de otros tipos quedan");
	assert.throws(() => anotar(carpeta, "registro", {}), /tipo de entrada desconocido/);
	assert.equal(quitarEntrada(carpeta, "path"), true);
	assert.equal(quitarEntrada(carpeta, "path"), false);
	assert.equal(leerRecibo(join(carpeta, "no-esta")).entradas.path, undefined, "sin recibo, vacío");
	writeFileSync(join(carpeta, ARCHIVO), "no es json");
	assert.deepEqual(leerRecibo(carpeta), { schema: 1, entradas: {} }, "un recibo que no se entiende, vacío");
	const cli = spawnSync(process.execPath, [join(RAIZ, "config", "instalacion", "recibo.mjs"), "anotar", carpeta, "chrome"], { encoding: "utf8" });
	assert.equal(cli.status, 0, cli.stdout + cli.stderr);
	assert.deepEqual(leerRecibo(carpeta).entradas.chrome, {});
	const mal = spawnSync(process.execPath, [join(RAIZ, "config", "instalacion", "recibo.mjs"), "anotar", carpeta, "otro"], { encoding: "utf8" });
	assert.equal(mal.status, 1);
	assert.match(mal.stdout, /no se anotó en el recibo/);
});

test("quitar del PATH deja el valor igual byte a byte al de antes de sumar, con y sin separador, y si la persona lo cambió quita solo esa entrada", { skip: !enWindows }, (t) => {
	const ubicacion = String.raw`Software\nzc-prueba-quitar-` + process.pid;
	const enRegistro = `HKCU\\${ubicacion}`;
	t.after(() => spawnSync("reg.exe", ["delete", enRegistro, "/f"], { stdio: "ignore" }));
	const guion = (nombre) => join(RAIZ, "config", "lanzador", nombre);
	const correr = (nombre, ...args) => execFileSync("powershell.exe", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", guion(nombre), ...args, "-Ubicacion", ubicacion], { encoding: "utf8" }).trim();
	const poner = (valor, tipo = "REG_EXPAND_SZ") => execFileSync("reg.exe", ["add", enRegistro, "/v", "Path", "/t", tipo, "/d", valor, "/f"], { stdio: "ignore" });
	const leer = () => {
		const salida = execFileSync("powershell.exe", ["-NoProfile", "-Command", `[Console]::OutputEncoding = [Text.UTF8Encoding]::new($false); $k = Get-Item 'HKCU:\\${ubicacion}'; @{ tipo = "$($k.GetValueKind('Path'))"; valor = $k.GetValue('Path', '', 'DoNotExpandEnvironmentNames') } | ConvertTo-Json -Compress`], { encoding: "utf8" });
		const { tipo, valor } = JSON.parse(salida);
		return { tipo: tipo === "ExpandString" ? "REG_EXPAND_SZ" : "REG_SZ", valor };
	};
	const bin = String.raw`C:\Users\José Peña\AppData\Local\nzc-shell\bin`;
	for (const [antes, tipo] of [
		[String.raw`%USERPROFILE%\herramienta;C:\otra`, "REG_EXPAND_SZ"],
		[String.raw`C:\uno;;C:\dos;`, "REG_EXPAND_SZ"],
		[String.raw`C:\solo`, "REG_SZ"],
	]) {
		poner(antes, tipo);
		const sumada = correr("sumar-al-path.ps1", "-Carpeta", bin);
		assert.equal(sumada, antes.endsWith(";") ? "sumada sin separador" : "sumada");
		assert.ok(leer().valor.endsWith(bin));
		const args = ["-Carpeta", bin, ...(sumada === "sumada sin separador" ? ["-SinSeparador"] : [])];
		assert.equal(correr("quitar-del-path.ps1", ...args), "quitada");
		assert.equal(leer().valor, antes, "igual byte a byte, con sus ;; y su ; final");
		assert.equal(correr("quitar-del-path.ps1", ...args), "no estaba");
	}
	poner(`C:\\uno;${bin.toUpperCase()}\\;%USERPROFILE%\\dos`, "REG_SZ");
	assert.equal(correr("quitar-del-path.ps1", "-Carpeta", bin), "quitada");
	assert.deepEqual(leer(), { tipo: "REG_SZ", valor: String.raw`C:\uno;%USERPROFILE%\dos` });
});

test("desinstalar quita la línea del PATH primero, el perfil que no cambió, la regla y la carpeta; los datos quedan", (t) => {
	const { carpeta, fragmento, casa, datos } = instalacion(t);
	anotar(carpeta, "cortafuegos", { nombre: "Handy sin internet (organizacion agentica)", programa: join(carpeta, "handy", "handy.exe") });
	anotar(carpeta, "chrome", {});
	writeFileSync(join(fragmento, "organizacion-agentica.json"), '{"mio":1}\n');
	const plan = planDeDesinstalar({ carpeta, casa, procesos: SIN_PROCESOS });
	assert.equal(plan.ok, true);
	const texto = textoDelPlan(plan).join("\n");
	assert.ok(texto.includes(`la línea ${join(carpeta, "bin")} del PATH`), texto);
	assert.match(texto, /Google Chrome, que el instalador puso a tu pedido/);
	assert.match(texto, /tus datos de nzc-shell.*por omisión quedan/);
	const { llamadas, acciones: a } = acciones();
	const r = desinstalar({ plan, acciones: a, enUso: join(RAIZ, "no-es-de-la-carpeta") });
	assert.deepEqual(llamadas[0], ["path", { entrada: join(carpeta, "bin"), separador: "si" }], "el PATH, primero");
	assert.deepEqual(llamadas[1][0], "regla");
	assert.equal(llamadas[1][1].programa, join(carpeta, "handy", "handy.exe"));
	assert.equal(existsSync(carpeta), false, "la carpeta, con su marca, ya no está");
	assert.equal(existsSync(join(fragmento, "fondo-ventanas.png")), false, "lo que no cambió se quita");
	assert.equal(readFileSync(join(fragmento, "organizacion-agentica.json"), "utf8"), '{"mio":1}\n', "lo que la persona cambió queda");
	assert.ok(r.quedan.some((q) => q.includes("organizacion-agentica.json") && q.includes("lo cambiaste")), r.quedan.join("\n"));
	assert.ok(existsSync(join(datos, "sesiones", "una.jsonl")), "los datos quedan sin un sí");
	assert.equal(r.programado, false);
});

test("desinstalar deja y nombra lo que no es de la instalación (un archivo suelto, un enlace) y la carpeta queda con eso", (t) => {
	const { c, carpeta, casa } = instalacion(t);
	writeFileSync(join(carpeta, "mio.txt"), "de la persona");
	const ajena = join(c, "ajena");
	mkdirSync(ajena);
	writeFileSync(join(ajena, "importante.txt"), "no se borra");
	symlinkSync(ajena, join(carpeta, "cache-enlazada"), "junction");
	borrarCarpeta(join(carpeta, "cache"));
	symlinkSync(ajena, join(carpeta, "cache"), "junction");
	const plan = planDeDesinstalar({ carpeta, casa, procesos: SIN_PROCESOS });
	assert.ok(plan.quedan.some((q) => q.includes("mio.txt")));
	assert.ok(plan.quedan.some((q) => q.includes("cache-enlazada") && q.includes("es un enlace")));
	const r = desinstalar({ plan, acciones: acciones().acciones, enUso: "" });
	assert.equal(readFileSync(join(ajena, "importante.txt"), "utf8"), "no se borra", "no sigue los enlaces");
	assert.deepEqual(readdirSync(carpeta).sort(), [MARCA, "cache", "cache-enlazada", "mio.txt"].sort());
	assert.ok(r.quedan.some((q) => q.includes(carpeta) && q.includes("queda")));
});

test("sin marca, con otra marca, si es un enlace o si hay programas abiertos desde ella, no se toca nada", (t) => {
	const { c, carpeta, casa } = instalacion(t);
	const antes = readdirSync(carpeta).sort();
	const abiertos = () => [{ pid: 4242, nombre: "memoriam.exe", ruta: join(carpeta, "versiones", "0.11.0", "memoriam.exe") }];
	const p1 = planDeDesinstalar({ carpeta, casa, procesos: abiertos });
	assert.equal(p1.ok, false);
	assert.match(p1.motivo, /memoriam\.exe \(4242\)/);
	const enlace = join(c, "enlace");
	symlinkSync(carpeta, enlace, "junction");
	assert.match(planDeDesinstalar({ carpeta: enlace, casa, procesos: SIN_PROCESOS }).motivo, /es un enlace/);
	writeFileSync(join(carpeta, MARCA), "otra cosa\n");
	assert.match(planDeDesinstalar({ carpeta, casa, procesos: SIN_PROCESOS }).motivo, /no tiene la marca/);
	borrarCarpeta(join(carpeta, MARCA));
	assert.match(planDeDesinstalar({ carpeta, casa, procesos: SIN_PROCESOS }).motivo, /no tiene la marca/);
	assert.match(planDeDesinstalar({ carpeta: join(c, "no-esta"), casa, procesos: SIN_PROCESOS }).motivo, /no hay una instalación/);
	assert.deepEqual(readdirSync(carpeta).sort(), antes.filter((n) => n !== MARCA));
});

test("si la línea del PATH no se puede quitar, no se borra nada más; si ya no estaba, se nombra y sigue", async (t) => {
	const { carpeta, casa } = instalacion(t);
	const antes = readdirSync(carpeta).sort();
	const salida = [];
	const { acciones: falla } = acciones({ fallaPath: "no se pudo quitar del PATH" });
	const codigo = await ordenDesinstalar(["--si"], { carpeta, casa, mostrar: (l) => salida.push(l), procesos: SIN_PROCESOS, acciones: falla, enUso: "" });
	assert.equal(codigo, 1);
	assert.match(salida.join("\n"), /No se desinstaló: no se pudo quitar del PATH\. No se borró nada más\./);
	assert.deepEqual(readdirSync(carpeta).sort(), antes);
	const { acciones: noEstaba } = acciones({ path: "no estaba" });
	const r = desinstalar({ plan: planDeDesinstalar({ carpeta, casa, procesos: SIN_PROCESOS }), acciones: noEstaba, enUso: "" });
	assert.ok(r.quedan.some((q) => q.includes("ya no estaba en tu PATH")));
	assert.equal(existsSync(carpeta), false);
});

test("lo que usa esta ventana (su versión y la carpeta bin) se programa para después; la otra versión se borra ya", (t) => {
	const { carpeta, casa } = instalacion(t);
	const { llamadas, acciones: a } = acciones();
	const enUso = join(carpeta, "versiones", "0.11.0");
	const r = desinstalar({ plan: planDeDesinstalar({ carpeta, casa, procesos: SIN_PROCESOS }), acciones: a, enUso, pids: [11, 22] });
	assert.equal(r.programado, true);
	const programar = llamadas.find((l) => l[0] === "programar")[1];
	assert.deepEqual({ ...programar, rutas: [...programar.rutas].sort() }, { rutas: [join(carpeta, "bin"), join(carpeta, "versiones"), enUso].sort(), pids: [11, 22], carpeta });
	assert.equal(existsSync(join(carpeta, "versiones", "0.10.0")), false, "la otra versión, ya");
	assert.equal(existsSync(join(carpeta, "cache")), false);
	assert.ok(existsSync(enUso), "la que corre, después");
});

test("el borrado programado espera a que termine el proceso y después borra lo dado y la carpeta con solo su marca", { skip: !enWindows }, async (t) => {
	const c = carpetaDePrueba(t);
	const carpeta = join(c, "nzc José");
	mkdirSync(join(carpeta, "versiones", "0.11.0"), { recursive: true });
	writeFileSync(join(carpeta, "versiones", "0.11.0", "a.txt"), "a");
	mkdirSync(join(carpeta, "bin"));
	writeFileSync(join(carpeta, MARCA), TEXTO_DE_LA_MARCA);
	const durmiendo = spawn(process.execPath, ["-e", "setTimeout(() => {}, 60000)"], { stdio: "ignore" });
	t.after(() => durmiendo.kill());
	programarBorrado({ rutas: [join(carpeta, "versiones"), join(carpeta, "bin")], pids: [durmiendo.pid], carpeta });
	await esperar(3000);
	assert.ok(existsSync(join(carpeta, "versiones", "0.11.0", "a.txt")), "mientras el proceso sigue, no borra");
	durmiendo.kill();
	for (let i = 0; i < 60 && existsSync(carpeta); i++) await esperar(500);
	assert.equal(existsSync(carpeta), false, "borró lo dado y la carpeta, que quedó solo con su marca");
});

test("nzc desinstalar: --revisar no cambia nada; una opción desconocida sale con 2; con n no se desinstala; los datos, solo con un sí aparte o --con-datos", async (t) => {
	const { carpeta, casa, datos } = instalacion(t);
	const antes = readdirSync(carpeta).sort();
	const correr = async (opciones, respuestas = []) => {
		const salida = [];
		const preguntas = [];
		const { acciones: a } = acciones();
		const codigo = await ordenDesinstalar(opciones, {
			carpeta,
			casa,
			mostrar: (l) => salida.push(l),
			preguntar: async (p) => {
				preguntas.push(p);
				return respuestas.shift() ?? "";
			},
			procesos: SIN_PROCESOS,
			acciones: a,
			enUso: "",
		});
		return { codigo, salida: salida.join("\n"), preguntas };
	};
	const revisar = await correr(["--revisar"]);
	assert.equal(revisar.codigo, 0);
	assert.match(revisar.salida, /Modo revisión: no se cambió nada\./);
	assert.equal(revisar.preguntas.length, 0);
	assert.deepEqual(readdirSync(carpeta).sort(), antes);
	assert.equal((await correr(["--borrar-todo"])).codigo, 2);
	const no = await correr([], ["n"]);
	assert.match(no.salida, /No se desinstaló nada\./);
	assert.deepEqual(readdirSync(carpeta).sort(), antes);
	const sinRespuesta = await correr([], [""]);
	assert.match(sinRespuesta.salida, /No se desinstaló nada\./, "sin respuesta, no");
	const si = await correr([], ["s", ""]);
	assert.equal(si.codigo, 0);
	assert.equal(si.preguntas.length, 2, "los datos se preguntan aparte");
	assert.equal(existsSync(carpeta), false);
	assert.ok(existsSync(datos), "sin un sí a los datos, quedan");
	assert.match(si.salida, /nzc-shell quedó desinstalado/);
	const otra = instalacion(t);
	const salida = [];
	const codigo = await ordenDesinstalar(["--si", "--con-datos"], { carpeta: otra.carpeta, casa: otra.casa, mostrar: (l) => salida.push(l), preguntar: async () => assert.fail("no pregunta"), procesos: SIN_PROCESOS, acciones: acciones().acciones, enUso: "" });
	assert.equal(codigo, 0);
	assert.equal(existsSync(otra.datos), false);
	assert.equal(existsSync(otra.carpeta), false);
});

test("la orden nzc desinstalar llega desde el lanzador: --revisar muestra el plan y sale con 0; una opción desconocida, con 2", (t) => {
	const { carpeta, casa } = instalacion(t);
	const antes = readdirSync(carpeta).sort();
	const nzc = (...a) => spawnSync(process.execPath, [join(RAIZ, "config", "lanzador", "nzc.mjs"), "desinstalar", ...a], { encoding: "utf8", env: { ...process.env, NZC_SHELL_CARPETA: carpeta, USERPROFILE: casa }, timeout: 120000 });
	const r = nzc("--revisar");
	assert.equal(r.status, 0, r.stdout + r.stderr);
	assert.match(r.stdout, /Desinstalar nzc-shell/);
	assert.match(r.stdout, /Modo revisión: no se cambió nada\./);
	assert.ok(r.stdout.includes(join(casa, ".organizacion-agentica")), "los datos, de la casa de la persona");
	assert.equal(nzc("--todo").status, 2);
	assert.deepEqual(readdirSync(carpeta).sort(), antes);
});

test("un recibo con un nombre que sale de la carpeta del fragmento no borra nada fuera de ella", (t) => {
	const { c, carpeta, fragmento, casa } = instalacion(t);
	const fuera = join(c, "Fragments", "fuera.txt");
	writeFileSync(fuera, "de la persona");
	const recibo = leerRecibo(carpeta);
	recibo.entradas.fragmento.archivos[join("..", "fuera.txt")] = recibo.entradas.fragmento.archivos["fondo-ventanas.png"];
	writeFileSync(fuera, readFileSync(join(fragmento, "fondo-ventanas.png")));
	writeFileSync(join(carpeta, ARCHIVO), JSON.stringify(recibo));
	desinstalar({ plan: planDeDesinstalar({ carpeta, casa, procesos: SIN_PROCESOS }), acciones: acciones().acciones, enUso: "" });
	assert.ok(existsSync(fuera), "lo de fuera queda, aunque su huella coincida");
	assert.equal(existsSync(join(fragmento, "fondo-ventanas.png")), false);
});
