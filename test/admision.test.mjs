import test from "node:test";
import assert from "node:assert/strict";
import { contextoLleno, loPidioLaPersona, modeloNombrado, motivoSinSustento, nombraAOtro, topeDelContexto } from "../lib/admision.ts";
import { pasoNombrado } from "../lib/reglas-reparto.ts";
import { pedidoDeSkills, skillsPedidas } from "../lib/ayudante.ts";
import { palabrasDeLaPersona, pedidoParaUnaParte } from "../lib/equipo.ts";

const PEDIDO = "Crea el sistema de ventas de la tienda.\nHazlo en equipo: que otro modelo lo construya";

test("construir con otro modelo solo se admite si la persona lo pidió con sus palabras", () => {
	const s = { palabras: "Crea el sistema de ventas de la tienda" };
	assert.match(motivoSinSustento({ motivo: "construir" }, s) ?? "", /only when the person asked for it.*Do it yourself/);
	assert.match(motivoSinSustento({ motivo: "construir", pidio: "hazlo en equipo" }, s) ?? "", /exact words/, "una cita inventada no vale");
	assert.match(motivoSinSustento({ motivo: "construir", pidio: "Crea el sistema de ventas" }, s) ?? "", /exact words/, "una cita real que no pide ayudantes tampoco");
	assert.equal(motivoSinSustento({ motivo: "construir", pidio: "HAZLO  en equipo" }, { palabras: PEDIDO }), undefined, "sin importar mayúsculas ni espacios");
	assert.equal(motivoSinSustento({ motivo: "construir", pidio: "otro modelo lo construya" }, { palabras: PEDIDO }), undefined);
	const porSuNombre = "Planifica tú y que lo construya GPT. Decide tú los detalles.";
	assert.equal(motivoSinSustento({ motivo: "construir", pidio: "Planifica tú y que lo construya GPT" }, { palabras: porSuNombre }), undefined, "nombrar el modelo por su marca también es pedirlo");
	assert.equal(nombraAOtro("que lo construya GPT", porSuNombre), true);
});

test("quien ya nombró a otro para construir no recibe la pregunta del equipo", () => {
	const palabras = "Tú planifícalo y que lo construya un Trabajador; revisa lo que entregue. Trabajen en equipo.";
	assert.equal(nombraAOtro("que lo construya un trabajador", palabras), true);
	assert.equal(nombraAOtro("revisa lo que entregue", palabras), false);
	assert.equal(nombraAOtro("Trabajen en equipo", palabras), false);
	assert.equal(nombraAOtro("que lo haga otro modelo", palabras), false, "tiene que haberlo dicho");
});

test("pedir que NO lo haga otro no es pedirlo, aunque se cite solo una parte", () => {
	assert.equal(loPidioLaPersona("No uses otro modelo", "Crea la página. No uses otro modelo."), false);
	assert.equal(loPidioLaPersona("otro modelo", "Crea la página. No uses otro modelo."), false);
	assert.equal(loPidioLaPersona("ni siquiera un ayudante", "No uses otro modelo, ni siquiera un ayudante"), false);
	assert.equal(loPidioLaPersona("Escribe una guía para principiantes sobre GPT", "Escribe una guía para principiantes sobre GPT"), false, "hablar de un modelo no es pedir que trabaje");
	assert.equal(loPidioLaPersona("hazlo con Claude", "hazlo con Claude"), true);
	assert.equal(loPidioLaPersona("sin ayudantes", "hazlo sin ayudantes"), false);
	assert.equal(loPidioLaPersona("que lo construya GPT", "No me hagas preguntas y que lo construya GPT"), true);
	assert.equal(loPidioLaPersona("No lo hagas tú, que lo haga GPT", "No lo hagas tú, que lo haga GPT."), true);
	assert.equal(loPidioLaPersona("que lo construya GPT, no me preguntes", "que lo construya GPT, no me preguntes"), true);
});

test("la cita tiene que ser de palabras enteras", () => {
	assert.equal(loPidioLaPersona("equipo", "el equipoviejo"), false);
	assert.equal(loPidioLaPersona("", "en equipo"), false);
	assert.equal(loPidioLaPersona("usa dos trabajadores en paralelo", "Usa dos Trabajadores en paralelo: uno escribe…"), true);
	assert.equal(loPidioLaPersona("Que lo revise otro", "listo. que lo revise otro"), true);
});

test("el motivo contexto lo mide el código, no el modelo", () => {
	assert.equal(topeDelContexto(1_000_000), 150_000);
	assert.equal(topeDelContexto(400_000), 60_000);
	assert.equal(topeDelContexto(200_000), 40_000);
	assert.equal(topeDelContexto(undefined), 150_000);
	assert.equal(contextoLleno({ tokens: null, contextWindow: 200_000 }), false);
	assert.equal(contextoLleno(undefined), false);
	assert.match(motivoSinSustento({ motivo: "contexto" }, { palabras: "", uso: { tokens: 20_000, contextWindow: 200_000 } }) ?? "", /not full: it has 20000 tokens and the limit is 40000/);
	assert.equal(motivoSinSustento({ motivo: "contexto" }, { palabras: "", uso: { tokens: 90_000, contextWindow: 200_000 } }), undefined);
});

test("una revisión aparte pide un riesgo con nombre, que el trabajo salga o que la persona la pida", () => {
	const s = { palabras: "Cambia el botón. Pide que alguien más lo revise" };
	assert.match(motivoSinSustento({ motivo: "verificar" }, s) ?? "", /needs a reason/);
	assert.match(motivoSinSustento({ motivo: "verificar", riesgo: "calidad" }, s) ?? "", /needs a reason/);
	assert.equal(motivoSinSustento({ motivo: "verificar", riesgo: "money: the total with a returned item" }, s), undefined);
	assert.equal(motivoSinSustento({ motivo: "verificar", destino: "sale" }, s), undefined);
	assert.equal(motivoSinSustento({ motivo: "verificar", pidio: "alguien más lo revise" }, s), undefined);
});

test("explorar y escribir en paralelo no piden más que sus reglas de siempre", () => {
	for (const motivo of ["mapear", "escribir_en_paralelo"]) assert.equal(motivoSinSustento({ motivo }, { palabras: "" }), undefined);
});

test("las palabras de la persona salen solo de sus mensajes, y cada parte sabe que es una parte", () => {
	const m = (role, text) => ({ type: "message", message: { role, content: [{ type: "text", text }] } });
	assert.equal(palabrasDeLaPersona([m("user", "hazlo"), m("assistant", "en equipo"), m("user", "rápido")]), "hazlo\nrápido");
	assert.match(pedidoParaUnaParte("Crea la tienda"), /Do only your task.*<person_request>\nCrea la tienda\n<\/person_request>/s);
	assert.equal(pedidoParaUnaParte(""), "");
});

test("las skills pedidas llegan al ayudante con su ruta, y una que no existe se dice", () => {
	const hay = [{ nombre: "pantallas", ruta: "C:\\s\\pantallas\\SKILL.md" }, { nombre: "ventas", ruta: "C:\\s\\ventas\\SKILL.md" }];
	const r = skillsPedidas(["skill:pantallas", "pantallas", "otra"], hay);
	assert.deepEqual(r.elegidas.map((s) => s.nombre), ["pantallas"]);
	assert.deepEqual(r.faltan, ["otra"]);
	assert.match(pedidoDeSkills(r.elegidas), /read these skills whole.*- pantallas: C:\/s\/pantallas\/SKILL\.md/s);
	assert.equal(pedidoDeSkills([]), "");
});

test("el modelo que la persona nombra es quien lo hace, y el que nombra para revisar es quien revisa", () => {
	const de = (cita, papel = "hace", palabras = cita) => modeloNombrado(cita, palabras, papel)?.familia;
	assert.equal(de("Que lo haga GPT."), "gpt");
	assert.equal(de("que lo construya Claude"), "claude");
	assert.equal(de("Planifica tú y que lo construya GPT"), "gpt");
	assert.equal(de("que lo haga Claude y lo revise GPT"), "claude");
	assert.equal(de("que lo haga Claude y lo revise GPT", "revisa"), "gpt");
	assert.equal(de("Que lo haga GPT.", "revisa"), undefined, "quien construye no se revisa solo");
	assert.equal(de("Claude planifica, GPT construye"), "gpt");
	assert.equal(de("que lo haga Claude, que lo haga GPT"), undefined, "con dos nombres decide el reparto");
	assert.equal(de("no uses GPT"), undefined);
	assert.equal(de("hazlo en equipo"), undefined);
	assert.equal(de("que lo haga GPT", "hace", "hazlo tú"), undefined, "tiene que haberlo dicho");
});

test("el nombrado sale primero de lo que la persona asignó y, si no, de sus cuentas conectadas", () => {
	const reparto = {
		trabajador: { ocupa: "deepseek/deepseek-flash", respaldo: [{ ocupa: "openai-codex/gpt-6.1-terra", esfuerzo: "medium" }] },
		principal: { ocupa: "claude-bridge/claude-opus-5-6", esfuerzo: "high" },
	};
	const disponibles = ["deepseek/deepseek-flash", "openai-codex/gpt-6.2-sol", "openai-codex/gpt-6.1-terra", "claude-bridge/claude-opus-5-6", "claude-bridge/claude-sonnet-5-6"];
	const paso = (palabra, familia, d = disponibles) => pasoNombrado({ palabra, familia }, { fila: reparto.trabajador, reparto, disponibles: d });
	assert.deepEqual(paso("gpt", "gpt"), { ocupa: "openai-codex/gpt-6.1-terra", esfuerzo: "medium" });
	assert.equal(paso("claude", "claude").ocupa, "claude-bridge/claude-opus-5-6");
	assert.equal(paso("sonnet", "claude").ocupa, "claude-bridge/claude-sonnet-5-6");
	assert.equal(paso("gemini", "gemini"), undefined);
	assert.equal(paso("gpt", "gpt", ["deepseek/deepseek-flash"]), undefined, "sin su cuenta conectada no se puede");
});
