import test from "node:test";
import { borrar } from "../lib/borrar.ts";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { activar, borrarReparto, cambiarArchivoReparto, copiarReparto, desfijar, fijar, motivoNombre, NOMBRE_INICIAL, ponerPaso, ponerTope, quitarFila, quitarPaso, renombrar, subirPaso } from "../lib/editar-reparto.ts";
import { fichaEnMarkdown, fichas, FICHAS, modeloCorto, saltoCorto, topeCorto, vistaDelReparto } from "../lib/orquestacion.ts";
import { esfuerzosAdmitidos } from "../lib/reglas-reparto.ts";
import { leerArchivoReparto, repartoInicialClaude, repartoVigente } from "../lib/reparto.ts";

const base = () => ({ activo: "Diario", repartos: { Diario: { explorador: { ocupa: "a/uno", esfuerzo: "low", respaldo: [{ ocupa: "b/dos" }, { ocupa: "c/tres" }] } }, Ahorro: {} }, familias: {}, fijados: { "C:/Trabajo": "Ahorro" } });

test("quién ocupa: poner, agregar respaldo (hasta 4), subir y quitar, sin tocar el original", () => {
	const a = base();
	const b = ponerPaso(a, "Diario", "Explorador", 0, { ocupa: "z/nuevo", esfuerzo: "high" });
	assert.equal(b.repartos.Diario.explorador.ocupa, "z/nuevo");
	assert.equal(b.repartos.Diario.explorador.esfuerzo, "high");
	assert.equal(a.repartos.Diario.explorador.ocupa, "a/uno", "el original no cambia");
	let c = ponerPaso(a, "Diario", "explorador", 3, { ocupa: "d/cuatro" });
	c = ponerPaso(c, "Diario", "explorador", 4, { ocupa: "e/cinco" });
	c = ponerPaso(c, "Diario", "explorador", 5, { ocupa: "f/seis" });
	assert.deepEqual(c.repartos.Diario.explorador.respaldo.map((p) => p.ocupa), ["b/dos", "c/tres", "d/cuatro", "e/cinco"], "no pasa de 4");
	const sub = subirPaso(a, "Diario", "explorador", 1);
	assert.equal(sub.repartos.Diario.explorador.ocupa, "b/dos", "el primero del respaldo sube a ocupar");
	assert.deepEqual(sub.repartos.Diario.explorador.respaldo.map((p) => p.ocupa), ["a/uno", "c/tres"]);
	assert.equal(sub.repartos.Diario.explorador.respaldo[0].esfuerzo, "low", "cada paso conserva su esfuerzo");
	const q0 = quitarPaso(a, "Diario", "explorador", 0);
	assert.equal(q0.repartos.Diario.explorador.ocupa, "b/dos", "quitar a quien ocupa sube el primero del respaldo");
	const q2 = quitarPaso(a, "Diario", "explorador", 2);
	assert.deepEqual(q2.repartos.Diario.explorador.respaldo.map((p) => p.ocupa), ["b/dos"]);
	const solo = quitarPaso(quitarPaso(quitarPaso(a, "Diario", "explorador", 2), "Diario", "explorador", 1), "Diario", "explorador", 0);
	assert.equal(solo.repartos.Diario.explorador, undefined, "sin respaldo, quitar al último deja el puesto sin fila");
});

test("sin fila se crea con el modelo; sin archivo se crea el reparto inicial y queda activo", () => {
	const a = ponerPaso(undefined, NOMBRE_INICIAL, "trabajador", 2, { ocupa: "p/m" });
	assert.equal(a.activo, NOMBRE_INICIAL);
	assert.deepEqual(a.repartos[NOMBRE_INICIAL].trabajador, { ocupa: "p/m", respaldo: [] });
	assert.equal(quitarFila(a, NOMBRE_INICIAL, "trabajador").repartos[NOMBRE_INICIAL].trabajador, undefined);
});

test("el tope: uno propio o el de su nivel", () => {
	const a = ponerTope(base(), "Diario", "explorador", 500_000);
	assert.equal(a.repartos.Diario.explorador.tope, 500_000);
	assert.equal("tope" in ponerTope(a, "Diario", "explorador", undefined).repartos.Diario.explorador, false);
});

test("repartos con nombre: crear copiando, renombrar con sus fijados, borrar y el último no se borra", () => {
	const a = base();
	assert.equal(motivoNombre(a, "diario"), 'Ya hay una asignación llamada "diario".');
	assert.equal(motivoNombre(a, "  "), "El nombre está vacío.");
	assert.match(motivoNombre(a, "x".repeat(31)), /pasa de 30/);
	assert.equal(motivoNombre(a, "Fino"), undefined);
	const c = copiarReparto(a, "Diario", "Fino");
	assert.equal(c.activo, "Fino");
	assert.deepEqual(c.repartos.Fino, a.repartos.Diario);
	c.repartos.Fino.explorador.ocupa = "otro/m";
	assert.equal(c.repartos.Diario.explorador.ocupa, "a/uno", "la copia no comparte filas con el original");
	const r = renombrar(a, "Ahorro", "Barato");
	assert.deepEqual(Object.keys(r.repartos), ["Diario", "Barato"], "conserva el orden");
	assert.equal(r.fijados["C:/Trabajo"], "Barato", "la carpeta fijada sigue al reparto");
	assert.equal(renombrar(a, "Diario", "Base").activo, "Base", "el activo sigue al reparto");
	const b = borrarReparto(a, "Ahorro");
	assert.equal(b.repartos.Ahorro, undefined);
	assert.equal(b.fijados["C:/Trabajo"], undefined, "las carpetas fijadas a él se sueltan");
	const b2 = borrarReparto(a, "Diario");
	assert.equal(b2.activo, "Ahorro", "al borrar el activo pasa a serlo el que queda");
	assert.deepEqual(Object.keys(borrarReparto(b2, "Ahorro").repartos), ["Ahorro"], "el último no se borra");
	assert.equal(activar(a, "Ahorro").activo, "Ahorro");
	assert.equal(activar(a, "NoExiste").activo, "Diario");
});

test("fijar y soltar una carpeta: manda en ella y en las de adentro; soltar vuelve al activo", () => {
	const a = fijar(base(), "C:\\Proyectos\\Ejemplo", "Ahorro");
	assert.equal(repartoVigente(a, "c:/proyectos/ejemplo/parte1").nombre, "Ahorro");
	const reemplazo = fijar(a, "c:/proyectos/ejemplo", "Diario");
	assert.equal(Object.values(reemplazo.fijados).filter((x) => x === "Diario").length, 1, "la misma carpeta escrita distinto no se duplica");
	assert.equal(repartoVigente(desfijar(a, "C:/Proyectos/Ejemplo"), "C:/Proyectos/Ejemplo").nombre, "Diario");
	assert.equal(fijar(base(), "C:/x", "NoExiste").fijados["C:/x"], undefined);
});

test("cambiar el archivo lo vuelve a leer antes de escribir: no pisa lo que guardó otra pestaña", () => {
	const dir = mkdtempSync(join(tmpdir(), "orq-"));
	try {
		cambiarArchivoReparto(dir, () => repartoInicialClaude());
		cambiarArchivoReparto(dir, (a) => ponerPaso(a, NOMBRE_INICIAL, "verificador", 2, { ocupa: "otra/m" }));
		cambiarArchivoReparto(dir, (a) => ponerTope(a, NOMBRE_INICIAL, "explorador", 1_000_000));
		const a = leerArchivoReparto(dir);
		assert.equal(a.repartos[NOMBRE_INICIAL].verificador.respaldo.at(-1).ocupa, "otra/m");
		assert.equal(a.repartos[NOMBRE_INICIAL].explorador.tope, 1_000_000);
	} finally { borrar(dir, { carpeta: true }); }
});

const lecturas = (extra = {}) => ({ pausa: () => undefined, cupo: () => undefined, esLocal: () => false, sensible: false, conectados: ["claude-bridge/claude-opus-5-6", "claude-bridge/claude-sonnet-5-6"], ...extra });

test("la vista: cada puesto en su nivel, con lo que lo ocupa y a quién se le pediría", () => {
	const v = vistaDelReparto(repartoInicialClaude(), "C:/x", [], lecturas());
	assert.equal(v.nombre, NOMBRE_INICIAL);
	assert.deepEqual(v.filas.map((f) => f.id), ["principal", "planificador", "verificador", "refutador", "examinador", "vigia", "explorador", "trabajador", "redactor", "nombrador", "consulta"]);
	const de = (id) => v.filas.find((f) => f.id === id);
	assert.equal(de("principal").modo, "barra");
	assert.equal(de("planificador").modo, "apagado");
	assert.equal(de("refutador").modo, "apagado", "sin archivo de puesto, apagado");
	assert.equal(de("trabajador").modo, "conversacion");
	assert.equal(de("explorador").modo, "propia");
	assert.deepEqual(de("explorador").pasos.map((p) => [p.ocupa, p.usado]), [["claude-bridge/claude-sonnet-5-6", true]]);
	assert.equal(de("explorador").tope, 2_000_000);
	assert.equal(de("explorador").topePropio, false);
	assert.equal(de("redactor").soloModelo, true);
	assert.match(de("redactor").sinFila, /si no, el de la conversación/, "sin fila, el Redactor usa su modelo por defecto de Memoriam");
	assert.equal(de("nombrador").sinFila, undefined);
	assert.equal(v.fichas.length, FICHAS.length);
	assert.deepEqual(v.avisos, []);
});

test("la vista con el cupo en el aviso: Ejecución deja la cuenta si su fila tiene otra libre, y Control no; con pausa, el salto dice hasta cuándo", () => {
	const hasta = new Date(2026, 10, 22, 14, 30).getTime();
	const v = vistaDelReparto(repartoInicialClaude(), "C:/x", [], lecturas({ cupo: () => "aviso", pausa: (m) => (m.endsWith("opus-5-6") ? hasta : undefined) }));
	const ex = v.filas.find((f) => f.id === "explorador");
	assert.deepEqual(ex.pasos.map((p) => p.salto?.motivo), [undefined], "con una sola cuenta no hay a dónde ir: sigue en ella");
	assert.equal(ex.pasos[0].usado, true);
	const ve = v.filas.find((f) => f.id === "verificador");
	assert.equal(saltoCorto(ve.pasos[0].salto), "pausa 14:30");
	assert.equal(ve.pasos[1].usado, true, "Control sigue en el aviso; el de Opus está en pausa y pasa al respaldo");
	const conOtra = { activo: "D", repartos: { D: { explorador: { ocupa: "claude-bridge/claude-sonnet-5-5", respaldo: [{ ocupa: "otra/gpt-x" }] } } }, familias: {}, fijados: {} };
	const v2 = vistaDelReparto(conOtra, "C:/x", [], lecturas({ cupo: (m) => (m.startsWith("claude-bridge/") ? "aviso" : "libre"), conectados: ["claude-bridge/claude-sonnet-5-5", "otra/gpt-x"] }));
	const ex2 = v2.filas.find((f) => f.id === "explorador");
	assert.deepEqual(ex2.pasos.map((p) => p.salto?.motivo), ["aviso", undefined], "con otra cuenta libre en su fila, la deja");
	assert.equal(ex2.pasos[1].usado, true);
});

test("la vista en una carpeta sensible y con dos familias conectadas", () => {
	const s = vistaDelReparto(repartoInicialClaude(), "C:/x", [], lecturas({ sensible: true }));
	assert.equal(s.sensible, true);
	assert.equal(s.filas.find((f) => f.id === "explorador").pasos[0].salto.motivo, "sensible");
	assert.equal(saltoCorto({ motivo: "sensible" }), "no local");
	const dos = vistaDelReparto(repartoInicialClaude(), "C:/x", [], lecturas({ conectados: ["claude-bridge/claude-opus-5-6", "claude-bridge/claude-sonnet-5-6", "tuberia-falsa/falsa-alfa"] }));
	assert.deepEqual(dos.avisos, [], "una asignación de un solo proveedor no avisa que el Verificador no cambia de familia");
	const mezcla = { activo: "Varios", repartos: { Varios: { verificador: { ocupa: "claude-bridge/claude-opus-5-5" }, explorador: { ocupa: "tuberia-falsa/falsa-alfa" } }, Otra: { explorador: { ocupa: "x/nada" } } }, familias: {}, fijados: {} };
	const tres = vistaDelReparto(mezcla, "C:/x", [], lecturas({ conectados: ["claude-bridge/claude-opus-5-5", "tuberia-falsa/falsa-alfa"] }));
	assert.equal(tres.avisos.length, 1, "solo avisa de la asignación en uso");
	assert.match(tres.avisos[0], /^Varios: el Medio solo tiene modelos de un proveedor/);
});

test("la vista con un reparto fijado y un puesto de un entorno local", () => {
	const a = fijar(base(), "C:/Trabajo", "Diario");
	const locales = [{ id: "maquetador", nombre: "maquetador", descripcion: "Arma maquetas", nivel: "ejecucion", herramientas: ["read", "write"], archivo: "C:/pi/agents/maquetador.md" }, { id: "estratega", nombre: "estratega", descripcion: "Piensa", nivel: "direccion", archivo: "x" }];
	const v = vistaDelReparto({ ...a, repartos: { ...a.repartos, Diario: { ...a.repartos.Diario, trabajador: { ocupa: "p/barato", respaldo: [] } } } }, "C:/Trabajo/sub", locales, lecturas());
	assert.equal(v.nombre, "Diario");
	assert.equal(v.fijadoAqui, "C:/Trabajo");
	const m = v.filas.find((f) => f.id === "maquetador");
	assert.equal(m.modo, "hereda");
	assert.equal(m.hereda, "Trabajador");
	assert.equal(m.pasos[0].ocupa, "p/barato");
	const e = v.filas.find((f) => f.id === "estratega");
	assert.equal(e.modo, "barra", "Dirección hereda del Principal: el de la barra");
	assert.deepEqual(fichas(locales).filter((f) => f.estado === "local").map((f) => f.nombre), ["Estratega", "Maquetador"]);
	const md = fichaEnMarkdown(fichas(locales).find((f) => f.id === "maquetador"), locales[0]);
	assert.match(md, /# Maquetador/);
	assert.match(md, /Hereda del Trabajador/);
	assert.match(md, /`write`/);
	assert.match(md, /maquetador\.md/);
});

test("textos cortos de la fila y los esfuerzos que admite cada modelo", () => {
	assert.equal(modeloCorto("claude-bridge/claude-haiku-5-5"), "haiku 5.5");
	assert.equal(modeloCorto("tuberia-falsa/falsa-alfa"), "falsa-alfa");
	assert.equal(modeloCorto("openrouter/qwen/qwen3-coder"), "qwen/qwen3-coder");
	assert.equal(topeCorto(200_000), "200 k");
	assert.equal(topeCorto(2_000_000), "2 M");
	assert.equal(topeCorto(1_500_000), "1.5 M");
	assert.deepEqual(esfuerzosAdmitidos({ reasoning: false }), ["off"]);
	assert.deepEqual(esfuerzosAdmitidos({ reasoning: true }), ["off", "minimal", "low", "medium", "high"]);
	assert.deepEqual(esfuerzosAdmitidos({ reasoning: true, thinkingLevelMap: { minimal: null, xhigh: "x" } }), ["off", "low", "medium", "high", "xhigh"]);
});

test("la ficha del Verificador se entiende sin la jerga del método", () => {
	const f = FICHAS.find((x) => x.id === "verificador");
	assert.doesNotMatch(`${f.proposito} ${f.exige}`, /tumbar|lentes|familia que el autor/);
	assert.match(f.exige, /otra familia que el que hizo el trabajo/);
});
