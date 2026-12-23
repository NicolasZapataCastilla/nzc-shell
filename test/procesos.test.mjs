import test from "node:test";
import { borrar } from "../lib/borrar.ts";
import { borrarCarpeta } from "./borrar-carpeta.mjs";
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { closeSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";
import { abrirSalida, duracion, duracionCorta, puertoEn, puertosDelSistema, ubicar } from "../lib/procesos.ts";

process.env.PSModuleAnalysisCachePath = join(tmpdir(), "nzc-powershell-cache");

const LIB = pathToFileURL(join(import.meta.dirname, "..", "lib", "procesos.ts")).href;
const VIGIA = join(import.meta.dirname, "..", "lib", "vigia-procesos.mjs");
const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
const vivo = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };

function dormilon() {
  const p = spawn(process.execPath, ["-e", "setInterval(() => {}, 1000)"], { detached: true, stdio: "ignore", windowsHide: true });
  p.unref();
  return p;
}

function conCasa(casa, codigo, env = process.env) {
  const guion = `const L = await import(${JSON.stringify(LIB)}); ${codigo}`;
  return execFileSync(process.execPath, ["--input-type=module", "-e", guion], { env: { ...env, USERPROFILE: casa, HOME: casa }, encoding: "utf8" }).trim();
}

function sinPowershell() {
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => k.toLowerCase() !== "path"));
  return { ...env, Path: dirname(process.execPath) };
}

const anotar = (casa, p) => conCasa(casa, `L.guardarProceso(${JSON.stringify(p)})`);

test("ubicar: proyecto y parte sin número, también desde una rama; fuera de proyectos, la carpeta", () => {
  const raiz = "E:\\Proyectos";
  assert.deepEqual(ubicar("E:\\Proyectos\\26_11_N01 Ejemplo\\2 Documentos", raiz), { grupo: "26_11_N01 Ejemplo", parte: "Documentos" });
  assert.deepEqual(ubicar("E:\\Proyectos\\26_11_N01 Ejemplo\\3 Anexos\\worktrees\\Precios", raiz), { grupo: "26_11_N01 Ejemplo", parte: "Anexos" });
  assert.deepEqual(ubicar("E:\\Proyectos\\26_11_N01 Ejemplo", raiz), { grupo: "26_11_N01 Ejemplo", parte: undefined });
  assert.deepEqual(ubicar("E:\\organizacion-agentica\\paquete", raiz), { grupo: "paquete" });
});

test("puerto: el primero de la salida, aunque venga con colores; sin puerto, nada", () => {
  const carpeta = mkdtempSync(join(tmpdir(), "puerto-"));
  try {
    const a = join(carpeta, "a.log");
    writeFileSync(a, "VITE v6 ready\n  ➜  Local:   http://localhost:\x1b[1m5173\x1b[22m/\n  ➜  Network: use --host\n");
    assert.equal(puertoEn(a), 5173);
    const b = join(carpeta, "b.log");
    writeFileSync(b, "compilando...\nlisto\n");
    assert.equal(puertoEn(b), undefined);
    assert.equal(puertoEn(join(carpeta, "no-existe.log")), undefined);
  } finally { borrar(carpeta, { carpeta: true }); }
});

test("duración en palabras cortas; en pantalla, de minuto en minuto", () => {
  assert.equal(duracion(40_000), "40 s");
  assert.equal(duracion(12 * 60_000), "12 min");
  assert.equal(duracion(65 * 60_000), "1 h 5 min");
  assert.equal(duracionCorta(40_000), "<1 min");
  assert.equal(duracionCorta(119_000), "1 min");
  assert.equal(duracionCorta(65 * 60_000), "1 h 5 min");
});

test("puerto por el sistema: el que escucha un hijo del proceso, aunque la salida no lo diga", { skip: process.platform !== "win32" }, async () => {
  const bash = "C:\\Program Files\\Git\\bin\\bash.exe";
  const p = spawn(existsSync(bash) ? bash : "bash", ["-c", `node -e "require('http').createServer((q,s)=>s.end('ok')).listen(4398,()=>console.log('escuchando en 4398'))"`], { detached: true, stdio: "ignore", windowsHide: true });
  try {
    await esperar(2500);
    const puertos = await puertosDelSistema([p.pid, 999999]);
    assert.equal(puertos.get(p.pid), 4398);
    assert.equal(puertos.has(999999), false);
  } finally {
    try {
      execFileSync("taskkill", ["/PID", String(p.pid), "/T", "/F"], { stdio: "ignore" });
    } catch {  }
  }
});

const GIT_BASH = "C:/Program Files/Git/bin/bash.exe";
test("la salida de un comando de Git Bash llega a su archivo (los programas de MSYS no escriben en uno abierto para agregar)", { skip: process.platform !== "win32" || !existsSync(GIT_BASH) }, async () => {
  const carpeta = mkdtempSync(join(tmpdir(), "salida-"));
  try {
    const archivo = join(carpeta, "reloj.log");
    const fd = abrirSalida(archivo);
    const p = spawn(GIT_BASH, ["-c", "echo hola; date +%T"], { detached: true, stdio: ["ignore", fd, fd], windowsHide: true });
    closeSync(fd);
    await new Promise((r) => p.on("exit", r));
    assert.match(readFileSync(archivo, "utf8"), /^hola\r?\n\d\d:\d\d:\d\d/);
  } finally { borrar(carpeta, { carpeta: true }); }
});

test("puerto por el sistema: un proceso que ya no existe no hereda el puerto de un hijo que quedó huérfano", { skip: process.platform !== "win32" }, async () => {
  const lanzar = `const h = require("child_process").spawn(process.execPath, ["-e", "require('http').createServer((q,s)=>s.end('ok')).listen(4397)"], { detached: true, stdio: "ignore", windowsHide: true }); h.unref(); console.log(h.pid);`;
  const padre = spawn(process.execPath, ["-e", lanzar], { stdio: ["ignore", "pipe", "ignore"], windowsHide: true });
  let salida = "";
  padre.stdout.on("data", (d) => (salida += d));
  await new Promise((r) => padre.on("exit", r));
  const hijo = Number(salida.trim());
  try {
    await esperar(2500);
    const deUnHijo = await puertosDelSistema([hijo]);
    assert.equal(deUnHijo.get(hijo), 4397, "el servidor sí escucha");
    const puertos = await puertosDelSistema([padre.pid]);
    assert.equal(puertos.has(padre.pid), false);
  } finally {
    try { process.kill(hijo); } catch {  }
  }
});

test("la lista es de todo nzc-shell: se anota, se lee desde otro proceso y se detiene", async () => {
  const casa = mkdtempSync(join(tmpdir(), "casa-"));
  const hijo = dormilon();
  try {
    anotar(casa, { id: 1, pid: hijo.pid, dueno: 1, nombre: "servidor", comando: "npm run dev", carpeta: "x", grupo: "Proyecto A", parte: "Documentos", archivo: join(casa, "no.log"), inicio: Date.now() });
    const leido = JSON.parse(conCasa(casa, "console.log(JSON.stringify(L.leerProcesos()))"));
    assert.equal(leido.length, 1);
    assert.equal(leido[0].fin, undefined);
    assert.equal(conCasa(casa, "console.log(L.nuevoId())"), "2");
    conCasa(casa, "L.detenerProcesos(L.leerProcesos())");
    const hasta = Date.now() + 5000;
    while (vivo(hijo.pid) && Date.now() < hasta) await esperar(50);
    assert.equal(vivo(hijo.pid), false, "el proceso debía detenerse");
    const despues = JSON.parse(conCasa(casa, "console.log(JSON.stringify(L.leerProcesos()))"));
    assert.notEqual(despues[0].fin, undefined);
    assert.equal(despues[0].detenido, true, "queda marcado como detenido, no como terminado solo");
  } finally {
    try { process.kill(hijo.pid); } catch {  }
    borrar(casa, { carpeta: true });
  }
});

test("no detiene un número de Windows que ya es de otro proceso (hora de inicio distinta)", async () => {
  const casa = mkdtempSync(join(tmpdir(), "casa-"));
  const hijo = dormilon();
  try {
    anotar(casa, { id: 1, pid: hijo.pid, dueno: 1, nombre: "viejo", comando: "x", carpeta: "x", grupo: "g", archivo: join(casa, "no.log"), inicio: Date.now() - 3_600_000 });
    conCasa(casa, "L.detenerProcesos(L.leerProcesos())");
    await esperar(500);
    assert.equal(vivo(hijo.pid), true, "no debía tocar un proceso que no es el anotado");
  } finally {
    try { process.kill(hijo.pid); } catch {  }
    borrar(casa, { carpeta: true });
  }
});

test("si Windows no contesta quién es quién, no corta a ciegas: el proceso sigue anotado como corriendo y se avisa", { skip: process.platform !== "win32" }, async () => {
  const casa = mkdtempSync(join(tmpdir(), "casa-"));
  const hijo = dormilon();
  try {
    anotar(casa, { id: 1, pid: hijo.pid, dueno: 1, nombre: "servidor", comando: "npm run dev", carpeta: "x", grupo: "g", archivo: join(casa, "no.log"), inicio: Date.now() });
    const sinDetener = JSON.parse(conCasa(casa, "console.log(JSON.stringify(L.detenerProcesos(L.leerProcesos()).map((p) => p.id)))", sinPowershell()));
    assert.deepEqual(sinDetener, [1], "devuelve el que no pudo detener");
    await esperar(500);
    assert.equal(vivo(hijo.pid), true, "no lo cortó a ciegas");
    const despues = JSON.parse(conCasa(casa, "console.log(JSON.stringify(L.leerProcesos()))"));
    assert.equal(despues[0].fin, undefined, "no lo marca detenido");
    assert.equal(despues[0].detenido, undefined);
    conCasa(casa, "L.cerrarTodos()", sinPowershell());
    assert.equal(JSON.parse(conCasa(casa, "console.log(JSON.stringify(L.leerProcesos()))")).length, 1, "cerrarTodos lo deja en la lista para la próxima vez");
    conCasa(casa, "L.cerrarTodos()");
    const hasta = Date.now() + 5000;
    while (vivo(hijo.pid) && Date.now() < hasta) await esperar(50);
    assert.equal(vivo(hijo.pid), false, "con respuesta, se detiene");
    assert.equal(JSON.parse(conCasa(casa, "console.log(JSON.stringify(L.leerProcesos()))")).length, 0);
  } finally {
    try { process.kill(hijo.pid); } catch {  }
    borrar(casa, { carpeta: true });
  }
});

test("otras pestañas: cuenta solo las que siguen abiertas", () => {
  const casa = mkdtempSync(join(tmpdir(), "casa-"));
  const hijo = dormilon();
  try {
    const sesiones = join(casa, ".organizacion-agentica", "sesiones");
    mkdirSync(sesiones, { recursive: true });
    writeFileSync(join(sesiones, "999999.json"), JSON.stringify({ pid: 999999 }));
    assert.equal(conCasa(casa, "console.log(L.hayOtrasPestanas())"), "false");
    writeFileSync(join(sesiones, `${hijo.pid}.json`), JSON.stringify({ pid: hijo.pid }));
    assert.equal(conCasa(casa, "console.log(L.hayOtrasPestanas())"), "true");
  } finally {
    try { process.kill(hijo.pid); } catch {  }
    borrar(casa, { carpeta: true });
  }
});

test("el vigía detiene y borra todo cuando no queda ninguna pestaña, y termina", { timeout: 40_000 }, async () => {
  const casa = mkdtempSync(join(tmpdir(), "casa-"));
  const hijo = dormilon();
  try {
    anotar(casa, { id: 1, pid: hijo.pid, dueno: 1, nombre: "servidor", comando: "x", carpeta: "x", grupo: "g", archivo: join(casa, "no.log"), inicio: Date.now() });
    const vigia = spawn(process.execPath, [VIGIA], { env: { ...process.env, USERPROFILE: casa, HOME: casa }, stdio: "ignore", windowsHide: true });
    const termino = new Promise((r) => vigia.on("exit", r));
    await Promise.race([termino, esperar(25_000)]);
    assert.equal(vivo(hijo.pid), false, "el vigía debía detener el proceso");
    const carpeta = join(casa, ".organizacion-agentica", "procesos");
    assert.deepEqual(readdirSync(carpeta).filter((n) => n.endsWith(".json")), []);
    assert.equal(existsSync(join(carpeta, "vigia.pid")), false);
  } finally {
    try { process.kill(hijo.pid); } catch {  }
    borrar(casa, { carpeta: true });
  }
});

test("el vigía, si Windows no contesta quién es quién, no corta ni borra la lista: lo intenta en la próxima vuelta", { timeout: 40_000, skip: process.platform !== "win32" }, async () => {
  const casa = mkdtempSync(join(tmpdir(), "casa-"));
  const hijo = dormilon();
  let vigia;
  try {
    anotar(casa, { id: 1, pid: hijo.pid, dueno: 1, nombre: "servidor", comando: "x", carpeta: "x", grupo: "g", archivo: join(casa, "no.log"), inicio: Date.now() });
    vigia = spawn(process.execPath, [VIGIA], { env: { ...sinPowershell(), USERPROFILE: casa, HOME: casa }, stdio: "ignore", windowsHide: true });
    await esperar(12_000);
    assert.equal(vivo(hijo.pid), true, "no lo cortó a ciegas");
    assert.equal(vigia.exitCode, null, "el vigía sigue, para intentarlo de nuevo");
    const carpeta = join(casa, ".organizacion-agentica", "procesos");
    assert.deepEqual(readdirSync(carpeta).filter((n) => n.endsWith(".json")), ["1.json"], "la lista sigue");
  } finally {
    for (const p of [hijo, vigia]) try { if (p) process.kill(p.pid); } catch {  }
    borrarCarpeta(casa, { reintentos: 5, espera: 300 });
  }
});

test("el vigía no toca nada mientras haya una pestaña abierta", { timeout: 40_000 }, async () => {
  const casa = mkdtempSync(join(tmpdir(), "casa-"));
  const hijo = dormilon();
  const pestana = dormilon();
  try {
    const sesiones = join(casa, ".organizacion-agentica", "sesiones");
    mkdirSync(sesiones, { recursive: true });
    writeFileSync(join(sesiones, `${pestana.pid}.json`), JSON.stringify({ pid: pestana.pid }));
    anotar(casa, { id: 1, pid: hijo.pid, dueno: 1, nombre: "servidor", comando: "x", carpeta: "x", grupo: "g", archivo: join(casa, "no.log"), inicio: Date.now() });
    const vigia = spawn(process.execPath, [VIGIA], { env: { ...process.env, USERPROFILE: casa, HOME: casa }, stdio: "ignore", windowsHide: true });
    await esperar(12_000);
    assert.equal(vivo(hijo.pid), true, "con una pestaña abierta el proceso sigue");
    process.kill(pestana.pid);
    await Promise.race([new Promise((r) => vigia.on("exit", r)), esperar(15_000)]);
    assert.equal(vivo(hijo.pid), false);
  } finally {
    for (const p of [hijo, pestana]) try { process.kill(p.pid); } catch {  }
    borrar(casa, { carpeta: true });
  }
});
