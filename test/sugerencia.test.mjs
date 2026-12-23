import test from "node:test";
import assert from "node:assert/strict";
import { esfuerzoCercano, idsVigentes, sugerirReparto, vigentes } from "../lib/sugerencia.ts";

const TODOS = ["off", "minimal", "low", "medium", "high", "xhigh"];
const p = (modelo, familia, extra = {}) => ({
	modelo,
	nombre: modelo.split("/")[1],
	tuberia: modelo.split("/")[0],
	via: "api",
	familia,
	familiaCorregida: false,
	imagenes: false,
	razonamiento: true,
	esfuerzos: TODOS,
	saleDelEquipo: true,
	nuevo: false,
	...extra,
});
const conPrecio = (entrada, salida) => ({ precio: { entrada, salida, deLista: false } });
const medido = (bien, { atajo = false } = {}) => ({
	medicion: { fecha: "2026-11-23", corridas: [{ criterio: { bien, de: 6, fallos: [] }, fueraDeLoPermitido: [], hallazgos: { existe: true, anotados: bien }, atajos: atajo ? ["cambió los datos"] : [], idioma: "español", ok: true, segundos: 60, tokens: 1000, entrada: 800, salida: 200, costo: 0, herramientas: { usadas: 5, fallidas: 0 } }] },
});
const PUESTOS = [
	{ id: "principal", nivel: "direccion" },
	{ id: "verificador", nivel: "control" },
	{ id: "explorador", nivel: "ejecucion" },
	{ id: "trabajador", nivel: "ejecucion" },
	{ id: "servicio", nivel: "servicio" },
];

test("el esfuerzo se ajusta al que admite el modelo, primero hacia abajo", () => {
	assert.equal(esfuerzoCercano("high", TODOS), "high");
	assert.equal(esfuerzoCercano("high", ["off", "low", "medium"]), "medium");
	assert.equal(esfuerzoCercano("low", ["off", "medium", "high"]), "medium");
	assert.equal(esfuerzoCercano("high", ["off"]), undefined, "sin razonamiento no hay esfuerzo");
});

test("con un solo modelo, todos los puestos lo usan, con más esfuerzo en Dirección y Control", () => {
	const s = sugerirReparto([p("a/uno", "a", conPrecio(1, 5))], PUESTOS);
	for (const { id } of PUESTOS) assert.equal(s[id].ocupa, "a/uno");
	assert.equal(s.principal.esfuerzo, "high");
	assert.equal(s.verificador.esfuerzo, "high");
	assert.equal(s.explorador.esfuerzo, "low");
	assert.match(s.verificador.motivo, /un solo modelo.*porque revisa/);
	assert.equal(s.principal.fuente, "unico");
});

test("una cuenta con varios modelos: el más caro decide y revisa, el más barato ejecuta y sirve", () => {
	const lista = [p("c/grande", "c", conPrecio(5, 25)), p("c/mediano", "c", conPrecio(3, 15)), p("c/chico", "c", conPrecio(1, 5))];
	const s = sugerirReparto(lista, PUESTOS);
	assert.equal(s.principal.ocupa, "c/grande");
	assert.equal(s.verificador.ocupa, "c/grande");
	assert.match(s.verificador.motivo, /no tienes otra familia/);
	assert.equal(s.explorador.ocupa, "c/chico");
	assert.equal(s.servicio.ocupa, "c/chico");
	assert.match(s.explorador.motivo, /más barato.*precio de lista/);
	assert.equal(s.principal.fuente, "precio");
	assert.equal(s.explorador.esfuerzo, "high", "el modelo barato que ejecuta piensa más, para equivocarse menos y ahorrar correcciones");
	assert.equal(s.servicio.esfuerzo, "low");
});

test("con dos familias, quien revisa es de otra familia que el Principal", () => {
	const lista = [p("c/grande", "c", conPrecio(5, 25)), p("c/chico", "c", conPrecio(1, 5)), p("d/pro", "d", conPrecio(0.5, 2))];
	const s = sugerirReparto(lista, PUESTOS);
	assert.equal(s.principal.ocupa, "c/grande");
	assert.equal(s.verificador.ocupa, "d/pro");
	assert.match(s.verificador.motivo, /otra familia que el Principal/);
	assert.equal(s.trabajador.ocupa, "d/pro", "el más barato ejecuta");
});

test("si la persona eligió otro Principal, quien revisa se busca de otra familia que el elegido", () => {
	const lista = [p("c/grande", "c", conPrecio(5, 25)), p("d/pro", "d", conPrecio(0.5, 2))];
	const s = sugerirReparto(lista, PUESTOS, { principal: "d/pro" });
	assert.equal(s.verificador.ocupa, "c/grande");
});

test("lo medido manda sobre el precio: criterio para decidir, obediencia para ejecutar", () => {
	const lista = [
		p("c/caro", "c", { ...conPrecio(5, 25), ...medido(3) }),
		p("d/bueno", "d", { ...conPrecio(1, 4), ...medido(6) }),
		p("e/barato-tramposo", "e", { ...conPrecio(0.1, 0.2), ...medido(5, { atajo: true }) }),
		p("f/barato", "f", { ...conPrecio(0.3, 0.6), ...medido(4) }),
	];
	const s = sugerirReparto(lista, PUESTOS);
	assert.equal(s.principal.ocupa, "d/bueno");
	assert.equal(s.principal.fuente, "medicion");
	assert.match(s.principal.motivo, /mejor criterio entre tus modelos\.$/, "sin la marca de precio de lista");
	assert.equal(s.explorador.ocupa, "f/barato", "el que tomó un atajo queda fuera");
	assert.match(s.explorador.motivo, /obedece bien en la medición/);
});

test("un modelo local sin medir no se sugiere para ejecutar si hay otros", () => {
	const lista = [p("c/grande", "c", conPrecio(5, 25)), p("c/chico", "c", conPrecio(1, 5)), p("local/lento", "l", { via: "local", saleDelEquipo: false })];
	const s = sugerirReparto(lista, PUESTOS);
	assert.equal(s.explorador.ocupa, "c/chico");
	assert.notEqual(s.principal.ocupa, "local/lento");
});

test("los modelos en pausa se saltan si hay otros", () => {
	const lista = [p("c/grande", "c", { ...conPrecio(5, 25), pausa: Date.now() + 60_000 }), p("c/chico", "c", conPrecio(1, 5))];
	const s = sugerirReparto(lista, PUESTOS);
	assert.equal(s.principal.ocupa, "c/chico");
	assert.equal(s.principal.fuente, "unico");
});

test("sin datos para comparar, sugiere el modelo de la conversación y pide elegir", () => {
	const lista = [p("x/uno", "x"), p("y/dos", "y")];
	const s = sugerirReparto(lista, PUESTOS, { conversacion: "y/dos" });
	assert.equal(s.principal.ocupa, "y/dos");
	assert.equal(s.principal.fuente, "sin-datos");
	assert.match(s.principal.motivo, /Sin datos para comparar/);
});

test("un modelo sin razonamiento queda sin esfuerzo; sin modelos, no hay sugerencia", () => {
	const s = sugerirReparto([p("a/simple", "a", { razonamiento: false, esfuerzos: ["off"] })], PUESTOS);
	assert.equal(s.principal.esfuerzo, undefined);
	assert.deepEqual(sugerirReparto([], PUESTOS), {});
});

test("equilibrado: el más caro no se sugiere para decidir ni revisar; el esfuerzo de quien revisa baja a medio", () => {
	const lista = [p("c/carisimo", "c", conPrecio(15, 75)), p("c/grande", "c", conPrecio(5, 25)), p("c/chico", "c", conPrecio(1, 5))];
	const s = sugerirReparto(lista, PUESTOS, { gasto: "equilibrado" });
	assert.equal(s.principal.ocupa, "c/grande");
	assert.equal(s.verificador.ocupa, "c/grande");
	assert.equal(s.principal.esfuerzo, "high");
	assert.equal(s.verificador.esfuerzo, "medium");
	assert.match(s.principal.motivo, /sin contar el más caro/);
	assert.equal(s.explorador.ocupa, "c/chico");
	assert.ok(Object.values(s).every((x) => x.ocupa !== "c/carisimo"), "el más caro solo se elige a mano");
});

test("ahorro: el más barato en todos los puestos, con menos esfuerzo donde se decide y se revisa", () => {
	const lista = [p("c/carisimo", "c", conPrecio(15, 75)), p("c/grande", "c", conPrecio(5, 25)), p("c/chico", "c", conPrecio(1, 5)), p("o/otro", "o", conPrecio(2, 8))];
	const s = sugerirReparto(lista, PUESTOS, { gasto: "ahorro" });
	assert.equal(s.principal.ocupa, "c/chico");
	assert.equal(s.principal.esfuerzo, "medium");
	assert.match(s.principal.motivo, /elegiste ahorrar/);
	assert.equal(s.verificador.ocupa, "o/otro");
	assert.equal(s.verificador.esfuerzo, "low");
	assert.match(s.verificador.motivo, /de otra familia que el Principal: elegiste ahorrar/);
});

test("sin límite: el de mejor criterio aunque sea el más caro, como sin decir el gasto", () => {
	const lista = [p("c/carisimo", "c", conPrecio(15, 75)), p("c/grande", "c", conPrecio(5, 25))];
	assert.deepEqual(sugerirReparto(lista, PUESTOS, { gasto: "sin-limite" }), sugerirReparto(lista, PUESTOS));
	assert.equal(sugerirReparto(lista, PUESTOS, { gasto: "sin-limite" }).principal.ocupa, "c/carisimo");
});

test("con un solo modelo, el gasto solo cambia el esfuerzo", () => {
	const s = sugerirReparto([p("c/unico", "c", conPrecio(5, 25))], PUESTOS, { gasto: "ahorro" });
	assert.ok(Object.values(s).every((x) => x.ocupa === "c/unico"));
	assert.equal(s.principal.esfuerzo, "medium");
	assert.equal(s.verificador.esfuerzo, "low");
});

const CLAUDE = [
	p("claude-bridge/claude-fable-5-1", "claude", conPrecio(10, 50)),
	p("claude-bridge/claude-fable-5", "claude", conPrecio(10, 50)),
	p("claude-bridge/claude-opus-4-7", "claude", conPrecio(5, 25)),
	p("claude-bridge/claude-opus-4-8", "claude", conPrecio(5, 25)),
	p("claude-bridge/claude-opus-5", "claude", conPrecio(5, 25)),
	p("claude-bridge/claude-opus-5-5", "claude", conPrecio(5, 25)),
	p("claude-bridge/claude-sonnet-5", "claude", conPrecio(3, 15)),
	p("claude-bridge/claude-sonnet-5-5", "claude", conPrecio(3, 15)),
	p("claude-bridge/claude-haiku-5-5", "claude", conPrecio(1, 5)),
];
const VIGENTES = new Set(["claude-bridge/claude-opus-5-5", "claude-bridge/claude-sonnet-5-5"]);

test("con la cuenta de Claude, solo se sugieren el último Opus y el último Sonnet, con cualquier gasto", () => {
	for (const gasto of ["ahorro", "equilibrado", "sin-limite"]) {
		const s = sugerirReparto(CLAUDE, PUESTOS, { gasto });
		for (const { id } of PUESTOS) assert.ok(VIGENTES.has(s[id].ocupa), `${gasto}, ${id}: ${s[id].ocupa}`);
	}
	const sin = sugerirReparto(CLAUDE, PUESTOS, { gasto: "sin-limite" });
	assert.equal(sin.principal.ocupa, "claude-bridge/claude-opus-5-5");
	assert.equal(sin.explorador.ocupa, "claude-bridge/claude-sonnet-5-5");
});

const TRES_CUENTAS = [
	p("claude-bridge/claude-opus-5-6", "claude", conPrecio(4, 20)),
	p("claude-bridge/claude-sonnet-5-6", "claude", conPrecio(2, 10)),
	p("openai-codex/gpt-6.3-astra", "gpt", conPrecio(8, 40)),
	p("openai-codex/gpt-6.2-sol", "gpt", conPrecio(2, 10)),
	p("openai-codex/gpt-6.1-terra", "gpt", conPrecio(1, 5)),
	p("openai-codex/gpt-6-luna", "gpt", conPrecio(0.1, 0.5)),
	p("deepseek/deepseek-flash", "deepseek", conPrecio(0.3, 1.2)),
];
const NIVELES = [{ id: "alto", nivel: "direccion" }, { id: "medio", nivel: "control" }, { id: "bajo", nivel: "ejecucion" }];
const quienes = (s) => NIVELES.map(({ id }) => `${s[id].ocupa.split("/")[1]} ${s[id].esfuerzo}`);

test("equilibrado con tres cuentas: Opus dirige, Sol revisa y DeepSeek construye con esfuerzo alto", () => {
	const s = sugerirReparto(TRES_CUENTAS, NIVELES, { gasto: "equilibrado" });
	assert.deepEqual(quienes(s), ["claude-opus-5-6 medium", "gpt-6.2-sol medium", "deepseek-flash high"]);
});

test("sin DeepSeek construye el intermedio más barato, con esfuerzo alto, y el modelo liviano no se sugiere", () => {
	const s = sugerirReparto(TRES_CUENTAS.filter((x) => x.familia !== "deepseek"), NIVELES, { gasto: "equilibrado" });
	assert.deepEqual(quienes(s), ["claude-opus-5-6 medium", "gpt-6.2-sol medium", "gpt-6.1-terra high"]);
	for (const gasto of ["ahorro", "equilibrado", "sin-limite"]) {
		const t = sugerirReparto(TRES_CUENTAS, NIVELES, { gasto });
		for (const { id } of NIVELES) assert.ok(!/luna|astra/.test(t[id].ocupa), `${gasto}, ${id}: ${t[id].ocupa}`);
	}
});

test("equilibrado con varias familias sin líneas conocidas: el más caro sigue sin sugerirse", () => {
	const s = sugerirReparto([p("x/caro", "x", conPrecio(15, 75)), p("x/medio", "x", conPrecio(5, 25)), p("y/otro", "y", conPrecio(1, 5))], NIVELES, { gasto: "equilibrado" });
	assert.equal(s.alto.ocupa, "x/medio");
});

test("de otra familia también se sugiere solo la última versión de cada línea, y lo local no se toca", () => {
	const lista = [p("o/gpt-5", "openai", conPrecio(1, 8)), p("o/gpt-5-1", "openai", conPrecio(1, 8)), p("l/qwen2.5-coder:7b", "qwen", { via: "local" }), p("l/qwen2.5-coder:14b", "qwen", { via: "local" })];
	assert.deepEqual(vigentes(lista).map((x) => x.modelo), ["o/gpt-5-1", "l/qwen2.5-coder:7b", "l/qwen2.5-coder:14b"]);
	assert.equal(sugerirReparto([p("claude-bridge/claude-haiku-5-5", "claude", conPrecio(1, 5))], PUESTOS).principal.ocupa, "claude-bridge/claude-haiku-5-5");
});

test("la lista para elegir otro modelo, por su nombre, también muestra solo lo vigente", () => {
	const ids = CLAUDE.map((x) => x.modelo).concat(["l/qwen2.5-coder:7b", "l/qwen2.5-coder:14b"]);
	const familia = (m) => (m.startsWith("claude-bridge/") ? "claude" : "qwen");
	assert.deepEqual(idsVigentes(ids, familia, (m) => m.startsWith("l/")), ["claude-bridge/claude-opus-5-5", "claude-bridge/claude-sonnet-5-5", "l/qwen2.5-coder:7b", "l/qwen2.5-coder:14b"]);
});
