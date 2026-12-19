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

test("crear-skill cuida que una skill nueva no se dispare con lo mismo que otra disponible", () => {
	const texto = readFileSync(join(SKILLS, "crear-skill", "SKILL.md"), "utf8");
	assert.match(texto, /`description` would have the same trigger words as another skill[^\n]*what sets it apart/);
});

const CREAR = readFileSync(join(SKILLS, "crear-skill", "SKILL.md"), "utf8");
const MOLDE = readFileSync(join(SKILLS, "crear-skill", "references", "molde.md"), "utf8");

test("crear-skill corre primero el caso principal sin la skill, y si ya sale bien no la crea", () => {
	assert.match(CREAR, /\*\*Run the baseline first\.\*\*[^\n]*WITHOUT the skill[^\n]*not needed/);
	assert.match(MOLDE, /sin la skill/i);
});

test("crear-skill: la descripción dice qué entrega y cuándo, sin resumir sus pasos, y la suya también", () => {
	assert.match(CREAR, /`description`:[^\n]*never its steps[^\n]*one per distinct situation/);
	const propia = ficha(CREAR).description.split(/\bUse when\b/)[0];
	assert.equal(propia.split(/[.;]\s/).filter((s) => s.trim()).length, 1, "una sola frase antes de Use when");
	assert.doesNotMatch(propia, /\b(first|then|tests?|saves?)\b/i, "sin los pasos");
});

test("crear-skill: la que solo llama la persona va con disable-model-invocation", () => {
	assert.match(CREAR, /disable-model-invocation: true/);
	assert.match(MOLDE, /disable-model-invocation: true/);
});

test("crear-skill: reglas en positivo con su porqué; la prohibición solo como límite duro", () => {
	assert.match(CREAR, /what to do and why[^\n]*hard limit/);
	assert.doesNotMatch(CREAR, /^Never:/m, "crear-skill termina con sus límites dichos en positivo");
	assert.doesNotMatch(MOLDE, /^Never:/m, "el molde no invita a una lista de prohibiciones");
});

test("crear-skill: lo que el proyecto ya responde no se copia", () => {
	assert.match(CREAR, /cannot answer by looking[^\n]*goes stale/);
});

test("crear-skill: los scripts se llaman con su intérprete", () => {
	assert.match(CREAR, /through its interpreter \(`node scripts\//);
	assert.match(MOLDE, /intérprete/);
});

test("crear-skill: el procedimiento, no el parche de un modelo", () => {
	assert.match(CREAR, /describe the capability[^\n]*one model gets something wrong/);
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

test("crear-skill: si el pedido ya dice dónde guardar la skill, no lo vuelve a preguntar; el clic que vale es el de la ventana de permiso", () => {
	const paso = /^6\. \*\*Save it[\s\S]*?(?=^7\.)/m.exec(CREAR)?.[0] ?? "";
	assert.ok(paso, "el paso 6 dice cómo guardarla");
	assert.match(paso, /already said where/i, "si la persona ya lo dijo, se guarda ahí");
	assert.match(paso, /permission window|approval window/i, "el clic es el de la ventana que pide permiso para escribir fuera del proyecto");
	assert.match(paso, /ask .*only if/i, "solo pregunta si el pedido no lo dice");
});

test("crear-skill: el borrador se prueba en una carpeta temporal nueva y no se borra al terminar", () => {
	const paso = /^5\. \*\*Test it[\s\S]*?(?=^6\.)/m.exec(CREAR)?.[0] ?? "";
	assert.ok(paso, "el paso 5 dice cómo probarla");
	assert.match(paso, /new temporary folder/i);
	assert.match(paso, /mktemp -d/);
	assert.match(paso, /leave .*temporary folder/i, "borrarla con todo lo que tiene abre la ventana de algo sin vuelta atrás");
});

test("conectar-herramienta: revisa el paquete en una carpeta temporal nueva, sin borrar nada antes", () => {
	const texto = readFileSync(join(SKILLS, "conectar-herramienta", "SKILL.md"), "utf8");
	const paso = /^4\. \*\*Review before adopting it\.\*\*[\s\S]*?(?=^5\.)/m.exec(texto)?.[0] ?? "";
	assert.ok(paso, "el paso 4 dice cómo revisarlo");
	assert.match(paso, /new temporary folder/i);
	assert.match(paso, /mktemp -d/);
	assert.match(paso, /without deleting/i, "no borra una carpeta antes, para que la guardia no pregunte por algo que no tiene vuelta atrás");
	assert.match(paso, /--ignore-scripts/, "el paquete se baja sin correr su código");
});

test("crear-skill: si la persona pidió crearla, la crea aunque el caso principal ya salga bien sin ella, sin volver a preguntar", () => {
	const paso = /^3\. \*\*Run the baseline first[\s\S]*?(?=^4\.)/m.exec(CREAR)?.[0] ?? "";
	assert.ok(paso, "el paso 3 dice qué hacer con el resultado sin la skill");
	assert.match(paso, /only proposed the idea[^\n]*not needed/i, "si solo se propuso la idea, dice que no hace falta");
	assert.match(paso, /asked to create it, create it without asking again/i, "si la pidió, la crea sin otra pregunta");
});

test("crear-skill: guarda los archivos finales escribiéndolos, para que se abra la ventana de permiso", () => {
	const paso = /^6\. \*\*Save it[\s\S]*?(?=^7\.)/m.exec(CREAR)?.[0] ?? "";
	assert.match(paso, /file-writing capability, not by copying the draft with the console/i, "una copia con la consola no abre la ventana");
});

test("crear-skill: una skill, un trabajo; si no se dice en una frase, se parte, y su nombre es el trabajo", () => {
	const paso = /^1\. \*\*Understand the job[\s\S]*?(?=^2\.)/m.exec(CREAR)?.[0] ?? "";
	assert.match(paso, /one job/i);
	assert.match(paso, /one sentence[^\n]*split/i);
	assert.match(paso, /name[^\n]*the job, not the (domain|topic)/i);
});

test("crear-skill: con una skill vecina, la descripción cierra diciendo para qué no es y cuál la toma; apunta a 350 caracteres", () => {
	assert.match(CREAR, /Not for <[^>]+>: use `<[^>]+>`/);
	assert.match(CREAR, /an existing skill/i);
	assert.match(CREAR, /aim for 350 characters/i);
});

test("crear-skill: la forma de cada regla según la falla que evita", () => {
	assert.match(CREAR, /forgets a piece[^\n]*(slot|field) in the template/i, "lo que se olvida va como un casillero que hay que llenar");
	assert.match(CREAR, /shape of the output[^\n]*show the shape/i, "la forma de la salida se muestra, no se prohíbe");
	assert.match(CREAR, /"When <[^>]+>, <[^>]+>"/, "lo que depende de la situación va como condición");
});

test("crear-skill: cada archivo de references/ está enlazado desde SKILL.md, también en el molde", () => {
	assert.match(CREAR, /every file in `references\/` is linked from SKILL\.md/i);
	assert.match(MOLDE, /cada archivo de `references\/` est[aá] enlazado desde SKILL\.md/i);
});

test("crear-skill: el caso que no debe cargarla dice qué skill lo toma, y cada cosa a comprobar falla sin la skill", () => {
	const paso = /^5\. \*\*Test it[\s\S]*?(?=^6\.)/m.exec(CREAR)?.[0] ?? "";
	assert.match(paso, /must NOT load it[^\n]*which skill (takes|handles) it/i);
	assert.match(paso, /would (fail|go wrong) without the skill/i);
	assert.match(MOLDE, /\| La toma \|/, "el molde de evals.md tiene la columna de qué skill lo toma");
});

test("crear-skill: mejorar una skill que ya existe empieza por un informe y cambia solo lo aprobado, sin perder su intención", () => {
	const parte = /\*\*To improve a skill that already exists[\s\S]*?(?=^1\.)/m.exec(CREAR)?.[0] ?? "";
	assert.ok(parte, "tiene su camino para mejorar");
	assert.match(parte, /report/i);
	assert.match(parte, /only what the person approves/i);
	assert.match(parte, /author's intent/i);
	assert.match(parte, /move[^\n]*instead of deleting/i);
	assert.match(parte, /never invent/i);
});

test("crear-skill: una skill ajena pasa por la revisión de skills antes de usar algo de ella, y si falta SkillSpector lo ofrece", () => {
	const paso = /^2\. \*\*Search before writing[\s\S]*?(?=^3\.)/m.exec(CREAR)?.[0] ?? "";
	assert.match(paso, /node \.\.\/\.\.\/config\/skills\/revisar-skill\.mjs <folder>/);
	assert.match(paso, /"no entra"[^\n]*not use/i);
	assert.match(paso, /instalar-skillspector\.mjs[^\n]*only if the person (accepts|agrees)/i);
});

test("Pi lee la ficha de cada skill del catálogo sin avisos", async (t) => {
	const ruta = join(process.env.APPDATA ?? "", "npm", "node_modules", "@earendil-works", "pi-coding-agent", "dist", "core", "skills.js");
	if (!existsSync(ruta)) return t.skip("Pi no está instalado en este equipo");
	const { loadSkillsFromDir } = await import(pathToFileURL(ruta).href);
	const { skills: leidas, diagnostics } = loadSkillsFromDir({ dir: SKILLS, source: "prueba" });
	assert.deepEqual(diagnostics.map((d) => `${d.path}: ${d.message}`), []);
	assert.equal(leidas.length, skills.length);
});
