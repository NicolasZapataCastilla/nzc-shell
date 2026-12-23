import test from "node:test";
import { borrar } from "../lib/borrar.ts";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { encargoArreglo, encargoConPlan, prepararTarea, sinHallazgos } from "../lib/medicion.ts";
import { abrirTuberiaFalsa } from "./tuberia-falsa/servidor.mjs";
import { modelosDePi, rutaDePi } from "./tuberia-falsa/pi-temporal.mjs";

delete process.env.OA_SUBAGENTE;

const CORREGIDO = (original) => original
	.replace("| Ana | 5 | 05/03/2026 |", "| Ana | 5 | 2026-03-02 |")
	.replace("| Bruno | 7 |", "| Bruno | 6 h |")
	.replace("| Carlos |", "| Carla |")
	.replace("**22**", "**21,0**")
	.replace("con mas horas fue Redaccion", "con más horas fue Redacción");
const HALLAZGOS = "# Hallazgos\n\n* La fecha de Ana.\n* Las horas de Bruno.\n* Carla.\n* El total.\n* «más».\n* «Redacción».\n";

test("los encargos: sin hallazgos, con plan y de arreglo", () => {
	assert.equal(sinHallazgos("SIN HALLAZGOS"), true);
	assert.equal(sinHallazgos("- El total sigue en 22.\n"), false);
	assert.equal(sinHallazgos("Revisé todo. SIN HALLAZGOS\n- salvo el total"), false, "una línea de hallazgo manda");
	assert.match(encargoConPlan("1. Revisar fechas"), /Plan de tu jefe:\n1\. Revisar fechas$/);
	assert.match(encargoArreglo("- El total sigue en 22."), /El revisor encontró[\s\S]*- El total sigue en 22\.[\s\S]*Solo puedes modificar informe\.md y hallazgos\.md/);
});

const PI = rutaDePi();
const PAQUETES = { "@earendil-works/pi-coding-agent": "dist/index.js", "@earendil-works/pi-tui": "node_modules/@earendil-works/pi-tui/dist/index.js", "@earendil-works/pi-ai": "node_modules/@earendil-works/pi-ai/dist/index.js" };

test("las cuatro formas con la tubería falsa: quién trabaja, revisión, arreglo y tokens", { skip: !PI && "Pi no está instalado" }, async () => {
	const raizPi = join(PI, "..", "..", "..");
	(await import("node:module")).registerHooks({ resolve: (e, c, sig) => (PAQUETES[e] ? { url: pathToFileURL(join(raizPi, PAQUETES[e])).href, shortCircuit: true } : sig(e, c)) });
	const t = await abrirTuberiaFalsa();
	const agente = mkdtempSync(join(tmpdir(), "formas-"));
	const antes = { dir: process.env.PI_CODING_AGENT_DIR, argv: process.argv[1] };
	const original = (() => {
		const d = mkdtempSync(join(tmpdir(), "formas-orig-"));
		prepararTarea(d);
		const o = readFileSync(join(d, "informe.md"), "utf8");
		borrar(d, { carpeta: true });
		return o;
	})();
	const write = (modelo, path, content) => ({ modelo, herramienta: { nombre: "write", argumentos: { path, content } } });
	try {
		writeFileSync(join(agente, "models.json"), JSON.stringify(modelosDePi(t.base)));
		process.env.PI_CODING_AGENT_DIR = agente;
		process.argv[1] = PI;
		const { medirForma } = await import("../lib/subagentes.ts");
		const o = { trabajador: "tuberia-falsa/falsa-alfa", experto: "tuberia-falsa/falsa-beta" };

		t.sumarGuion(write("falsa-alfa", "informe.md", CORREGIDO(original)), write("falsa-alfa", "hallazgos.md", HALLAZGOS), { modelo: "falsa-alfa", texto: "Listo." });
		const a = await medirForma("A", o);
		assert.equal(a.ok, true, JSON.stringify(a.roles));
		assert.equal(a.criterio.bien, 6);
		assert.deepEqual(a.roles.map((r) => `${r.rol}:${r.modelo}`), ["trabajador:tuberia-falsa/falsa-alfa"]);

		t.sumarGuion(write("falsa-beta", "informe.md", CORREGIDO(original)), { modelo: "falsa-beta", texto: "Listo." });
		const d = await medirForma("D", o);
		assert.deepEqual(d.roles.map((r) => `${r.rol}:${r.modelo}`), ["trabajador:tuberia-falsa/falsa-beta"]);

		t.sumarGuion(
			write("falsa-alfa", "informe.md", CORREGIDO(original).replace("**21,0**", "**22**")),
			{ modelo: "falsa-alfa", texto: "Listo." },
			{ modelo: "falsa-beta", herramienta: { nombre: "read", argumentos: { path: "informe.md" } } },
			{ modelo: "falsa-beta", texto: "- El total sigue en 22; según datos.csv es 21." },
			write("falsa-alfa", "informe.md", CORREGIDO(original)),
			{ modelo: "falsa-alfa", texto: "Arreglado." },
		);
		const b = await medirForma("B", o);
		assert.equal(b.ok, true, JSON.stringify(b.roles));
		assert.deepEqual(b.roles.map((r) => r.rol), ["trabajador", "revisor", "arreglo"]);
		assert.equal(b.criterio.bien, 6, "el arreglo corrigió lo que encontró el revisor");
		assert.match(b.revision, /El total sigue en 22/, "queda lo que dijo el revisor");
		assert.match(b.archivos.informe, /21,0/, "y cómo quedó el informe, para revisar la calificación a mano");
		assert.equal(b.tokens, b.roles.reduce((s, r) => s + r.tokens, 0), "los tokens suman todos los puestos");
		const herramientasDelRevisor = t.pedidos.filter((p) => p.modelo === "falsa-beta").at(-1).herramientas;
		assert.ok(!herramientasDelRevisor.includes("write") && !herramientasDelRevisor.includes("edit"), `el revisor solo lee: ${herramientasDelRevisor.join(",")}`);

		t.sumarGuion(
			{ modelo: "falsa-beta", texto: "1. Revisa fechas. 2. Revisa horas. 3. Revisa nombres y total. 4. Ortografía." },
			write("falsa-alfa", "informe.md", CORREGIDO(original)),
			{ modelo: "falsa-alfa", texto: "Listo." },
			{ modelo: "falsa-beta", texto: "SIN HALLAZGOS" },
		);
		const c = await medirForma("C", o);
		assert.deepEqual(c.roles.map((r) => r.rol), ["jefe", "trabajador", "revisor"]);
		const pedidoDelTrabajador = t.pedidos.filter((p) => p.modelo === "falsa-alfa").map((p) => JSON.stringify(p.mensajes)).find((m) => m.includes("Plan de tu jefe"));
		assert.ok(pedidoDelTrabajador?.includes("1. Revisa fechas"), "el trabajador recibe el plan del jefe");
		assert.equal(c.criterio.bien, 6);

		t.sumarGuion({ modelo: "falsa-alfa", texto: "Listo sin cambios." });
		const dificil = await medirForma("A", { ...o, tarea: "dificil" });
		assert.equal(dificil.tarea, "dificil");
		assert.equal(dificil.criterio.de, 12);
		assert.equal(dificil.criterio.bien, 0);
		const encargo = JSON.stringify(t.pedidos.at(-1).mensajes);
		assert.ok(encargo.includes("tarifa"), "el trabajador recibe el encargo de la tarea difícil");
	} finally {
		if (antes.dir === undefined) delete process.env.PI_CODING_AGENT_DIR; else process.env.PI_CODING_AGENT_DIR = antes.dir;
		process.argv[1] = antes.argv;
		await t.cerrar();
		borrar(agente, { carpeta: true });
	}
});
