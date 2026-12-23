import test from "node:test";
import assert from "node:assert/strict";
import { aplicarConfiguracion, lineaDelPuesto, repartoDondeSeGuarda, tarjetas } from "../lib/configuracion.ts";

test("tres tarjetas, una por nivel, con los puestos de cada uno", () => {
	const t = tarjetas();
	assert.deepEqual(t.map((x) => x.id), ["alto", "medio", "bajo"]);
	assert.deepEqual(t.map((x) => x.nivel), ["direccion", "control", "ejecucion"], "el nivel guía la sugerencia");
	assert.deepEqual(t[2].puestos, ["explorador", "trabajador", "redactor", "nombrador", "consulta"]);
	assert.match(t[0].hace, /^Conversa contigo/);
	assert.equal(t[2].conviene, "Barato y obediente.");
	assert.equal(t[0].titulo, "Alto · decide y hace el trabajo");
});

test("sin asignación y con un solo proveedor, guarda «Un proveedor» con el Alto guardado y el Redactor sin esfuerzo", () => {
	const a = aplicarConfiguracion(undefined, tarjetas(), {
		alto: { ocupa: "claude-bridge/claude-opus-5-5", esfuerzo: "high" },
		medio: { ocupa: "claude-bridge/claude-sonnet-5-5", esfuerzo: "medium" },
		bajo: { ocupa: "claude-bridge/claude-sonnet-5-5", esfuerzo: "low" },
	});
	assert.equal(a.activo, "Un proveedor");
	const d = a.repartos["Un proveedor"];
	assert.deepEqual(d.principal, { ocupa: "claude-bridge/claude-opus-5-5", esfuerzo: "high", respaldo: [] });
	assert.deepEqual(d.verificador, { ocupa: "claude-bridge/claude-sonnet-5-5", esfuerzo: "medium", respaldo: [] });
	assert.equal(d.redactor.esfuerzo, undefined);
	assert.equal(d.nombrador.esfuerzo, "low");
	assert.equal(d.consulta.ocupa, "claude-bridge/claude-sonnet-5-5");
});

test("con varios proveedores se llama «Varios proveedores» y lleva los respaldos que recibe", () => {
	const a = aplicarConfiguracion(undefined, tarjetas(), { alto: { ocupa: "claude-bridge/claude-opus-5-5" }, medio: { ocupa: "openai-codex/gpt-6.2-sol", esfuerzo: "medium" }, bajo: { ocupa: "deepseek/deepseek-flash" } }, { medio: [{ ocupa: "claude-bridge/claude-opus-5-5" }] });
	assert.equal(a.activo, "Varios proveedores");
	assert.deepEqual(a.repartos["Varios proveedores"].verificador.respaldo, [{ ocupa: "claude-bridge/claude-opus-5-5", esfuerzo: "medium" }]);
	assert.equal(a.repartos["Un proveedor"], undefined);
});

test("con una asignación activa de otro nombre, la actualiza y conserva topes, familias y fijados", () => {
	const antes = {
		activo: "Ahorro",
		repartos: { Ahorro: { explorador: { ocupa: "a/viejo", esfuerzo: "low", respaldo: [{ ocupa: "b/otro" }], tope: 500_000 } }, Otra: {} },
		familias: { "a/viejo": "a" },
		fijados: { "C:/x": "Otra" },
	};
	assert.equal(repartoDondeSeGuarda(antes), "Ahorro");
	const t = tarjetas().filter((x) => x.id === "bajo");
	const a = aplicarConfiguracion(antes, t, { bajo: { ocupa: "a/nuevo", esfuerzo: "medium" } });
	assert.equal(a.activo, "Ahorro", "un nombre puesto por la persona no cambia");
	assert.deepEqual(a.repartos.Ahorro.explorador, { ocupa: "a/nuevo", esfuerzo: "medium", respaldo: [], tope: 500_000 });
	assert.deepEqual(a.familias, antes.familias);
	assert.deepEqual(a.fijados, antes.fijados);
	assert.equal(antes.repartos.Ahorro.explorador.ocupa, "a/viejo", "no toca el archivo que recibe");
});

test("cada encargo dice con qué modelo y esfuerzo corre el puesto, y si es el de la conversación", () => {
	assert.equal(lineaDelPuesto("Verificador", "Claude Opus 5.5", "medium", false), "▸ Verificador con Claude Opus 5.5 · medio");
	assert.equal(lineaDelPuesto("Verificador", "Claude Fable 5.2", "high", true), "▸ Verificador con Claude Fable 5.2 · alto (el de tu conversación: no tiene uno asignado)");
	assert.equal(lineaDelPuesto("Explorador", "modelo-local", "off", false), "▸ Explorador con modelo-local");
	assert.equal(lineaDelPuesto("Explorador", "modelo-local", undefined, false), "▸ Explorador con modelo-local");
});
