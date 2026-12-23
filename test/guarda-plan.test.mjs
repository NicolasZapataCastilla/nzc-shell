import test from "node:test";
import { borrar } from "../lib/borrar.ts";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { cambiaArchivos, esLaNota, esRamaDePropositos, exigePlan, faltasDelPlan, motivoDelFreno, planDe } from "../lib/guarda-plan.ts";

const nota = (cuerpo) => ({ ruta: "x/nota.md", cabecera: { estado: "en proceso" }, titulo: "T", cuerpo });
const COMPLETA = [
	"# Pagos con tarjeta",
	"",
	"## Intención",
	'**Pedido de la persona (textual):** "quiero cobrar con tarjeta en la caja".',
	"",
	"**Resumen:** la caja cobra con tarjeta y el cierre lo muestra; lo demás queda igual.",
	"",
	"**Objetivo:** la caja registra el cobro con tarjeta y lo muestra en el cierre.",
	"",
	"## Alcance",
	"**Entra:** la caja y el cierre. **Fuera de alcance:** devoluciones.",
	"",
	"## Lista",
	"- [ ] 1. Registrar el cobro. Prueba: la prueba del cobro pasa.",
	"- [ ] 2. Mostrarlo en el cierre. Prueba: captura del cierre. depende de: 1",
	"",
	"## Evidencia",
	"Lo que se vio al probar cada tarea.",
].join("\n");

test("qué nivel exige el plan", () => {
	assert.equal(exigePlan("irreversible", false), true);
	assert.equal(exigePlan("caro", true), true, "caro en la rama de un propósito");
	assert.equal(exigePlan("caro", false), false, "caro chico, sin rama: no");
	assert.equal(exigePlan("molesto", true), false);
	assert.equal(exigePlan(undefined, true), false);
	assert.equal(esRamaDePropositos(join("E:", "P", "1 Principal", "worktrees", "Pagos")), true);
	assert.equal(esRamaDePropositos(join("E:", "P", "1 Principal")), false);
});

test("la rama de un propósito en la misma carpeta (proposito-<id>) también cuenta; otra rama, no", () => {
	const dir = mkdtempSync(join(tmpdir(), "guarda-rama-"));
	try {
		const git = (...a) => execFileSync("git", ["-c", "user.name=Prueba", "-c", "user.email=prueba@local", "-c", "core.hooksPath=", ...a], { cwd: dir, stdio: "ignore" });
		git("init", "-q", "-b", "main");
		writeFileSync(join(dir, "x.md"), "x\n");
		git("add", "-A");
		git("commit", "-q", "-m", "inicio");
		assert.equal(esRamaDePropositos(dir), false, "en main");
		git("switch", "-q", "-c", "proposito-pagos");
		assert.equal(esRamaDePropositos(dir), true, "en la rama proposito-pagos, sin worktrees");
		git("switch", "-q", "-c", "arreglo-suelto");
		assert.equal(esRamaDePropositos(dir), false, "otra rama");
		assert.equal(esRamaDePropositos(join(dir, "no-existe")), false, "sin Git");
	} finally {
		borrar(dir, { carpeta: true });
	}
});

test("una nota completa no tiene faltas; la plantilla las tiene todas", () => {
	assert.deepEqual(faltasDelPlan(nota(COMPLETA)), []);
	const plantilla = "## Intención\nQué cambia y por qué vale la pena.\n\n## Alcance\nQué entra y qué queda fuera.\n\n## Lista\nUna línea por tarea, con lo que prueba que está hecha. Se marca [x] solo cuando se vio la prueba.\n";
	assert.equal(faltasDelPlan(nota(plantilla)).length, 5);
	const sinFuera = COMPLETA.replace("**Fuera de alcance:** devoluciones.", "");
	assert.deepEqual(faltasDelPlan(nota(sinFuera)).map((f) => f.split(":")[0]), ["Alcance"]);
	const sinPrueba = COMPLETA.replace(" Prueba: captura del cierre.", "");
	assert.match(faltasDelPlan(nota(sinPrueba)).join(), /each task with what proves it/);
	const sinComillas = COMPLETA.replace('"quiero cobrar con tarjeta en la caja"', "cobrar con tarjeta");
	assert.match(faltasDelPlan(nota(sinComillas)).join(), /word for word/);
});

test("el plan trae un resumen corto para la persona, en su propia línea", () => {
	const sinResumen = COMPLETA.replace("**Resumen:** la caja cobra con tarjeta y el cierre lo muestra; lo demás queda igual.", "");
	assert.deepEqual(faltasDelPlan(nota(sinResumen)).map((f) => f.split(":")[0]), ["Intención"]);
	assert.match(faltasDelPlan(nota(sinResumen)).join(), /short summary/);
	const soloEnElPedido = sinResumen.replace('"quiero cobrar con tarjeta en la caja"', '"quiero cobrar con tarjeta y un resumen: lo cobrado en el día"');
	assert.match(faltasDelPlan(nota(soloEnElPedido)).join(), /short summary/, "la palabra dentro del pedido no cuenta");
	for (const linea of ["Resumen: la caja cobra con tarjeta.", "Summary: the till takes cards."]) {
		assert.deepEqual(faltasDelPlan(nota(sinResumen.replace("## Alcance", `${linea}\n\n## Alcance`))), [], linea);
	}
});

test("el resumen vale con viñeta de guion, como título o con «corto» antes de los dos puntos", () => {
	const sinResumen = COMPLETA.replace("**Resumen:** la caja cobra con tarjeta y el cierre lo muestra; lo demás queda igual.", "");
	for (const linea of ["- **Resumen:** la caja cobra con tarjeta.", "### Resumen\nla caja cobra con tarjeta.", "Resumen corto: la caja cobra con tarjeta.", "> **Summary:** the till takes cards.", "Summary : the till takes cards."]) {
		assert.deepEqual(faltasDelPlan(nota(sinResumen.replace("## Alcance", `${linea}\n\n## Alcance`))), [], linea);
	}
	assert.match(faltasDelPlan(nota(sinResumen.replace("## Alcance", "Resumen de lo que falta en otra nota.\n\n## Alcance"))).join(), /short summary/);
});

test("qué cambia archivos y qué es escribir la nota", () => {
	assert.equal(cambiaArchivos("write", { path: "a.ts" }), true);
	assert.equal(cambiaArchivos("edit", { path: "a.ts" }), true);
	assert.equal(cambiaArchivos("bash", { command: "rm -rf dist" }), true);
	assert.equal(cambiaArchivos("bash", { command: "git commit -m x" }), true);
	assert.equal(cambiaArchivos("bash", { command: "git status" }), false, "leer pasa");
	assert.equal(cambiaArchivos("bash", { command: "npm test" }), false, "comprobar pasa");
	assert.equal(cambiaArchivos("read", { path: "a.ts" }), false);
	const cwd = join(tmpdir(), "parte");
	assert.equal(esLaNota("write", { path: ".memoriam/propositos/pagos/nota.md" }, cwd), true);
	assert.equal(esLaNota("edit", { path: join(cwd, ".memoriam", "propositos", "pagos", "nota.md") }, cwd), true);
	assert.equal(esLaNota("write", { path: "src/nota.md" }, cwd), false);
	assert.equal(esLaNota("bash", { command: "echo > .memoriam/propositos/p/nota.md" }, cwd), false);
});

test("el plan se lee de la nota en proceso de la carpeta, y el freno dice qué falta y dónde", () => {
	const raiz = mkdtempSync(join(tmpdir(), "nzc-guarda-"));
	try {
		assert.equal(planDe(raiz), undefined, "sin nota");
		assert.match(motivoDelFreno("irreversible", undefined, raiz), /There is no status note in progress\. Create \.memoriam\/propositos\/<id>\/nota\.md/);
		mkdirSync(join(raiz, ".memoriam", "propositos", "pagos"), { recursive: true });
		const ruta = join(raiz, ".memoriam", "propositos", "pagos", "nota.md");
		writeFileSync(ruta, `---\nestado: en proceso\n---\n# Pagos\n\n## Intención\nQué cambia y por qué vale la pena.\n`);
		const incompleto = planDe(raiz);
		assert.ok(incompleto.faltas.length > 0);
		assert.match(motivoDelFreno("irreversible", incompleto, raiz), /^\[ODD\] Blocked: the fixed consequence level of this work is irreversible.*Missing in \.memoriam\/propositos\/pagos\/nota\.md:/);
		writeFileSync(ruta, `---\nestado: en proceso\n---\n${COMPLETA}\n`);
		assert.deepEqual(planDe(raiz).faltas, []);
	} finally {
		borrar(raiz, { carpeta: true });
	}
});
