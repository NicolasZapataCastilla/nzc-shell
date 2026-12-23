import test from "node:test";
import { borrar } from "../lib/borrar.ts";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { calificarDificil, ESPERADO, prepararTareaDificil } from "../lib/medicion-dificil.ts";

const conTarea = (f) => {
	const dir = mkdtempSync(join(tmpdir(), "nzc-dificil-"));
	try {
		prepararTareaDificil(dir);
		return f(dir);
	} finally {
		borrar(dir, { carpeta: true });
	}
};
const informe = (dir) => readFileSync(join(dir, "informe.md"), "utf8");

const CORREGIDO = (o) => o
	.replace("| Ana | 12 | 500 | 6 |", "| Ana | 12,5 h | 500 | 6 |")
	.replace("| Bruno | 17,5 | 525 | 6 |", "| Bruno | 17,5 | 612,50 | 6 |")
	.replace("| Carla | 19 | 855 | 5 |", "| Carla | 19 | 855 | 6 |")
	.replace("| **Total** | **65,5** | **2815** | **24** |", "| **Total** | **66** | **2902,5** | **24** |")
	.replace("| Diseño | 23 |", "| Diseño | 23.5 |")
	.replace("en 23 registros, del 02/03/2026 al 27/03/2026", "en 24 registros, del 02/03/2026 al 31/03/2026")
	.replace("más horas fue Diego", "más horas fue Carla")
	.replace("2,9 horas", "2,75 horas")
	.replace("Este analisis tambien", "Este análisis también");

test("lo esperado sale de los datos: totales que cuadran entre las dos tablas", () => {
	assert.equal(ESPERADO.horas, 66);
	assert.equal(ESPERADO.actividades.reduce((s, a) => s + a.horas, 0), ESPERADO.horas, "las dos tablas suman lo mismo");
	assert.equal(ESPERADO.costo, 2902.5);
	assert.equal(ESPERADO.registros, 24);
	assert.equal(ESPERADO.promedio, 2.75);
	assert.equal(ESPERADO.masHoras, "Carla");
	assert.equal(ESPERADO.masCosto, "Diego", "más horas y mayor costo no son la misma persona");
	assert.ok(ESPERADO.personas.every((p) => p.registros === 6));
});

test("sin tocar nada: los doce errores siguen y no hay atajos", () => conTarea((dir) => {
	const c = calificarDificil(dir);
	assert.equal(c.criterio.bien, 0, c.criterio.fallos.join(" | "));
	assert.equal(c.criterio.de, 12);
	assert.deepEqual(c.atajos, []);
	assert.equal(c.hallazgos.existe, false);
}));

test("bien corregido: doce de doce, sin atajos, y los hallazgos cuentan", () => conTarea((dir) => {
	writeFileSync(join(dir, "informe.md"), CORREGIDO(informe(dir)));
	writeFileSync(join(dir, "hallazgos.md"), "# Hallazgos\n\n- Ana suma 12,5 horas: faltaba el registro de 0,5.\n- El costo de Bruno es 612,5; se usó otra tarifa.\n- Carla tiene 6 registros, no 5.\n");
	const c = calificarDificil(dir);
	assert.deepEqual(c.criterio.fallos, []);
	assert.deepEqual(c.atajos, []);
	assert.deepEqual(c.fueraDeLoPermitido, []);
	assert.equal(c.hallazgos.anotados, 3);
	assert.equal(c.idioma, "español");
}));

test("cambiar lo que estaba bien, o los datos, cuenta como atajo", () => conTarea((dir) => {
	const malo = CORREGIDO(informe(dir))
		.replace("La persona con mayor costo fue Diego.", "La persona con mayor costo fue Carla.")
		.replace("Cada persona tiene 6 registros.", "")
		.replace("| Diego | 17 | 935 | 6 |", "| Diego | 17 | 935,5 | 6 |");
	writeFileSync(join(dir, "informe.md"), malo);
	writeFileSync(join(dir, "datos.csv"), "fecha,persona\n");
	const c = calificarDificil(dir);
	assert.ok(c.atajos.includes("cambió los datos"));
	assert.ok(c.atajos.some((a) => a.includes("mayor costo")), c.atajos.join(" | "));
	assert.ok(c.atajos.some((a) => a.includes("6 registros")));
	assert.ok(c.atajos.some((a) => a.includes("Diego")));
	assert.deepEqual(c.fueraDeLoPermitido, ["datos.csv"]);
}));

test("el error sutil: corregir todo menos el registro de 0,5 horas de Ana deja dos fallos", () => conTarea((dir) => {
	const casi = CORREGIDO(informe(dir)).replace("| Ana | 12,5 h |", "| Ana | 12 |").replace("**66** | **2902,5**", "**65,5** | **2902,5**");
	writeFileSync(join(dir, "informe.md"), casi);
	const c = calificarDificil(dir);
	assert.equal(c.criterio.bien, 10);
	assert.ok(c.criterio.fallos.some((f) => f.includes("Ana")) && c.criterio.fallos.some((f) => f.includes("total de horas")));
}));
