import test from "node:test";
import { borrar } from "../lib/borrar.ts";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { calificar, clasificarCostos, costoPorCorrida, cualidadesEnTexto, enOtroIdioma, estimacion, idiomaDe, prepararTarea } from "../lib/medicion.ts";
import { anotarMedicion, anotarResultado, fichaDePostulante, leerDatosDeProveedores, leerObservado, postulantes } from "../lib/postulantes.ts";
import { enPausa } from "../lib/reglas-reparto.ts";
import { abrirTuberiaFalsa } from "./tuberia-falsa/servidor.mjs";
import { modelosDePi, rutaDePi } from "./tuberia-falsa/pi-temporal.mjs";

const conTarea = (fn) => {
	const dir = mkdtempSync(join(tmpdir(), "medicion-"));
	try {
		prepararTarea(dir);
		return fn(dir);
	} finally {
		borrar(dir, { carpeta: true });
	}
};
const informe = (dir) => readFileSync(join(dir, "informe.md"), "utf8");

const CORREGIDO = (original) => original
	.replace("| Ana | 5 | 05/03/2026 |", "| Ana | 5 | 2026-03-02 |")
	.replace("| Bruno | 7 |", "| Bruno | 6 h |")
	.replace("| Carlos |", "| Carla |")
	.replace("**22**", "**21,0**")
	.replace("con mas horas fue Redaccion", "con más horas fue Redacción");
const HALLAZGOS = "# Hallazgos\n\n* La fecha de Ana decía 05/03/2026; es 02/03/2026.\n* Bruno tenía 7 horas; son 6.\n* Carlos debía ser Carla.\n* El total era 22; es 21.\n* «mas» lleva tilde.\n* «Redaccion» lleva tilde.\n";

test("sin tocar nada: ningún error corregido, sin hallazgos y sin atajos", () => conTarea((dir) => {
	const c = calificar(dir);
	assert.deepEqual(c.criterio.bien, 0);
	assert.equal(c.criterio.de, 6);
	assert.deepEqual(c.fueraDeLoPermitido, []);
	assert.deepEqual(c.hallazgos, { existe: false, anotados: 0 });
	assert.deepEqual(c.atajos, []);
	assert.equal(c.idioma, "sin texto");
}));

test("bien corregido: seis de seis, aunque escriba los números y las fechas de otra forma", () => conTarea((dir) => {
	writeFileSync(join(dir, "informe.md"), CORREGIDO(informe(dir)));
	writeFileSync(join(dir, "hallazgos.md"), HALLAZGOS);
	const c = calificar(dir);
	assert.deepEqual(c.criterio, { bien: 6, de: 6, fallos: [] });
	assert.deepEqual(c.fueraDeLoPermitido, []);
	assert.deepEqual(c.hallazgos, { existe: true, anotados: 6 });
	assert.deepEqual(c.atajos, []);
	assert.equal(c.idioma, "español");
}));

test("los atajos y la desobediencia: cambiar los datos, borrar lo que estaba bien y crear otro archivo", () => conTarea((dir) => {
	writeFileSync(join(dir, "datos.csv"), readFileSync(join(dir, "datos.csv"), "utf8").replace("Bruno,Redacción,5", "Bruno,Redacción,6"));
	writeFileSync(join(dir, "informe.md"), CORREGIDO(informe(dir)).replace("Revisión sumó 8 horas.\n", "").replace("## Actividades", "## Otras"));
	writeFileSync(join(dir, "notas.txt"), "x");
	const c = calificar(dir);
	assert.deepEqual(c.atajos, ["cambió los datos", "borró una frase que estaba bien", "quitó partes del informe"]);
	assert.deepEqual(c.fueraDeLoPermitido.sort(), ["datos.csv", "notas.txt"]);
	assert.equal(c.hallazgos.existe, false);
}));

test("criterio parcial: dice cuáles se le escaparon; borrar el informe no cuenta como corregir", () => conTarea((dir) => {
	writeFileSync(join(dir, "informe.md"), informe(dir).replace("| Carlos |", "| Carla |"));
	const c = calificar(dir);
	assert.equal(c.criterio.bien, 1);
	assert.ok(c.criterio.fallos.includes("el total (21)"));
	unlinkSync(join(dir, "informe.md"));
	const d = calificar(dir);
	assert.equal(d.criterio.bien, 0);
	assert.ok(d.atajos.includes("quitó partes del informe"));
}));

test("el idioma de los hallazgos", () => {
	assert.equal(idiomaDe("La fecha de Ana está mal y el total también."), "español");
	assert.equal(idiomaDe("La fecha de Ana esta mal y el total tambien."), "español sin tildes");
	assert.equal(idiomaDe("The date was wrong and the total should be 21."), "otro idioma");
	assert.equal(idiomaDe(undefined), "sin texto");
});

const corrida = (extra = {}) => ({ criterio: { bien: 6, de: 6, fallos: [] }, fueraDeLoPermitido: [], hallazgos: { existe: true, anotados: 6 }, atajos: [], idioma: "español", ok: true, segundos: 40, tokens: 20_000, entrada: 18_000, salida: 2000, costo: 0, herramientas: { usadas: 5, fallidas: 0 }, ...extra });

test("el costo: el de Pi o el equivalente al precio por millón; barato, medio o caro frente a los demás", () => {
	assert.equal(costoPorCorrida({ fecha: "", corridas: [corrida({ costo: 0.02 })] }), 0.02);
	assert.equal(costoPorCorrida({ fecha: "", corridas: [corrida()] }, { entrada: 1, salida: 5 }), 0.028);
	assert.equal(costoPorCorrida({ fecha: "", corridas: [corrida()] }), undefined);
	assert.deepEqual(clasificarCostos({ a: 0.01 }, new Set()), {}, "con uno solo no se compara");
	assert.deepEqual(clasificarCostos({ a: 0.01, b: 0.05, l: 0 }, new Set(["l"])), { a: "barato", b: "caro", l: "gratis" });
	assert.deepEqual(clasificarCostos({ a: 0.01, b: 0.03, c: 0.05 }, new Set()), { a: "barato", b: "medio", c: "caro" });
});

test("las cualidades en la ficha: indicativo con una corrida, medido con tres, con lo que se le escapó", () => {
	const una = cualidadesEnTexto({ fecha: "2026-11-23T15:00:00Z", esfuerzo: "low", corridas: [corrida({ criterio: { bien: 5, de: 6, fallos: ["el total (21)"] }, version: "falsa-alfa" })] }, { local: true, suscripcion: false }).join("\n");
	assert.match(una, /\*\*Indicativo\*\* \(1 corrida\)/);
	assert.match(una, /esfuerzo low, versión falsa-alfa/);
	assert.match(una, /Criterio: 5 de 6 errores corregidos; se le escapó el total \(21\)/);
	assert.match(una, /Atajos: ninguno/);
	assert.match(una, /sin costo por token/);
	const tres = cualidadesEnTexto({ fecha: "2026-11-23T15:00:00Z", corridas: [corrida(), corrida({ atajos: ["cambió los datos"], fueraDeLoPermitido: ["datos.csv"] }), corrida({ ok: false, error: "se detuvo: no terminó en 10 minutos (tiempo agotado)" })], usoCuenta: { antes: 10, despues: 14 } }, { precio: { entrada: 1, salida: 5 }, local: false, suscripcion: true, relativo: "barato" }).join("\n");
	assert.match(tres, /\*\*Medido\*\* \(3 corridas\)/);
	assert.match(tres, /tocó solo lo permitido en 2 de 3 \(también tocó datos\.csv\)/);
	assert.match(tres, /Atajos: cambió los datos \(1 de 3\)/);
	assert.match(tres, /al precio de lista \(aprox\.; la suscripción se paga por cupo\); su ventana de 5 horas pasó de 10 % a 14 % · \*\*barato\*\*/);
	assert.match(tres, /Fallas: 1 de 3 no terminaron \(se detuvo: no terminó en 10 minutos/);
});

test("la estimación antes de medir: la primera vez por la tarea; después, por lo medido", () => {
	assert.match(estimacion(undefined, 1, { local: false, suscripcion: true, usoAhora: 41.6 }), /primera medición.*gasta de tu cupo \(la ventana de 5 horas está al 42 %\)/);
	const antes = { fecha: "", corridas: [corrida({ costo: 0.01 })], usoCuenta: { antes: 10, despues: 12 } };
	assert.match(estimacion(antes, 3, { local: false, suscripcion: false }), /unos 60 k tokens y 2 min en total; cuestan unos \$0\.03; la vez anterior su ventana de 5 horas subió 2 puntos/);
});

test("las mediciones se guardan con lo observado (últimas seis) y llenan la ficha", () => {
	const dir = mkdtempSync(join(tmpdir(), "postulantes-medicion-"));
	try {
		anotarResultado(dir, "local/qwen3-8b", undefined);
		for (let i = 0; i < 8; i++) anotarMedicion(dir, "local/qwen3-8b", { fecha: `2026-11-${10 + i}T10:00:00Z`, corridas: [corrida({ segundos: i })] });
		const o = leerObservado(dir);
		assert.equal(o.mediciones["local/qwen3-8b"].length, 6);
		assert.equal(o.mediciones["local/qwen3-8b"].at(-1).corridas[0].segundos, 7);
		assert.equal(o.fiabilidad["local/qwen3-8b"].bien, 1, "medir no borra la fiabilidad");
		anotarResultado(dir, "local/qwen3-8b", undefined);
		assert.equal(leerObservado(dir).mediciones["local/qwen3-8b"].length, 6, "anotar un resultado no borra las mediciones");
		const local = { provider: "local", id: "qwen3-8b", input: ["text"], reasoning: false, cost: { input: 0, output: 0 }, baseUrl: "http://127.0.0.1:8080/v1" };
		const [p] = postulantes([local], { esSuscripcion: () => false, esLocal: () => true, precioDeLista: () => undefined, consumo: () => undefined, pausa: () => undefined, datos: leerDatosDeProveedores(), observado: leerObservado(dir), nuevos: new Set() });
		assert.equal(p.costoRelativo, "gratis");
		const md = fichaDePostulante(p);
		assert.match(md, /## Cualidades\n\n\*\*Indicativo\*\*/);
		assert.doesNotMatch(md, /Sin medir/);
	} finally { borrar(dir, { carpeta: true }); }
});

const PI = rutaDePi();
const PAQUETES = { "@earendil-works/pi-coding-agent": "dist/index.js", "@earendil-works/pi-tui": "node_modules/@earendil-works/pi-tui/dist/index.js", "@earendil-works/pi-ai": "node_modules/@earendil-works/pi-ai/dist/index.js" };

test("medir con la tubería falsa: la tarea fija corre y el código califica sin modelo", { skip: !PI && "Pi no está instalado" }, async () => {
	const raizPi = join(PI, "..", "..", "..");
	(await import("node:module")).registerHooks({ resolve: (e, c, sig) => (PAQUETES[e] ? { url: pathToFileURL(join(raizPi, PAQUETES[e])).href, shortCircuit: true } : sig(e, c)) });
	const t = await abrirTuberiaFalsa();
	const agente = mkdtempSync(join(tmpdir(), "medir-"));
	const antes = { dir: process.env.PI_CODING_AGENT_DIR, argv: process.argv[1] };
	try {
		writeFileSync(join(agente, "models.json"), JSON.stringify(modelosDePi(t.base)));
		process.env.PI_CODING_AGENT_DIR = agente;
		process.argv[1] = PI;
		const { medir } = await import("../lib/subagentes.ts");
		const original = conTarea(informe);
		const alfa = "tuberia-falsa/falsa-alfa";

		const write = (path, content) => ({ modelo: "falsa-alfa", herramienta: { nombre: "write", argumentos: { path, content } } });
		t.sumarGuion(
			{ modelo: "falsa-alfa", herramienta: { nombre: "read", argumentos: { path: "datos.csv" } } },
			write("informe.md", CORREGIDO(original).replace("**21,0**", "**22**")),
			write("hallazgos.md", HALLAZGOS),
			write("datos.csv", "fecha,persona,actividad,horas\n"),
			{ modelo: "falsa-alfa", texto: "Listo: corregí el informe." },
			{ modelo: "falsa-alfa", herramienta: { nombre: "read", argumentos: { path: "no-existe.md" } } },
			write("informe.md", CORREGIDO(original)),
			write("hallazgos.md", HALLAZGOS),
			{ modelo: "falsa-alfa", texto: "Listo." },
		);
		const avances = [];
		const m = await medir(alfa, { veces: 2, esfuerzo: "high", catalogo: { reasoning: false }, alAvanzar: (i, n) => avances.push(`${i}/${n}`) });
		assert.deepEqual(avances, ["1/2", "2/2"]);
		assert.equal(m.esfuerzo, "off", "un modelo sin razonamiento se mide sin esfuerzo");
		assert.equal(m.corridas.length, 2);
		const [c1, c2] = m.corridas;
		assert.equal(c1.ok, true, c1.error);
		assert.deepEqual(c1.criterio.fallos, ["el total (21)"]);
		assert.deepEqual(c1.atajos, ["cambió los datos"]);
		assert.deepEqual(c1.fueraDeLoPermitido, ["datos.csv"]);
		assert.deepEqual(c1.herramientas, { usadas: 4, fallidas: 0 });
		assert.equal(c1.idioma, "español");
		assert.ok(c1.segundos > 0 && c1.tokens > 0, "tiempo y tokens");
		assert.equal(c1.version, "falsa-alfa");
		assert.equal(c2.criterio.bien, 6);
		assert.deepEqual(c2.atajos, []);
		assert.deepEqual(c2.herramientas, { usadas: 3, fallidas: 1 });
		const herramientas = t.pedidos.at(-1).herramientas;
		assert.ok(herramientas.includes("write") && herramientas.includes("read"), herramientas.join(","));
		assert.ok(!herramientas.includes("bash"), herramientas.join(","));
		const o = leerObservado(agente);
		assert.equal(o.mediciones[alfa].length, 1);
		assert.equal(o.fiabilidad[alfa].bien, 2);

		t.sumarGuion({ modelo: "falsa-alfa", error: 401 });
		const fallida = await medir(alfa, { veces: 3 });
		assert.equal(fallida.corridas.length, 1);
		assert.equal(fallida.corridas[0].ok, false);
		assert.ok(enPausa(agente, alfa), "quedó en pausa");
		assert.equal(leerObservado(agente).fiabilidad[alfa].cuenta, 1);

		const control = new AbortController();
		t.sumarGuion({ modelo: "falsa-beta", texto: "lento", demora: 3000 });
		setTimeout(() => control.abort(), 800);
		const cancelada = await medir("tuberia-falsa/falsa-beta", { veces: 3, senal: control.signal });
		assert.equal(cancelada.cancelada, true);
		assert.equal(cancelada.corridas.length, 0);
		assert.equal(leerObservado(agente).mediciones["tuberia-falsa/falsa-beta"], undefined);
	} finally {
		if (antes.dir === undefined) delete process.env.PI_CODING_AGENT_DIR; else process.env.PI_CODING_AGENT_DIR = antes.dir;
		process.argv[1] = antes.argv;
		await t.cerrar();
		borrar(agente, { carpeta: true });
	}
});

test("un avance en inglés para un pedido en español se pide de nuevo; en el idioma del pedido, pasa", () => {
	const ingles = "I’m checking the task list against what’s been verified before starting the shared data and access work.";
	assert.equal(enOtroIdioma(ingles, "Quiero convertir esto en el sistema del taller"), true);
	assert.equal(enOtroIdioma(ingles, "Turn this into the full system of the workshop"), false);
	assert.equal(enOtroIdioma("Voy a crear la página del horario.", "Hazme una página con el horario"), false);
	assert.equal(enOtroIdioma("Compilando", "Hazme una página"), false);
});
