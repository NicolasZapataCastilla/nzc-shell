import assert from "node:assert/strict";
import { borrar } from "../lib/borrar.ts";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { avisoDeReglas, queTrae, reglasParaAvisar } from "../lib/confianza.ts";

function carpetas() {
	const raiz = mkdtempSync(join(tmpdir(), "nzc-confianza-"));
	const proyecto = join(raiz, "26_11_N01 Prueba");
	const parte = join(proyecto, "1 Principal");
	mkdirSync(parte, { recursive: true });
	writeFileSync(join(parte, "AGENTS.md"), "# Reglas\n");
	writeFileSync(join(parte, "CLAUDE.md"), "@AGENTS.md\n");
	return { raiz, proyecto, parte };
}

test("dentro de un proyecto de nzc-shell no se avisan las reglas del proyecto", () => {
	const { raiz, proyecto, parte } = carpetas();
	try {
		assert.deepEqual(reglasParaAvisar(parte, proyecto), []);
		assert.equal(avisoDeReglas(reglasParaAvisar(parte, proyecto)), undefined);
	} finally {
		borrar(raiz, { carpeta: true });
	}
});

test("las reglas de fuera del proyecto se siguen avisando", () => {
	const { raiz, proyecto, parte } = carpetas();
	try {
		writeFileSync(join(raiz, "AGENTS.md"), "# Ajenas\n");
		assert.deepEqual(reglasParaAvisar(parte, proyecto), [join(raiz, "AGENTS.md")]);
	} finally {
		borrar(raiz, { carpeta: true });
	}
});

test("fuera de un proyecto, el aviso es corto y solo con los nombres", () => {
	const { raiz, parte } = carpetas();
	try {
		const aviso = avisoDeReglas(reglasParaAvisar(parte));
		assert.equal(aviso, "Esta carpeta trae instrucciones para la IA: AGENTS.md y CLAUDE.md.");
		assert.doesNotMatch(aviso, /[\\/]/);
		assert.equal(avisoDeReglas([join(parte, "AGENTS.md")]), "Esta carpeta trae instrucciones para la IA: AGENTS.md.");
	} finally {
		borrar(raiz, { carpeta: true });
	}
});

test("lo que trae la carpeta nombra también las skills de Claude Code", () => {
	const raiz = mkdtempSync(join(tmpdir(), "nzc-confianza-"));
	try {
		mkdirSync(join(raiz, ".agents", "skills", "a"), { recursive: true });
		mkdirSync(join(raiz, ".claude", "skills", "b"), { recursive: true });
		writeFileSync(join(raiz, ".claude", "skills", "b", "SKILL.md"), "---\nname: b\ndescription: b\n---\nb\n");
		assert.deepEqual(queTrae(raiz), ["skills en .agents", "skills de Claude Code en .claude"]);
	} finally {
		borrar(raiz, { carpeta: true });
	}
});
