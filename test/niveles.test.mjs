import test from "node:test";
import assert from "node:assert/strict";
import { altoDe, conAlto, ESFUERZO_SIMPLE, NIVELES_SIMPLES, nombreDeFabrica, ponerNivel, PUESTOS_DEL_NIVEL, respaldosPara, escalonDe, resumenDelNivel, vistaDeNiveles, conNombreDeFabrica } from "../lib/niveles.ts";
import { NOMBRE_INICIAL, NOMBRE_VARIOS } from "../lib/editar-reparto.ts";

const p = (modelo, familia, extra = {}) => ({
	modelo,
	nombre: modelo.split("/")[1],
	tuberia: modelo.split("/")[0],
	via: "api",
	familia,
	familiaCorregida: false,
	imagenes: false,
	razonamiento: true,
	esfuerzos: ["off", "low", "medium", "high"],
	saleDelEquipo: true,
	nuevo: false,
	...extra,
});
const conPrecio = (entrada, salida) => ({ precio: { entrada, salida, deLista: false } });

test("tres niveles: el alto hace el trabajo, el medio revisa y el bajo ayuda, con sus puestos", () => {
	assert.deepEqual(NIVELES_SIMPLES.map((n) => n.id), ["alto", "medio", "bajo"]);
	assert.deepEqual(PUESTOS_DEL_NIVEL.alto, ["principal"]);
	assert.deepEqual(PUESTOS_DEL_NIVEL.medio, ["verificador"]);
	assert.deepEqual(PUESTOS_DEL_NIVEL.bajo, ["explorador", "trabajador", "redactor", "nombrador", "consulta"]);
	assert.deepEqual(Object.values(ESFUERZO_SIMPLE), ["low", "medium", "high"]);
});

test("poner un nivel deja todos sus puestos con el mismo modelo, esfuerzo y respaldo; el Redactor sin esfuerzo y el tope se conserva", () => {
	const a = { activo: "X", repartos: { X: { explorador: { ocupa: "a/viejo", esfuerzo: "low", respaldo: [], tope: 500_000 }, verificador: { ocupa: "v/uno", respaldo: [] } } }, familias: {}, fijados: {} };
	const b = ponerNivel(a, "X", "bajo", { ocupa: "d/flash", esfuerzo: "medium" }, [{ ocupa: "c/sonnet" }]);
	for (const puesto of PUESTOS_DEL_NIVEL.bajo) {
		const f = b.repartos.X[puesto];
		assert.equal(f.ocupa, "d/flash", puesto);
		assert.deepEqual(f.respaldo.map((x) => x.ocupa), ["c/sonnet"], puesto);
		assert.equal(f.esfuerzo, puesto === "redactor" ? undefined : "medium", puesto);
		assert.equal(f.respaldo[0].esfuerzo, puesto === "redactor" ? undefined : "medium", puesto);
	}
	assert.equal(b.repartos.X.explorador.tope, 500_000, "el tope puesto a mano se queda");
	assert.equal(b.repartos.X.verificador.ocupa, "v/uno", "los otros niveles no cambian");
	assert.equal(a.repartos.X.explorador.ocupa, "a/viejo", "el original no cambia");
	const c = ponerNivel(b, "X", "alto", { ocupa: "c/opus", esfuerzo: "medium" });
	assert.deepEqual(c.repartos.X.principal, { ocupa: "c/opus", esfuerzo: "medium", respaldo: [] }, "el alto queda guardado en la asignación, sin respaldo");
});

test("el resumen de un nivel dice quién lo ocupa y avisa si sus puestos no coinciden", () => {
	const r = { verificador: { ocupa: "g/sol", esfuerzo: "medium", respaldo: [] }, explorador: { ocupa: "d/flash", esfuerzo: "low", respaldo: [] }, trabajador: { ocupa: "d/flash", esfuerzo: "medium", respaldo: [] } };
	assert.deepEqual(resumenDelNivel(r, "medio"), { ocupa: "g/sol", esfuerzo: "medium", varia: false });
	const bajo = resumenDelNivel(r, "bajo");
	assert.equal(bajo.ocupa, "d/flash", "manda el Trabajador");
	assert.equal(bajo.esfuerzo, "medium");
	assert.equal(bajo.varia, true, "explorador con otro esfuerzo y puestos sin fila");
	const igual = ponerNivel({ repartos: { X: r } }, "X", "bajo", { ocupa: "d/flash", esfuerzo: "low" });
	assert.equal(resumenDelNivel(igual.repartos.X, "bajo").varia, false);
	assert.deepEqual(resumenDelNivel(r, "alto", { ocupa: "c/opus", esfuerzo: "high" }), { ocupa: "c/opus", esfuerzo: "high", varia: false }, "el alto es el de la barra");
	assert.equal(resumenDelNivel({}, "medio").ocupa, undefined, "sin fila: el de la conversación");
});

test("los escalones de Claude y ChatGPT: tope, fuerte, intermedio y liviano", () => {
	assert.equal(escalonDe("claude-bridge/claude-fable-5-2"), "tope");
	assert.equal(escalonDe("claude-bridge/claude-opus-5-5"), "fuerte");
	assert.equal(escalonDe("claude-bridge/claude-sonnet-5-5"), "intermedio");
	assert.equal(escalonDe("claude-bridge/claude-haiku-5-5"), "liviano");
	assert.equal(escalonDe("openai-codex/gpt-6.3-astra"), "tope");
	assert.equal(escalonDe("openai-codex/gpt-6.2-sol"), "fuerte");
	assert.equal(escalonDe("openai-codex/gpt-6.1-terra"), "intermedio");
	assert.equal(escalonDe("openai-codex/gpt-6-luna"), "liviano");
	assert.equal(escalonDe("deepseek/deepseek-flash"), undefined, "otros proveedores no tienen escalones fijos");
});

test("el respaldo reparte entre suscripciones: el Bajo pasa primero a la que no conversa, con esfuerzo alto porque construye", () => {
	const lista = [p("c/fable", "claude", conPrecio(15, 75)), p("c/opus", "claude", conPrecio(5, 25)), p("c/sonnet", "claude", conPrecio(3, 15)), p("c/haiku", "claude", conPrecio(1, 5)), p("g/astra", "gpt", conPrecio(8, 40)), p("g/sol", "gpt", conPrecio(2, 10)), p("g/terra", "gpt", conPrecio(1, 5)), p("g/luna", "gpt", conPrecio(0.1, 0.5)), p("d/flash", "deepseek", conPrecio(0.3, 1.2))];
	assert.deepEqual(respaldosPara("bajo", "d/flash", lista, "c/opus"), [{ ocupa: "g/terra", esfuerzo: "high" }, { ocupa: "c/sonnet", esfuerzo: "high" }], "conversando con Claude, primero el intermedio de ChatGPT");
	assert.deepEqual(respaldosPara("bajo", "d/flash", lista, "g/sol").map((x) => x.ocupa), ["c/sonnet", "g/terra"], "conversando con ChatGPT, primero Sonnet");
	assert.deepEqual(respaldosPara("medio", "g/sol", lista, "c/opus"), [{ ocupa: "c/opus" }], "el Medio se respalda con el fuerte de otra suscripción");
	assert.deepEqual(respaldosPara("medio", "c/opus", lista, "c/opus"), [{ ocupa: "g/sol" }], "nunca el tope (Astra ni Fable)");
	assert.deepEqual(respaldosPara("alto", "c/opus", lista), [], "el alto no lleva respaldo");
	const sinIntermedios = [p("d/flash", "deepseek"), p("g/luna", "gpt", conPrecio(0.1, 0.5)), p("q/qwen", "qwen", conPrecio(0.5, 2))];
	assert.deepEqual(respaldosPara("bajo", "d/flash", sinIntermedios), [{ ocupa: "q/qwen" }], "sin intermedios, el más barato que no sea liviano ni tope");
	assert.deepEqual(respaldosPara("bajo", "c/sonnet", [p("c/sonnet", "claude"), p("c/opus", "claude")]), [], "sin otra familia, sin respaldo");
	assert.deepEqual(respaldosPara("bajo", "d/flash", [p("d/flash", "deepseek"), p("g/terra", "gpt", { pausa: Date.now() + 60_000 })]), [], "un modelo en pausa no respalda");
	const r = ponerNivel(undefined, "X", "bajo", { ocupa: "d/flash", esfuerzo: "high" }, respaldosPara("bajo", "d/flash", lista, "c/opus")).repartos.X;
	assert.deepEqual(r.trabajador.respaldo, [{ ocupa: "g/terra", esfuerzo: "high" }, { ocupa: "c/sonnet", esfuerzo: "high" }], "cada respaldo con su propio esfuerzo");
	assert.deepEqual(r.redactor.respaldo, [{ ocupa: "g/terra" }, { ocupa: "c/sonnet" }], "el Redactor, sin esfuerzo");
});

test("el nombre de fábrica dice si usa uno o varios proveedores", () => {
	assert.equal(NOMBRE_INICIAL, "Un proveedor");
	assert.equal(NOMBRE_VARIOS, "Varios proveedores");
	assert.equal(nombreDeFabrica({ explorador: { ocupa: "claude-bridge/claude-sonnet-5-5", respaldo: [] } }), NOMBRE_INICIAL);
	assert.equal(nombreDeFabrica({ explorador: { ocupa: "claude-bridge/claude-sonnet-5-5", respaldo: [{ ocupa: "deepseek/deepseek-flash" }] } }), NOMBRE_VARIOS);
});

test("la vista de niveles dice el nombre legible, si un nivel trabaja con su respaldo y si está en pausa", () => {
	const r = { verificador: { ocupa: "g/sol", esfuerzo: "medium", respaldo: [{ ocupa: "c/opus" }] }, trabajador: { ocupa: "d/flash", respaldo: [] } };
	const filas = [
		{ id: "verificador", modo: "propia", pasos: [{ ocupa: "g/sol", usado: false, salto: { motivo: "pausa" } }, { ocupa: "c/opus", usado: true }] },
		{ id: "trabajador", modo: "propia", pasos: [{ ocupa: "d/flash", usado: false, salto: { motivo: "tope" } }] },
	];
	const nombres = { "g/sol": "GPT-6.2 Sol", "c/opus": "Claude Opus 5.5", "d/flash": "DeepSeek Flash" };
	const v = vistaDeNiveles(r, { ocupa: "c/opus", esfuerzo: "medium" }, filas, (m) => nombres[m]);
	assert.deepEqual(v.map((n) => n.nombre), ["Claude Opus 5.5", "GPT-6.2 Sol", "DeepSeek Flash"]);
	assert.equal(v[1].usando, "Claude Opus 5.5", "el medio trabaja con su respaldo");
	assert.equal(v[2].enPausa, true, "el bajo no tiene a nadie disponible");
	assert.equal(v[0].enPausa, false);
});

test("un nombre de fábrica sigue a lo que usa la asignación; uno puesto por la persona no cambia", () => {
	const a = { activo: "Un proveedor", repartos: { "Un proveedor": { trabajador: { ocupa: "claude-bridge/claude-sonnet-5-5", respaldo: [{ ocupa: "deepseek/deepseek-flash" }] } } }, fijados: { "C:/x": "Un proveedor" } };
	const b = conNombreDeFabrica(a, "Un proveedor");
	assert.equal(b.activo, "Varios proveedores");
	assert.equal(b.fijados["C:/x"], "Varios proveedores", "lo fijado sigue al nombre");
	assert.equal(conNombreDeFabrica({ ...a, repartos: { ...a.repartos, "Varios proveedores": {} } }, "Un proveedor").activo, "Un proveedor", "si el otro nombre ya existe, no se pisa");
	assert.equal(conNombreDeFabrica({ activo: "Ahorro", repartos: { Ahorro: a.repartos["Un proveedor"] } }, "Ahorro").activo, "Ahorro");
});

test("el Alto de la asignación vigente es el modelo con que arranca la barra, y cambiar la barra cambia el Alto", () => {
	const a = { activo: "Varios proveedores", repartos: { "Varios proveedores": { principal: { ocupa: "claude-bridge/claude-opus-5-5", esfuerzo: "medium", respaldo: [] }, verificador: { ocupa: "openai-codex/gpt-6.2-sol" } } } };
	assert.deepEqual(altoDe(a, "C:/x"), { ocupa: "claude-bridge/claude-opus-5-5", esfuerzo: "medium" });
	assert.equal(altoDe(undefined, "C:/x"), undefined);
	assert.equal(conAlto(a, "C:/x", { ocupa: "claude-bridge/claude-opus-5-5", esfuerzo: "medium" }), undefined, "sin cambio no se escribe");
	const b = conAlto(a, "C:/x", { ocupa: "deepseek/deepseek-flash", esfuerzo: "high" });
	assert.deepEqual(b.repartos["Varios proveedores"].principal, { ocupa: "deepseek/deepseek-flash", esfuerzo: "high", respaldo: [] });
	assert.deepEqual(b.repartos["Varios proveedores"].verificador, { ocupa: "openai-codex/gpt-6.2-sol" }, "los demás niveles no cambian");
	assert.equal(a.repartos["Varios proveedores"].principal.ocupa, "claude-bridge/claude-opus-5-5", "no toca el original");
	const c = conAlto(a, "C:/x", { ocupa: "claude-bridge/claude-opus-5-5" });
	assert.equal(c, undefined, "sin esfuerzo nuevo, conserva el guardado");
});
