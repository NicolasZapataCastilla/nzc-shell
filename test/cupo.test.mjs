import test from "node:test";
import { borrar } from "../lib/borrar.ts";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { CUPO_POR_DEFECTO, claveVentana, cuando, estadoDelCupo, leerCupo, primeraVez, textoRitmo, textoVentana } from "../lib/cupo.ts";
import { usoSimulado } from "../lib/cuentas/claude.ts";

delete process.env.OA_SUBAGENTE;

const HORA = 3_600_000;
const DIA = 24 * HORA;
const ahora = new Date(2026, 10, 23, 10, 0).getTime();

test("los umbrales se leen del presupuesto; lo que falta o está mal toma el valor por defecto", () => {
	assert.deepEqual(leerCupo(), CUPO_POR_DEFECTO);
	const dir = mkdtempSync(join(tmpdir(), "cupo-"));
	try {
		writeFileSync(join(dir, "p.json"), JSON.stringify({ cupo: { cincoHoras: { aviso: 99, tope: 90 }, sieteDias: { tope: 150 } } }));
		const c = leerCupo(join(dir, "p.json"));
		assert.deepEqual(c.cincoHoras, { aviso: 90, tope: 90 }, "el aviso nunca queda por encima del tope");
		assert.equal(c.sieteDias.tope, 90, "un porcentaje fuera de 0 a 100 toma el valor por defecto");
		assert.deepEqual(leerCupo(join(dir, "no-existe.json")), CUPO_POR_DEFECTO);
	} finally { borrar(dir, { carpeta: true }); }
});

test("el nivel de cada ventana y el del cupo; sin lectura no se frena nada", () => {
	const { nivel, ventanas, ritmo } = estadoDelCupo({}, CUPO_POR_DEFECTO, ahora);
	assert.deepEqual({ nivel, ventanas, ritmo }, { nivel: "libre", ventanas: [], ritmo: undefined });
	assert.equal(estadoDelCupo({ cincoHoras: 50, sieteDias: 20 }, CUPO_POR_DEFECTO, ahora).nivel, "libre");
	assert.equal(estadoDelCupo({ cincoHoras: 80, sieteDias: 20 }, CUPO_POR_DEFECTO, ahora).nivel, "aviso");
	const e = estadoDelCupo({ cincoHoras: 96, sieteDias: 76 }, CUPO_POR_DEFECTO, ahora);
	assert.equal(e.nivel, "tope");
	assert.deepEqual(e.ventanas.map((v) => v.nivel), ["tope", "aviso"]);
	assert.equal(estadoDelCupo({ sieteDias: 90 }, CUPO_POR_DEFECTO, ahora).nivel, "tope");
});

test("el ritmo: avisa si la semana va más rápido que el calendario, y no antes del primer día", () => {
	const e = estadoDelCupo({ sieteDias: 60, reinicioSieteDias: ahora + 4 * DIA }, CUPO_POR_DEFECTO, ahora);
	assert.ok(e.ritmo);
	assert.equal(Math.round(e.ritmo.adelanto), 17);
	assert.equal(Math.round((e.ritmo.agotaEn - ahora) / DIA), 2);
	assert.match(textoRitmo(e.ritmo, ahora), /17 puntos más rápido que el calendario: a este ritmo el cupo se acaba el miércoles a las \d\d:\d\d/);
	assert.equal(estadoDelCupo({ sieteDias: 40, reinicioSieteDias: ahora + 4 * DIA }, CUPO_POR_DEFECTO, ahora).ritmo, undefined, "dentro del margen");
	assert.equal(estadoDelCupo({ sieteDias: 30, reinicioSieteDias: ahora + 6.5 * DIA }, CUPO_POR_DEFECTO, ahora).ritmo, undefined, "antes del primer día");
});

test("los textos dicen el uso y la hora de reinicio en palabras", () => {
	assert.equal(cuando(ahora + 2 * HORA, ahora), "a las 12:00");
	assert.equal(cuando(ahora + DIA, ahora), "mañana a las 10:00");
	assert.equal(cuando(ahora + 3 * DIA, ahora), "el jueves a las 10:00");
	const [v] = estadoDelCupo({ cincoHoras: 96.4, reinicioCincoHoras: ahora + 30 * 60_000 }, CUPO_POR_DEFECTO, ahora).ventanas;
	assert.match(textoVentana(v, ahora), /^Cupo de Claude en el tope: 5 horas al 96 %, se reinicia a las 10:30\./);
});

test("cada aviso se da una sola vez en todas las pestañas, y otra vez en la ventana siguiente", () => {
	const dir = mkdtempSync(join(tmpdir(), "cupo-avisos-"));
	try {
		const archivo = join(dir, "avisos.json");
		const [v] = estadoDelCupo({ cincoHoras: 96, reinicioCincoHoras: ahora + HORA }, CUPO_POR_DEFECTO, ahora).ventanas;
		assert.equal(primeraVez(claveVentana(v, ahora), archivo, ahora), true);
		assert.equal(primeraVez(claveVentana(v, ahora), archivo, ahora), false);
		const [siguiente] = estadoDelCupo({ cincoHoras: 96, reinicioCincoHoras: ahora + 6 * HORA }, CUPO_POR_DEFECTO, ahora).ventanas;
		assert.equal(primeraVez(claveVentana(siguiente, ahora), archivo, ahora), true);
	} finally { borrar(dir, { carpeta: true }); }
});

test("el uso simulado para las pruebas", () => {
	assert.deepEqual(usoSimulado("96,40,30,72", ahora), { cincoHoras: 96, sieteDias: 40, reinicioCincoHoras: ahora + 30 * 60_000, reinicioSieteDias: ahora + 72 * HORA });
	assert.equal(usoSimulado("", ahora), undefined);
});

const SIMULADO = "data:text/javascript," + encodeURIComponent("export const getSelectListTheme = () => ({}); export class SelectList {}; export const truncateToWidth = (s) => s; export const visibleWidth = (s) => s.length; export const wrapTextWithAnsi = (s) => [s];");

test("en el tope frena los pedidos a sesiones que usan esa cuenta, y los pedidos sin pantalla; deja pasar lo demás", async () => {
	(await import("node:module")).registerHooks({ resolve: (e, c, sig) => (e.startsWith("@earendil-works/") ? { url: SIMULADO, shortCircuit: true } : sig(e, c)) });
	process.env.OA_USO_SIMULADO = "96,40,30,72";
	const { default: cupo } = await import("../extensions/cupo.ts");
	const manejadores = new Map();
	const abiertas = [{ numero: 2, cuenta: "claude-bridge" }, { numero: 3, cuenta: "deepseek" }, { numero: 4 }];
	cupo({ on: (nombre, fn) => manejadores.set(nombre, fn) }, { sesiones: () => abiertas });
	const avisos = [];
	const ctx = { hasUI: false, ui: { notify: (t) => avisos.push(t) }, model: { provider: "claude-bridge", id: "claude-haiku-5-5" } };
	manejadores.get("session_start")({}, ctx);
	const alLlamar = (toolName, input, c = ctx) => manejadores.get("tool_call")({ toolName, input }, c);
	assert.equal(alLlamar("delegar", { motivo: "x" }), undefined, "los ayudantes los filtra el reparto, puesto por puesto");
	assert.equal(alLlamar("sesiones", { accion: "enviar", numero: 2, mensaje: "hola" })?.block, true);
	assert.match(alLlamar("sesiones", { accion: "enviar", numero: 2, mensaje: "hola" }).reason, /quota is at its cap \(5 horas al 96 %/);
	assert.equal(alLlamar("sesiones", { accion: "enviar", numero: 3, mensaje: "hola" }), undefined, "la sesión 3 usa DeepSeek");
	assert.equal(alLlamar("sesiones", { accion: "enviar", numero: 4, mensaje: "hola" })?.block, true, "sin cuenta anotada, la de esta sesión");
	assert.equal(alLlamar("sesiones", { accion: "abrir", carpeta: "x", mensaje: "empieza" })?.block, true);
	const conDeepseek = { ...ctx, model: { provider: "deepseek", id: "deepseek-v4-pro" } };
	assert.equal(alLlamar("sesiones", { accion: "abrir", carpeta: "x", mensaje: "empieza" }, conDeepseek), undefined, "la pestaña nueva arranca con el modelo de esta");
	assert.equal(alLlamar("sesiones", { accion: "enviar", numero: 4, mensaje: "hola" }, conDeepseek), undefined);
	assert.equal(alLlamar("sesiones", { accion: "listar" }), undefined);
	assert.equal(alLlamar("read", { path: "x" }), undefined);
	assert.equal((await manejadores.get("input")({ text: "hola", source: "rpc" }, ctx)).action, "handled");
	assert.equal((await manejadores.get("input")({ text: "aprobado", source: "extension" }, ctx)).action, "continue");
	assert.equal((await manejadores.get("input")({ text: "y esto", source: "interactive", streamingBehavior: "steer" }, ctx)).action, "continue");
	const conOtraCuenta = { ...ctx, model: { provider: "tuberia-falsa", id: "falsa-alfa" } };
	assert.equal((await manejadores.get("input")({ text: "hola", source: "rpc" }, conOtraCuenta)).action, "continue", "con otra cuenta tus pedidos siguen");
	assert.equal((await manejadores.get("input")({ text: "hola", source: "rpc" }, { ...ctx, model: undefined })).action, "continue", "sin modelo no hay cuenta que frenar");
	const senal = globalThis[Symbol.for("organizacion-agentica.cupo")];
	assert.equal(senal.frenado, true, "la señal para Memoriam");
	assert.deepEqual(senal.cuentas, ["claude-bridge"], "con las cuentas en el tope");
	manejadores.get("session_shutdown")?.();
	delete process.env.OA_USO_SIMULADO;
});

test("el aviso en inglés del puente con Claude sobre el cupo se calla; los demás avisos pasan", async () => {
	const { callarAvisoDelPuente, esAvisoDelPuente } = await import("../lib/cupo.ts");
	assert.equal(esAvisoDelPuente("Claude rate limit warning: 25% used (seven_day)"), true);
	assert.equal(esAvisoDelPuente("Claude rate limit warning: 80% used (five_hour)"), true);
	assert.equal(esAvisoDelPuente("5 horas al 80 %, se reinicia a las 18:00"), false);
	const vistos = [];
	const ui = { notify: (t, tipo) => vistos.push([t, tipo]) };
	const guardadaPorElPuente = ui;
	callarAvisoDelPuente(ui);
	callarAvisoDelPuente(ui);
	guardadaPorElPuente.notify("Claude rate limit warning: 26% used (seven_day)", "warning");
	guardadaPorElPuente.notify("Guardado en la memoria", "info");
	assert.deepEqual(vistos, [["Guardado en la memoria", "info"]]);
	callarAvisoDelPuente(undefined);
});
