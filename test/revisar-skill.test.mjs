import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { buscarSkills, revisarCalidad, seguridadDesdeInforme, veredicto } from "../config/skills/revisar-skill.mjs";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..");
const COMANDO = join(RAIZ, "config", "skills", "revisar-skill.mjs");

function skill(archivos) {
	const carpeta = join(mkdtempSync(join(tmpdir(), "revisar-skill-")), "una-skill");
	for (const [ruta, texto] of Object.entries(archivos)) {
		mkdirSync(dirname(join(carpeta, ruta)), { recursive: true });
		writeFileSync(join(carpeta, ruta), texto);
	}
	return carpeta;
}
const FICHA = "---\nname: una-skill\ndescription: Counts words in a file. Use when the person asks how many words a file has.\n---\n";
const reglas = (hallazgos) => hallazgos.map((h) => h.regla).sort();

test("una skill limpia no tiene hallazgos de calidad", () => {
	assert.deepEqual(revisarCalidad(skill({ "SKILL.md": `${FICHA}# Word count\n\nRead the file and count its words.\n` })), []);
});

test("las skills propias pasan las reglas de calidad", () => {
	for (const nombre of ["conectar-herramienta", "crear-hook", "crear-skill", "planear-proposito"]) {
		assert.deepEqual(revisarCalidad(join(RAIZ, "skills", nombre)), [], nombre);
	}
});

test("ficha: sin descripción, con nombre inválido o con descripción de más de 1024 caracteres", () => {
	assert.deepEqual(reglas(revisarCalidad(skill({ "SKILL.md": "---\nname: una-skill\n---\n# Sin descripción\n" }))), ["ficha"]);
	assert.deepEqual(reglas(revisarCalidad(skill({ "SKILL.md": "---\nname: Una_Skill\ndescription: Hace algo.\n---\n" }))), ["ficha"]);
	assert.deepEqual(reglas(revisarCalidad(skill({ "SKILL.md": `---\nname: una-skill\ndescription: ${"a".repeat(1025)}\n---\n` }))), ["ficha"]);
	assert.deepEqual(reglas(revisarCalidad(skill({ "SKILL.md": "# Sin ficha\n" }))), ["ficha"]);
});

test("enlace roto: un enlace a un archivo que no existe, también hacia otra skill; los que existen y las direcciones web no cuentan", () => {
	const carpeta = skill({
		"SKILL.md": `${FICHA}Read [the style](references/estilo.md), [the guide](references/guia.md#uso), [the docs](https://example.com/a.md) and [other](../commit-por-unidad/SKILL.md).\n`,
		"references/guia.md": "# Guía\n",
	});
	const hallazgos = revisarCalidad(carpeta);
	assert.deepEqual(hallazgos.map((h) => h.texto), ["references/estilo.md", "../commit-por-unidad/SKILL.md"]);
	assert.ok(hallazgos.every((h) => h.regla === "enlace-roto" && h.archivo === "SKILL.md" && h.linea === 5));
});

test("enlace roto: lo que está dentro de un bloque de código es un ejemplo y no cuenta", () => {
	assert.deepEqual(revisarCalidad(skill({ "SKILL.md": `${FICHA}\`\`\`md\n[ejemplo](references/no-existe.md)\n\`\`\`\n` })), []);
});

test("modelo viejo: un modelo de Claude de una generación anterior, también en los scripts; los vigentes no cuentan", () => {
	const carpeta = skill({
		"SKILL.md": `${FICHA}Use claude-3-opus-20240229 or claude-sonnet-4-5 for the summary, never claude-opus-5-5.\n`,
		"scripts/resumir.py": 'MODELO = "claude-haiku-4-5-20251001"\nOTRO = "claude-fable-5-2"\n',
	});
	const hallazgos = revisarCalidad(carpeta);
	assert.deepEqual(hallazgos.map((h) => [h.archivo, h.texto]), [
		["SKILL.md", "claude-3-opus-20240229"],
		["SKILL.md", "claude-sonnet-4-5"],
		["scripts/resumir.py", "claude-haiku-4-5-20251001"],
	]);
	assert.ok(hallazgos.every((h) => h.regla === "modelo-viejo"));
});

test("modelo viejo: también al final de una oración y con un sufijo como -latest", () => {
	const carpeta = skill({ "SKILL.md": `${FICHA}Use claude-3-opus. Or claude-3-5-sonnet-latest, or claude-instant-1.2.\n` });
	assert.deepEqual(revisarCalidad(carpeta).map((h) => h.texto), ["claude-3-opus", "claude-3-5-sonnet-latest", "claude-instant-1.2"]);
});

test("enlace roto: un enlace con un % mal escrito es un hallazgo y no detiene la revisión", () => {
	assert.deepEqual(revisarCalidad(skill({ "SKILL.md": `${FICHA}Read [x](references/100%.md).\n` })).map((h) => [h.regla, h.texto]), [["enlace-roto", "references/100%.md"]]);
});

test("frase de historia: el texto que cuenta su propio pasado, en inglés y en español; una afirmación sobre el mundo no cuenta", () => {
	const carpeta = skill({
		"SKILL.md": `${FICHA}Previously this skill used a different template.\nLa regla antes decía otra cosa.\nThe API no longer supports v1, so use v2.\nThis tool is used to count words.\n`,
	});
	assert.deepEqual(revisarCalidad(carpeta).map((h) => [h.regla, h.linea]), [
		["frase-de-historia", 5],
		["frase-de-historia", 6],
	]);
});

test("excepción: con su motivo silencia la regla en esa línea o la siguiente; sin motivo es un hallazgo", () => {
	const con = skill({ "SKILL.md": `${FICHA}<!-- nzc-ignore modelo-viejo: compara con el modelo anterior a propósito -->\nCompare with claude-sonnet-4-5.\n` });
	assert.deepEqual(revisarCalidad(con), []);
	const sin = skill({ "SKILL.md": `${FICHA}Compare with claude-sonnet-4-5. <!-- nzc-ignore modelo-viejo: -->\n` });
	assert.deepEqual(reglas(revisarCalidad(sin)), ["excepcion-sin-motivo", "modelo-viejo"]);
});

test("buscarSkills: una carpeta con SKILL.md es una skill; si no, busca adentro sin entrar a node_modules ni .git", () => {
	const raiz = mkdtempSync(join(tmpdir(), "revisar-varias-"));
	for (const ruta of ["a/SKILL.md", "grupo/b/SKILL.md", "node_modules/c/SKILL.md", ".git/d/SKILL.md"]) {
		mkdirSync(dirname(join(raiz, ruta)), { recursive: true });
		writeFileSync(join(raiz, ruta), FICHA);
	}
	assert.deepEqual(buscarSkills(raiz).map((c) => c.slice(raiz.length + 1).replace(/\\/g, "/")), ["a", "grupo/b"]);
	assert.deepEqual(buscarSkills(join(raiz, "a")), [join(raiz, "a")]);
});

const informe = (recomendacion, extra = {}) => ({
	risk_assessment: { score: 0, recommendation: recomendacion },
	issues: [],
	execution_successful: true,
	analysis_completeness: { is_complete: true, ledger_exceptions: [] },
	...extra,
});
const hallazgo = { id: "P1", severity: "HIGH", category: "Prompt Injection", pattern: "Instruction Override", location: { file: "SKILL.md", start_line: 7 } };

test("seguridad: DO_NOT_INSTALL no entra, CAUTION se mira, SAFE entra y una corrida fallida queda incompleta", () => {
	assert.equal(seguridadDesdeInforme(informe("DO_NOT_INSTALL", { issues: [hallazgo] })).estado, "no-entra");
	assert.equal(seguridadDesdeInforme(informe("CAUTION", { issues: [hallazgo] })).estado, "mirar");
	assert.equal(seguridadDesdeInforme(informe("SAFE")).estado, "entra");
	assert.equal(seguridadDesdeInforme(informe("SAFE", { execution_successful: false })).estado, "incompleta");
	assert.equal(seguridadDesdeInforme(null).estado, "incompleta");
});

test("seguridad: cada hallazgo dice archivo, línea y qué es; si no pudo leer algo entero, dice qué", () => {
	const s = seguridadDesdeInforme(informe("CAUTION", {
		issues: [hallazgo],
		analysis_completeness: { is_complete: false, ledger_exceptions: [{ path: "scripts/x.sh", message: "A security-relevant expression could not be fully resolved." }] },
	}));
	assert.deepEqual(s.puntos, ["SKILL.md:7 · P1 Prompt Injection: Instruction Override (HIGH)", "scripts/x.sh · no se pudo leer entero: A security-relevant expression could not be fully resolved."]);
});

test("seguridad: los puntos repetidos van una vez, y si entra no lista lo que no pudo leer entero", () => {
	const parcial = { is_complete: false, ledger_exceptions: [{ path: "SKILL.md", message: "Sin resolver." }, { path: "SKILL.md", message: "Sin resolver." }] };
	assert.deepEqual(seguridadDesdeInforme(informe("CAUTION", { issues: [hallazgo, hallazgo], analysis_completeness: parcial })).puntos.length, 2);
	assert.deepEqual(seguridadDesdeInforme(informe("SAFE", { analysis_completeness: parcial })).puntos, []);
});

test("veredicto: manda lo más estricto entre seguridad y calidad", () => {
	const nada = [];
	const uno = [{ regla: "enlace-roto" }];
	assert.equal(veredicto({ estado: "entra" }, nada), "entra");
	assert.equal(veredicto({ estado: "entra" }, uno), "mirar");
	assert.equal(veredicto({ estado: "mirar" }, nada), "mirar");
	assert.equal(veredicto({ estado: "no-entra" }, nada), "no-entra");
	assert.equal(veredicto({ estado: "incompleta" }, nada), "incompleta");
	assert.equal(veredicto({ estado: "no-entra" }, uno), "no-entra");
	assert.equal(veredicto({ estado: "incompleta" }, uno), "incompleta");
});

test("el comando sin SkillSpector instalado: hace la revisión de calidad, dice cómo instalarlo y sale con 3", () => {
	const carpeta = skill({ "SKILL.md": `${FICHA}Read [x](references/no-existe.md).\n` });
	let salida = "";
	let codigo = 0;
	try {
		execFileSync(process.execPath, [COMANDO, carpeta], { encoding: "utf8", env: { ...process.env, NZC_SKILLSPECTOR: join(carpeta, "no-existe.exe") } });
	} catch (error) {
		salida = String(error.stdout);
		codigo = error.status;
	}
	assert.equal(codigo, 3);
	assert.match(salida, /enlace-roto/);
	assert.match(salida, /instalar-skillspector\.mjs/);
});
