import test from "node:test";
import assert from "node:assert/strict";
import { huellaDeEncargo, RegistroDeEncargos } from "../lib/encargos.ts";

test("huellaDeEncargo: igual sin importar espacios, mayúsculas ni orden de archivos; distinta si cambia algo", () => {
	const a = huellaDeEncargo("Explorador", "Mapea  el módulo de pagos\n", ["b.ts", "A.ts"]);
	assert.equal(a, huellaDeEncargo("Explorador", "mapea el módulo de pagos", ["a.ts", "b.ts"]));
	assert.notEqual(a, huellaDeEncargo("Trabajador", "mapea el módulo de pagos", ["a.ts", "b.ts"]));
	assert.notEqual(a, huellaDeEncargo("Explorador", "mapea el módulo de caja", ["a.ts", "b.ts"]));
	assert.notEqual(a, huellaDeEncargo("Explorador", "mapea el módulo de pagos", ["a.ts"]));
});

test("registro: uno igual en curso no se lanza; terminado bien y sin cambios devuelve el informe; con cambios se lanza", () => {
	const r = new RegistroDeEncargos();
	const h = huellaDeEncargo("Explorador", "mapea pagos");
	assert.deepEqual(r.decidir(h, "git1"), { lanzar: true });
	r.empezar(h, 1000);
	assert.deepEqual(r.decidir(h, "git1"), { lanzar: false, motivo: "en curso", hora: 1000 });
	const informe = { ok: true, texto: "el mapa" };
	r.terminar(h, informe, "git1", 2000);
	assert.deepEqual(r.decidir(h, "git1"), { lanzar: false, motivo: "repetido", hora: 2000, resultado: informe });
	assert.deepEqual(r.decidir(h, "git2"), { lanzar: true }, "el trabajo cambió");
	assert.deepEqual(r.decidir(h, undefined), { lanzar: true }, "sin Git no se puede saber");
});

test("registro: un encargo que falló se puede repetir, y uno cortado no queda en curso", () => {
	const r = new RegistroDeEncargos();
	const h = huellaDeEncargo("Explorador", "mapea pagos");
	r.empezar(h);
	r.terminar(h, { ok: false, texto: "" }, "git1");
	assert.deepEqual(r.decidir(h, "git1"), { lanzar: true });
	const h2 = huellaDeEncargo("Explorador", "mapea caja");
	r.empezar(h2);
	r.soltar(h2);
	assert.deepEqual(r.decidir(h2, "git1"), { lanzar: true });
});

test("registro: guarda como mucho 50 encargos, y se olvidan los más viejos", () => {
	const r = new RegistroDeEncargos();
	const huellas = Array.from({ length: 51 }, (_, i) => huellaDeEncargo("Explorador", `tarea ${i}`));
	for (const h of huellas) r.empezar(h);
	assert.deepEqual(r.decidir(huellas[0], "x"), { lanzar: true });
	assert.equal(r.decidir(huellas[50], "x").lanzar, false);
});
