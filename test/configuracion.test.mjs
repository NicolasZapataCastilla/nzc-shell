import test from "node:test";
import assert from "node:assert/strict";
import { aplicarConfiguracion, lineaDelPuesto, repartoDondeSeGuarda, tarjetas } from "../lib/configuracion.ts";
import { fichas } from "../lib/orquestacion.ts";

test("una tarjeta por puesto que existe, en orden de nivel, con los de Servicio juntos", () => {
	const t = tarjetas(fichas([]));
	assert.deepEqual(t.map((x) => x.id), ["principal", "verificador", "explorador", "trabajador", "servicio"]);
	assert.deepEqual(t.find((x) => x.id === "servicio").puestos, ["redactor", "nombrador", "consulta"]);
	assert.match(t[0].hace, /^Conversa contigo/);
	assert.equal(t[3].conviene, "Barato y obediente.");
});

test("un puesto de un entorno local suma su tarjeta, con su descripción", () => {
	const local = { id: "redactora", nombre: "redactora", descripcion: "Escribe los borradores.", nivel: "ejecucion", archivo: "x.md" };
	const t = tarjetas(fichas([local]));
	const suya = t.find((x) => x.id === "redactora");
	assert.ok(suya, "aparece la tarjeta del puesto local");
	assert.equal(suya.hace, "Escribe los borradores.");
	assert.equal(suya.conviene, "Barato y obediente.");
	assert.ok(t.indexOf(suya) < t.findIndex((x) => x.id === "servicio"), "va con los de su nivel, antes de Servicio");
});

test("sin reparto, guarda «Diario» activo; el Principal no tiene fila y el Redactor no lleva esfuerzo", () => {
	const t = tarjetas(fichas([]));
	const a = aplicarConfiguracion(undefined, t, {
		principal: { ocupa: "a/grande", esfuerzo: "high" },
		verificador: { ocupa: "b/otro", esfuerzo: "medium" },
		explorador: { ocupa: "a/chico", esfuerzo: "low" },
		trabajador: { ocupa: "a/chico", esfuerzo: "low" },
		servicio: { ocupa: "a/chico", esfuerzo: "low" },
	});
	assert.equal(a.activo, "Diario");
	const d = a.repartos.Diario;
	assert.equal(d.principal, undefined);
	assert.deepEqual(d.verificador, { ocupa: "b/otro", esfuerzo: "medium", respaldo: [] });
	assert.equal(d.redactor.esfuerzo, undefined);
	assert.equal(d.nombrador.esfuerzo, "low");
	assert.equal(d.consulta.ocupa, "a/chico");
});

test("con un reparto activo, lo actualiza y conserva respaldos, topes, familias y fijados", () => {
	const antes = {
		activo: "Ahorro",
		repartos: { Ahorro: { explorador: { ocupa: "a/viejo", esfuerzo: "low", respaldo: [{ ocupa: "b/otro" }], tope: 500_000 } }, Diario: {} },
		familias: { "a/viejo": "a" },
		fijados: { "C:/x": "Diario" },
	};
	assert.equal(repartoDondeSeGuarda(antes), "Ahorro");
	const t = tarjetas(fichas([])).filter((x) => x.id === "explorador");
	const a = aplicarConfiguracion(antes, t, { explorador: { ocupa: "a/nuevo", esfuerzo: "medium" } });
	assert.deepEqual(a.repartos.Ahorro.explorador, { ocupa: "a/nuevo", esfuerzo: "medium", respaldo: [{ ocupa: "b/otro" }], tope: 500_000 });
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
