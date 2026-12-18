import test from "node:test";
import { borrar } from "../lib/borrar.ts";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { CARPETA_DEL_PROYECTO, PAUSA_MS, crearLector, marcaDe, parteDe, porPedido, resumir, tipoDeMensaje, tramos } from "../lib/estadisticas.ts";

delete process.env.OA_SUBAGENTE;

const MIN = 60_000;
const ahora = new Date(2026, 10, 25, 20, 0).getTime();
const t0 = new Date(2026, 10, 25, 9, 0).getTime();
const tuyo = (m) => ({ momento: t0 + m * MIN, tuyo: true });
const resp = (m) => ({ momento: t0 + m * MIN, tuyo: false });
const uso = (m, total = 100) => ({ momento: t0 + m * MIN, modelo: "m", proveedor: "p", entrada: total, salida: 0, cacheLeida: 0, cacheEscrita: 0, total, costo: 0 });
const sesion = (carpeta, marcas, usos) => ({ id: carpeta, carpeta, inicio: marcas[0]?.momento ?? NaN, marcas, usos });

test("el agente cuenta de cada pedido a su última respuesta; la conversación salta las pausas largas", () => {
	const m = [tuyo(0), resp(2), resp(5), tuyo(10), resp(11), tuyo(120), resp(123)];
	const t = tramos(m);
	assert.equal(t.agente.reduce((a, x) => a + x.ms, 0), (5 + 1 + 3) * MIN);
	assert.equal(t.conversacion.reduce((a, x) => a + x.ms, 0), (11 + 3) * MIN);
	assert.ok(109 * MIN > PAUSA_MS);
});

test("un pedido sin respuesta no suma tiempo del agente", () => {
	assert.equal(tramos([tuyo(0)]).agente.length, 0);
	assert.equal(tramos([resp(0), resp(3)]).agente.length, 0, "respuestas sin pedido tuyo antes no son trabajo pedido");
});

test("marcaDe lee los mensajes tuyos y las respuestas, y nada más", () => {
	const ts = new Date(t0).toISOString();
	assert.deepEqual(marcaDe({ type: "message", timestamp: ts, message: { role: "user" } }), { momento: t0, tuyo: true, tipo: "otro" });
	assert.deepEqual(marcaDe({ type: "message", timestamp: ts, message: { role: "assistant" } }), { momento: t0, tuyo: false });
	assert.equal(marcaDe({ type: "message", timestamp: ts, message: { role: "toolResult" } }), undefined);
	assert.equal(marcaDe({ type: "model_change", timestamp: ts }), undefined);
});

test("parteDe ubica cada carpeta en su parte; las ramas cuentan en la suya", () => {
	const p = join(tmpdir(), "26_11_N01 Prueba");
	assert.equal(parteDe(p, join(p, "1 Principal")), "1 Principal");
	assert.equal(parteDe(p, join(p, "1 Principal", "worktrees", "un-proposito")), "1 Principal");
	assert.equal(parteDe(p, p), CARPETA_DEL_PROYECTO);
	assert.equal(parteDe(p, join(tmpdir(), "otra")), undefined);
	assert.equal(parteDe(p, ""), undefined);
});

test("en un proyecto, Este proyecto suma todas sus partes y ramas, y da lo de cada parte", () => {
	const p = join(tmpdir(), "26_11_N01 Prueba");
	const sesiones = [
		sesion(join(p, "1 Principal"), [tuyo(0), resp(4)], [uso(4, 300)]),
		sesion(join(p, "1 Principal", "worktrees", "rama"), [tuyo(10), resp(12)], [uso(12, 200)]),
		sesion(join(p, "2 Presentaciones"), [tuyo(20), resp(21)], [uso(21, 50)]),
		sesion(join(tmpdir(), "otra carpeta"), [tuyo(30), resp(40)], [uso(40, 999)]),
	];
	const r = resumir(sesiones, { periodo: "7d", alcance: "proyecto", carpeta: join(p, "1 Principal"), proyecto: p, ahora });
	assert.equal(r.tokens.total, 550);
	assert.equal(r.conversaciones, 3);
	assert.equal(r.tiempo.agente, (4 + 2 + 1) * MIN);
	assert.deepEqual(r.partes.map((x) => [x.parte, x.tokens, x.conversaciones, x.tiempo.agente]), [
		["1 Principal", 500, 2, 6 * MIN],
		["2 Presentaciones", 50, 1, 1 * MIN],
	]);
});

test("en Windows, la misma parte escrita con otras mayúsculas es una sola fila en PARTES", { skip: process.platform !== "win32" }, () => {
	const p = "E:\\Proy";
	const sesiones = [
		sesion("E:\\Proy\\Api", [tuyo(0), resp(1)], [uso(1, 100)]),
		sesion("e:\\proy\\api\\worktrees\\rama", [tuyo(5), resp(6)], [uso(6, 100)]),
	];
	const r = resumir(sesiones, { periodo: "7d", alcance: "proyecto", carpeta: "E:\\Proy\\Api", proyecto: p, ahora });
	assert.deepEqual(r.partes.map((x) => [x.parte, x.tokens, x.conversaciones]), [["Api", 200, 2]]);
});

test("una carpeta cuyo nombre empieza con dos puntos sigue dentro del proyecto", () => {
	const p = join(tmpdir(), "Proy");
	assert.equal(parteDe(p, join(p, "..oculta")), "..oculta");
	assert.equal(parteDe(p, join(p, "..")), undefined);
});

test("una conversación copiada con su proyecto cuenta en cada proyecto, y una sola vez en Todos", () => {
	const original = join(tmpdir(), "E", "26_11_N01 Prueba");
	const copia = join(tmpdir(), "D", "26_11_N01 Prueba");
	const misma = (p) => ({ ...sesion(join(p, "1 Principal"), [tuyo(0), resp(4)], [uso(4, 300)]), id: "c-1" });
	const sesiones = [misma(original), misma(copia)];
	assert.equal(resumir(sesiones, { periodo: "7d", alcance: "todos", carpeta: original, ahora }).tokens.total, 300, "Todos: una vez");
	assert.equal(resumir(sesiones, { periodo: "7d", alcance: "proyecto", carpeta: join(copia, "1 Principal"), proyecto: copia, ahora }).tokens.total, 300, "la copia la cuenta");
	assert.equal(resumir(sesiones, { periodo: "7d", alcance: "proyecto", carpeta: join(original, "1 Principal"), proyecto: original, ahora }).tokens.total, 300, "el original también");
});

test("en una carpeta suelta sigue sumando solo esa carpeta, sin partes", () => {
	const c = join(tmpdir(), "suelta");
	const sesiones = [sesion(c, [tuyo(0), resp(4)], [uso(4)]), sesion(join(c, "dentro"), [tuyo(0), resp(4)], [uso(4)])];
	const r = resumir(sesiones, { periodo: "7d", alcance: "proyecto", carpeta: c, ahora });
	assert.equal(r.conversaciones, 1);
	assert.equal(r.tiempo.agente, 4 * MIN);
	assert.equal(r.partes, undefined);
});

test("el tiempo respeta el período: lo anterior no cuenta", () => {
	const viejo = t0 - 40 * 24 * 60 * MIN;
	const s = { id: "x", carpeta: "c", inicio: viejo, usos: [], marcas: [{ momento: viejo, tuyo: true }, { momento: viejo + 5 * MIN, tuyo: false }] };
	assert.equal(resumir([s], { periodo: "30d", alcance: "todos", carpeta: "c", ahora }).tiempo.agente, 0);
	assert.equal(resumir([s], { periodo: "todo", alcance: "todos", carpeta: "c", ahora }).tiempo.agente, 5 * MIN);
});

test("el lector guarda la hora de tus mensajes además de las respuestas", async () => {
	const raiz = mkdtempSync(join(tmpdir(), "estadisticas-"));
	try {
		mkdirSync(join(raiz, "--c--"));
		const ts = (m) => new Date(t0 + m * MIN).toISOString();
		const lineas = [
			{ type: "session", id: "s1", timestamp: ts(0), cwd: "C:\\c" },
			{ type: "message", timestamp: ts(0), message: { role: "user", content: "hola" } },
			{ type: "message", timestamp: ts(3), message: { role: "assistant", model: "m", provider: "p", usage: { input: 10, output: 5 } } },
		];
		writeFileSync(join(raiz, "--c--", "s1.jsonl"), lineas.map((l) => JSON.stringify(l)).join("\n"));
		const [s] = await crearLector()(raiz);
		assert.equal(s.usos.length, 1);
		assert.deepEqual(s.marcas.map((m) => m.tuyo), [true, false]);
		assert.equal(resumir([s], { periodo: "todo", alcance: "todos", carpeta: "", ahora }).tiempo.agente, 3 * MIN);
	} finally {
		borrar(raiz, { carpeta: true });
	}
});

test("un mensaje tuyo se reconoce como corrección, aprobación u otro por sus palabras", () => {
	for (const t of ["no, eso no", "No me sirve el paso 1", "negativo, hazlo por GitHub", "el paso 2.2 me da error", "está mal la cuenta", "corrige el título", "en vez de eso usa la tabla", "sigue fallando", "te equivocaste de carpeta", "Sí, pero cambia el orden", "cambia el color del botón", "así que tu paso 1 no me sirve"])
		assert.equal(tipoDeMensaje(t), "correccion", t);
	for (const t of ["si, procede con la tarea 11", "Sí, une las ramas", "ok", "listo, ya dice que no queda nada", "dale", "de acuerdo", "apruebo el plan", "perfecto"])
		assert.equal(tipoDeMensaje(t), "aprobacion", t);
	for (const t of ["en que nos habiamos quedado", "verifica si hay alguna brecha", "nota: el archivo está en E:", "no sé si lo tenía, ¿cómo lo compruebo?", "", "si hay un error, avísame", "quiero encontrar posibles fallas"])
		assert.equal(tipoDeMensaje(t), "otro", t);
});

test("la marca de un mensaje tuyo lleva su tipo, con el texto como cadena o como partes", () => {
	const ts = new Date(t0).toISOString();
	assert.equal(marcaDe({ type: "message", timestamp: ts, message: { role: "user", content: "no, así no" } }).tipo, "correccion");
	assert.equal(marcaDe({ type: "message", timestamp: ts, message: { role: "user", content: [{ type: "image" }, { type: "text", text: "listo" }] } }).tipo, "aprobacion");
	assert.equal(marcaDe({ type: "message", timestamp: ts, message: { role: "assistant", content: "no" } }).tipo, undefined);
});

const tipo = (m, t) => ({ momento: t0 + m * MIN, tuyo: true, tipo: t });

test("las vueltas cuentan las correcciones después de una respuesta; los pedidos, lo demás", () => {
	const m = [tipo(0, "otro"), resp(2), tipo(5, "correccion"), resp(6), tipo(7, "correccion"), tipo(8, "correccion"), resp(9), tipo(12, "aprobacion"), resp(14)];
	const r = resumir([sesion("c", m, [uso(2)])], { periodo: "todo", alcance: "todos", carpeta: "", ahora });
	assert.equal(r.pedidos, 2);
	assert.equal(r.vueltas, 2);
	const s = resumir([sesion("d", [tipo(0, "correccion"), resp(1)], [uso(1)])], { periodo: "todo", alcance: "todos", carpeta: "", ahora });
	assert.deepEqual([s.pedidos, s.vueltas], [1, 0]);
});

test("por pedido: el tiempo del agente y las vueltas divididos por los pedidos", () => {
	const m = [tipo(0, "otro"), resp(4), tipo(5, "correccion"), resp(7), tipo(10, "aprobacion"), resp(13)];
	const r = resumir([sesion("c", m, [uso(4)])], { periodo: "todo", alcance: "todos", carpeta: "", ahora });
	assert.deepEqual(porPedido(r), { agente: (4 + 2 + 3) * MIN / 2, vueltas: 0.5 });
	assert.equal(porPedido({ ...r, pedidos: 0 }), undefined);
});

test("el período anterior: con 'ahora' movido atrás, lo de después no cuenta", () => {
	const DIA = 24 * 60 * MIN;
	const reciente = [tipo(0, "otro"), resp(3), tipo(5, "correccion"), resp(6)];
	const antiguo = [{ ...tipo(0, "otro"), momento: t0 - 10 * DIA }, { ...resp(1), momento: t0 - 10 * DIA + 2 * MIN }];
	const sesiones = [sesion("a", reciente, [uso(3)]), { ...sesion("b", antiguo, [{ ...uso(0), momento: t0 - 10 * DIA + 2 * MIN }]), inicio: t0 - 10 * DIA }];
	const antes = resumir(sesiones, { periodo: "7d", alcance: "todos", carpeta: "", ahora: ahora - 7 * DIA });
	assert.deepEqual([antes.pedidos, antes.vueltas, antes.tiempo.agente, antes.tokens.total, antes.conversaciones], [1, 0, 2 * MIN, 100, 1]);
	const ahoraR = resumir(sesiones, { periodo: "7d", alcance: "todos", carpeta: "", ahora });
	assert.deepEqual([ahoraR.pedidos, ahoraR.vueltas, ahoraR.tiempo.agente], [1, 1, 4 * MIN]);
});

test("el lector guarda el tipo de tus mensajes", async () => {
	const raiz = mkdtempSync(join(tmpdir(), "estadisticas-"));
	try {
		mkdirSync(join(raiz, "--c--"));
		const ts = (m) => new Date(t0 + m * MIN).toISOString();
		const lineas = [
			{ type: "session", id: "s1", timestamp: ts(0), cwd: "C:\\c" },
			{ type: "message", timestamp: ts(0), message: { role: "user", content: "arma la tabla" } },
			{ type: "message", timestamp: ts(3), message: { role: "assistant", model: "m", provider: "p", usage: { input: 10, output: 5 } } },
			{ type: "message", timestamp: ts(4), message: { role: "user", content: [{ type: "text", text: "no, en vez de tabla una lista" }] } },
		];
		writeFileSync(join(raiz, "--c--", "s1.jsonl"), lineas.map((l) => JSON.stringify(l)).join("\n"));
		const [s] = await crearLector()(raiz);
		assert.deepEqual(s.marcas.filter((m) => m.tuyo).map((m) => m.tipo), ["otro", "correccion"]);
	} finally {
		borrar(raiz, { carpeta: true });
	}
});
