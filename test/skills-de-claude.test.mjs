import test from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { borrar } from "../lib/borrar.ts";
import { carpetasDeSkillsDeClaude, decidirSkillsDeClaude } from "../lib/skills-de-claude.ts";

const skill = (carpeta, nombre) => {
	mkdirSync(join(carpeta, ".claude", "skills", nombre), { recursive: true });
	writeFileSync(join(carpeta, ".claude", "skills", nombre, "SKILL.md"), `---\nname: ${nombre}\ndescription: prueba\n---\nhola\n`);
};

test("encuentra .claude/skills en la carpeta y en las de arriba hasta la raíz del repositorio, sin la personal ni las de afuera", () => {
	const raiz = mkdtempSync(join(tmpdir(), "skills-claude-"));
	try {
		const casa = join(raiz, "casa");
		const proyecto = join(casa, "proyectos", "app");
		const adentro = join(proyecto, "src", "modulo");
		mkdirSync(adentro, { recursive: true });
		mkdirSync(join(proyecto, ".git"));
		skill(casa, "personal");
		skill(join(casa, "proyectos"), "de-afuera");
		skill(proyecto, "revisar");
		skill(join(proyecto, "src"), "del-modulo");
		assert.deepEqual(carpetasDeSkillsDeClaude(adentro, casa), [join(proyecto, "src", ".claude", "skills"), join(proyecto, ".claude", "skills")]);
		assert.deepEqual(carpetasDeSkillsDeClaude(proyecto, casa), [join(proyecto, ".claude", "skills")]);
		const suelta = join(raiz, "suelta", "adentro");
		mkdirSync(suelta, { recursive: true });
		skill(join(raiz, "suelta"), "de-arriba");
		assert.deepEqual(carpetasDeSkillsDeClaude(suelta, casa), []);
		assert.deepEqual(carpetasDeSkillsDeClaude(join(raiz, "suelta"), casa), [join(raiz, "suelta", ".claude", "skills")]);
	} finally {
		borrar(raiz, { carpeta: true });
	}
});

test("una carpeta .claude/skills vacía o sin ningún SKILL.md no cuenta", () => {
	const raiz = mkdtempSync(join(tmpdir(), "skills-claude-"));
	try {
		const casa = join(raiz, "casa");
		const vacia = join(raiz, "vacia");
		mkdirSync(join(vacia, ".claude", "skills", "a-medias"), { recursive: true });
		writeFileSync(join(vacia, ".claude", "skills", "a-medias", "notas.md"), "sin SKILL.md\n");
		const sinSkills = join(raiz, "sin");
		mkdirSync(join(sinSkills, ".claude"), { recursive: true });
		writeFileSync(join(sinSkills, ".claude", "settings.json"), "{}\n");
		assert.deepEqual(carpetasDeSkillsDeClaude(vacia, casa), []);
		assert.deepEqual(carpetasDeSkillsDeClaude(sinSkills, casa), []);
	} finally {
		borrar(raiz, { carpeta: true });
	}
});

test("la decisión: Pi ya preguntó, lo recordado, lo de esta sesión, o preguntar solo con pantalla", () => {
	const d = (o) => decidirSkillsDeClaude({ piPregunto: false, confiadaPorPi: true, recordado: null, deEstaSesion: undefined, conPantalla: true, ...o });
	assert.equal(d({ piPregunto: true, confiadaPorPi: true }), "cargar");
	assert.equal(d({ piPregunto: true, confiadaPorPi: false }), "no");
	assert.equal(d({ piPregunto: true, confiadaPorPi: false, recordado: true }), "no", "lo que Pi decidió en esta sesión manda");
	assert.equal(d({ recordado: true }), "cargar");
	assert.equal(d({ recordado: false }), "no");
	assert.equal(d({ deEstaSesion: true }), "cargar");
	assert.equal(d({ deEstaSesion: false }), "no");
	assert.equal(d({}), "preguntar");
	assert.equal(d({ conPantalla: false }), "no", "sin pantalla, sin una decisión recordada, no se carga");
});
