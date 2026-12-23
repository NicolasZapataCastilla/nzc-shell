import test from "node:test";
import { borrar } from "../lib/borrar.ts";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { arbolDe, frenoDelRecibo, operacionDe, pideRecibo, veredictoQueAprueba } from "../lib/recibo.ts";

const git = (cwd, ...a) => execFileSync("git", ["-c", "user.name=P", "-c", "user.email=p@l", "-c", "core.hooksPath=", ...a], { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
const RESULT = (estado) => `\nRESULT\nstatus: ${estado}\nsummary: revisado\nfiles: src/caja.ts\nrisks: none\nnext: none`;

test("la foto cambia con cualquier cambio (guardado, sin guardar o nuevo) y no toca el índice de la persona", () => {
	const c = mkdtempSync(join(tmpdir(), "nzc-recibo-"));
	try {
		git(c, "init", "-q", "-b", "main");
		writeFileSync(join(c, ".gitignore"), "dist/\n");
		writeFileSync(join(c, "a.ts"), "1\n");
		git(c, "add", "-A");
		git(c, "commit", "-q", "-m", "inicio");
		const inicial = arbolDe(c);
		assert.match(inicial, /^[0-9a-f]{40}$/);
		assert.equal(arbolDe(c), inicial, "sin cambios, la misma foto");
		writeFileSync(join(c, "a.ts"), "2\n");
		const cambiado = arbolDe(c);
		assert.notEqual(cambiado, inicial, "un cambio sin guardar cambia la foto");
		writeFileSync(join(c, "b.ts"), "nuevo\n");
		const conNuevo = arbolDe(c);
		assert.notEqual(conNuevo, cambiado, "un archivo nuevo también");
		mkdirSync(join(c, "dist"));
		writeFileSync(join(c, "dist", "x.js"), "compilado\n");
		assert.equal(arbolDe(c), conNuevo, "lo que ignora .gitignore no cuenta");
		git(c, "add", "a.ts");
		git(c, "commit", "-q", "-m", "a");
		assert.equal(arbolDe(c), conNuevo, "guardar no cambia la foto: es el mismo contenido");
		assert.equal(git(c, "status", "--short"), "?? b.ts", "el índice de la persona quedó como estaba");
	} finally {
		borrar(c, { carpeta: true });
	}
});

test("solo aprueba pass o pass with concerns con el RESULT en done", () => {
	assert.equal(veredictoQueAprueba(`Verdict: pass\nLenses: Reliability.${RESULT("done")}`), "pass");
	assert.equal(veredictoQueAprueba(`**Verdict:** pass with concerns${RESULT("done")}`), "pass with concerns");
	assert.equal(veredictoQueAprueba(`Verdict: fail${RESULT("done")}`), undefined);
	assert.equal(veredictoQueAprueba(`Verdict: pass${RESULT("partial")}`), undefined, "una revisión a medias no aprueba");
	assert.equal(veredictoQueAprueba("Verdict: pass"), undefined, "sin RESULT no aprueba");
});

test("qué operaciones piden recibo según el nivel", () => {
	assert.equal(operacionDe("bash", { command: "git add -A && git commit -m x" }), "guardar");
	assert.equal(operacionDe("bash", { command: "git push origin main" }), "subir");
	assert.equal(operacionDe("bash", { command: "git -C parte merge rama" }), "unir");
	assert.equal(operacionDe("bash", { command: "git status" }), undefined);
	assert.equal(operacionDe("bash", { command: "echo git commit" }), undefined);
	assert.equal(operacionDe("proyectos", { accion: "pedir_union", resultado: "x" }), "pedir la unión");
	assert.equal(pideRecibo("irreversible", "guardar"), false, "en el equipo se guarda sin freno");
	assert.equal(pideRecibo("caro", "guardar"), false, "lo caro se revisa al cerrar, no en cada guardado");
	assert.equal(pideRecibo("caro", "subir"), true);
	assert.equal(pideRecibo("caro", "pedir la unión"), true);
	assert.equal(pideRecibo("molesto", "subir"), false);
});

test("cuándo frena: sin recibo, con la foto cambiada, y unir en lo irreversible siempre", () => {
	const recibo = { arbol: "a".repeat(40), nivel: "caro", veredicto: "pass", cuando: 1 };
	assert.match(frenoDelRecibo("caro", "subir", undefined, undefined), /no approved review of these changes yet/);
	assert.match(frenoDelRecibo("caro", "subir", recibo, "b".repeat(40)), /changed after the last approved review/);
	assert.equal(frenoDelRecibo("caro", "subir", recibo, "a".repeat(40)), undefined, "lo mismo que se revisó: pasa");
	assert.equal(frenoDelRecibo("irreversible", "guardar", recibo, "a".repeat(40)), undefined);
	assert.match(frenoDelRecibo("irreversible", "unir", recibo, "a".repeat(40)), /merging is the person's decision/, "con recibo y todo, unir lo decide la persona");
});

test("cerrar el propósito pide el recibo con nivel caro o irreversible", () => {
	assert.equal(operacionDe("proyectos", { accion: "estado", estado: "culminado", resultado: "x" }), "cerrar el propósito");
	assert.equal(operacionDe("proyectos", { accion: "estado", estado: "en_proceso" }), undefined, "ponerlo en proceso no pide nada");
	assert.equal(pideRecibo("caro", "cerrar el propósito"), true);
	assert.equal(pideRecibo("irreversible", "cerrar el propósito"), true);
	assert.equal(pideRecibo("molesto", "cerrar el propósito"), false);
	assert.match(frenoDelRecibo("caro", "cerrar el propósito", undefined, undefined), /so closing the purpose needs a review of exactly the current changes/);
});

test("la foto no cuenta la nota de estado: anotar la evidencia después de la revisión no la invalida", () => {
	const c = mkdtempSync(join(tmpdir(), "nzc-recibo-"));
	try {
		git(c, "init", "-q", "-b", "main");
		writeFileSync(join(c, "a.ts"), "1\n");
		mkdirSync(join(c, ".memoriam", "propositos", "p1"), { recursive: true });
		writeFileSync(join(c, ".memoriam", "propositos", "p1", "nota.md"), "plan\n");
		git(c, "add", "-A");
		git(c, "commit", "-q", "-m", "inicio");
		const revisado = arbolDe(c);
		writeFileSync(join(c, ".memoriam", "propositos", "p1", "nota.md"), "plan\n\n## Evidencia\nrevisado\n");
		assert.equal(arbolDe(c), revisado, "cambiar la nota no cambia la foto");
		writeFileSync(join(c, "a.ts"), "2\n");
		assert.notEqual(arbolDe(c), revisado, "cambiar el producto sí");
	} finally {
		borrar(c, { carpeta: true });
	}
});
