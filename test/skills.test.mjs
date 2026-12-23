import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const SKILLS = join(dirname(fileURLToPath(import.meta.url)), "..", "skills");

function ficha(texto) {
	const m = /^---\r?\n([\s\S]*?)\r?\n---/.exec(texto);
	if (!m) return {};
	return Object.fromEntries(m[1].split(/\r?\n/).map((l) => /^([a-z-]+):\s*(.*)$/.exec(l)).filter(Boolean).map((x) => [x[1], x[2].trim()]));
}

const skills = readdirSync(SKILLS).filter((n) => statSync(join(SKILLS, n)).isDirectory());

const RELLENO = new Set("a an the and or of to for in on at by with from as it its is are be this that these their they them when use person asks ask says say".split(" "));
const raiz = (p) => p.replace(/(ing|es|s)$/u, "");
function palabrasDelCuando(descripcion) {
	const cuando = (descripcion ?? "").split(/\bUse when\b/)[1] ?? "";
	const palabras = cuando.toLowerCase().replace(/[^\p{L}\p{N}\s]+/gu, " ").split(/\s+/);
	return new Set(palabras.filter((p) => p.length > 2 && !RELLENO.has(p)).map(raiz));
}
function seDisparanConLoMismo(a, b) {
	const pa = palabrasDelCuando(a);
	const pb = palabrasDelCuando(b);
	const comunes = [...pa].filter((p) => pb.has(p));
	const menor = Math.min(pa.size, pb.size);
	return menor > 0 && comunes.length * 2 >= menor ? comunes : null;
}

test("el aviso de skills que se disparan con lo mismo salta cuando debe, y solo entonces", () => {
	const crear = "Create a skill. Use when the person asks to create, write or improve a skill.";
	assert.ok(seDisparanConLoMismo(crear, "Review skills. Use when the person asks to improve a skill."), "mejorar una skill en las dos");
	assert.equal(seDisparanConLoMismo(crear, "Connect a tool. Use when the person asks to connect or link a service."), null, "temas distintos");
	assert.equal(seDisparanConLoMismo(crear, "Sin la parte de cuándo."), null, "sin Use when no compara");
});

const leer = (...p) => readFileSync(join(SKILLS, ...p), "utf8");
const CREAR = leer("crear-skill", "SKILL.md");
const ESCRIBIR = leer("crear-skill", "references", "como-escribirla.md");
const MOLDE = leer("crear-skill", "references", "molde.md");
const HOOK = leer("crear-hook", "SKILL.md");
const parte = (texto, desde, hasta) => {
	const i = texto.indexOf(desde);
	assert.ok(i >= 0, `dice ${desde}`);
	return texto.slice(i, hasta ? texto.indexOf(hasta, i) : undefined);
};

test("crear-skill es corta: lo que se lee siempre no pasa de 700 palabras y el detalle va aparte", () => {
	assert.ok(CREAR.split(/\s+/).length <= 700, String(CREAR.split(/\s+/).length));
	assert.match(CREAR, /references\/molde\.md[^\n]*references\/como-escribirla\.md/);
});

test("crear-skill parte de los errores aprendidos y los cierra al terminar", () => {
	assert.match(CREAR, /mistake in `<learned>`[^\n]*Start from it/);
	assert.match(parte(CREAR, "6. **Close", "## Improve"), /`aprendido` \(resuelto, its id and the skill's name\)/);
	assert.match(HOOK, /comes from a mistake in `<learned>`/);
	assert.match(parte(HOOK, "6. **Close"), /`aprendido` \(resuelto/);
});

test("crear-skill: manda a un comando, a un hook o a una conexión lo que no es una skill", () => {
	for (const otra of [/`recetario`/, /skill `crear-hook`/, /skill `conectar-herramienta`/]) assert.match(parte(CREAR, "| Situation", "## Create"), otra);
});

test("crear-skill: un trabajo por skill, con un nombre de 2 a 4 palabras que lo diga", () => {
	assert.match(CREAR, /does not fit in one sentence, it is two skills/);
	assert.match(CREAR, /Name it after the job in 2 to 4 words/);
	assert.match(CREAR, /asked for it, create it without asking whether it is needed/);
});

test("crear-skill y crear-hook no gastan ayudantes ni rondas: se prueban una vez con un caso real", () => {
	assert.match(parte(CREAR, "5. **Try it now", "6. **Close"), /once,\*\*[^\n]*without helpers[^\n]*one round/);
	for (const t of [CREAR, ESCRIBIR, MOLDE, HOOK]) assert.doesNotMatch(t, /`delegar`|cheap model|3 rounds/);
});

test("crear-skill: guarda escribiendo cada archivo, para que se abra la ventana de permiso, y pregunta dónde solo si no se sabe", () => {
	const paso = parte(CREAR, "4. **Save it", "5. **Try it");
	assert.match(paso, /already said where[^\n]*do not ask/);
	assert.match(paso, /file-writing capability: the permission window it opens is the click/);
});

test("mejorar una skill: primero la lista de cambios, solo lo aprobado, sin perder la intención y con vuelta atrás", () => {
	const mejorar = parte(CREAR, "## Improve");
	assert.match(mejorar, /Show a short list first[^\n]*only what the person approves/);
	assert.match(mejorar, /Keep the author's intent/);
	assert.match(mejorar, /Fix the rule that failed instead of adding another/);
	assert.match(mejorar, /out of date|still true/);
	assert.match(mejorar, /previous version is kept/);
	assert.match(HOOK, /To improve one[^\n]*previous version is kept/);
});

test("cómo escribirla: la descripción dice qué entrega y cuándo, sin sus pasos, y la de crear-skill cumple", () => {
	assert.match(ESCRIBIR, /never its steps/);
	assert.match(ESCRIBIR, /same trigger words as another skill[^\n]*what sets it apart: "Not for <[^>]+>: use `<[^>]+>`"/);
	assert.match(ESCRIBIR, /Aim for 350 characters/);
	assert.match(ESCRIBIR, /disable-model-invocation: true/);
	const propia = ficha(CREAR).description.split(/\bUse when\b/)[0];
	assert.equal(propia.split(/[.;]\s/).filter((s) => s.trim()).length, 1, "una sola frase antes de Use when");
	assert.doesNotMatch(propia, /\b(first|then|tests?|saves?)\b/i, "sin los pasos");
});

test("cómo escribirla: reglas en positivo con su porqué, sin copiar lo que el proyecto ya dice ni parchar un modelo", () => {
	assert.match(ESCRIBIR, /what to do and why[^\n]*hard limit/);
	assert.match(ESCRIBIR, /a copy goes stale/);
	assert.match(ESCRIBIR, /Describe the capability[^\n]*one model gets wrong/);
	assert.match(ESCRIBIR, /something forgotten becomes a slot[^\n]*showing the right one[^\n]*"situation, what to do"/);
	assert.match(ESCRIBIR, /through its interpreter \(`node scripts\//);
	assert.doesNotMatch(MOLDE, /^Never:/m, "el molde no invita a una lista de prohibiciones");
});

test("ningún par de skills del catálogo se dispara con lo mismo", () => {
	const fichas = skills.map((n) => [n, ficha(readFileSync(join(SKILLS, n, "SKILL.md"), "utf8")).description]);
	for (let i = 0; i < fichas.length; i++) {
		for (let j = i + 1; j < fichas.length; j++) {
			const comunes = seDisparanConLoMismo(fichas[i][1], fichas[j][1]);
			assert.equal(comunes, null, `${fichas[i][0]} y ${fichas[j][0]} se disparan con lo mismo (${comunes?.join(", ")}): cambia la descripción de una para que diga qué la distingue`);
		}
	}
});

test("el catálogo trae conectar-herramienta, crear-skill, crear-hook y planear-proposito", () => {
	for (const n of ["conectar-herramienta", "crear-skill", "crear-hook", "planear-proposito"]) assert.ok(skills.includes(n), n);
});

for (const nombre of skills) {
	test(`skill ${nombre}: ficha válida y enlaces que existen`, () => {
		const ruta = join(SKILLS, nombre, "SKILL.md");
		assert.ok(existsSync(ruta), "tiene SKILL.md");
		const texto = readFileSync(ruta, "utf8");
		const f = ficha(texto);
		assert.equal(f.name, nombre, "el nombre es el de su carpeta");
		assert.match(f.name, /^[a-z0-9]+(-[a-z0-9]+)*$/, "minúsculas, números y guiones simples");
		assert.ok(f.name.length <= 64, "hasta 64 caracteres");
		assert.ok(f.description && f.description.length <= 1024, "descripción de hasta 1024 caracteres");
		assert.match(f.description, /\bUse when\b/, "la descripción dice cuándo usarla");
		for (const [, enlace] of texto.matchAll(/\]\(((?:references|scripts|assets)\/[^)]+)\)/g)) {
			assert.ok(existsSync(join(SKILLS, nombre, enlace)), `existe ${enlace}`);
		}
		assert.ok(texto.split(/\r?\n/).length < 500, "cuerpo corto");
	});
}

test("conectar-herramienta: revisa el paquete en una carpeta temporal nueva, sin borrar nada antes", () => {
	const texto = readFileSync(join(SKILLS, "conectar-herramienta", "SKILL.md"), "utf8");
	const paso = /^4\. \*\*Review before adopting it\.\*\*[\s\S]*?(?=^5\.)/m.exec(texto)?.[0] ?? "";
	assert.ok(paso, "el paso 4 dice cómo revisarlo");
	assert.match(paso, /new temporary folder/i);
	assert.match(paso, /mktemp -d/);
	assert.match(paso, /without deleting/i, "no borra una carpeta antes, para que la guardia no pregunte por algo que no tiene vuelta atrás");
	assert.match(paso, /--ignore-scripts/, "el paquete se baja sin correr su código");
});

test("Pi lee la ficha de cada skill del catálogo sin avisos", async (t) => {
	const ruta = join(process.env.APPDATA ?? "", "npm", "node_modules", "@earendil-works", "pi-coding-agent", "dist", "core", "skills.js");
	if (!existsSync(ruta)) return t.skip("Pi no está instalado en este equipo");
	const { loadSkillsFromDir } = await import(pathToFileURL(ruta).href);
	const { skills: leidas, diagnostics } = loadSkillsFromDir({ dir: SKILLS, source: "prueba" });
	assert.deepEqual(diagnostics.map((d) => `${d.path}: ${d.message}`), []);
	assert.equal(leidas.length, skills.length);
});
