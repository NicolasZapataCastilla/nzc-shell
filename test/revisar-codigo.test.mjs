import test from "node:test";
import { borrar } from "../lib/borrar.ts";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { execFileSync, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { revisionesQueTocan } from "../config/git-hooks/revisar-codigo.mjs";
import { buscarComentarios, buscarHistoria, buscarInternos, comentarioDe, patronDeAutores, patronInterno, tieneComentarios } from "../config/git-hooks/revisar-historia.mjs";

const HOOKS = fileURLToPath(new URL("../config/git-hooks", import.meta.url));
const conHooks = ["-c", `core.hooksPath=${HOOKS}`, "-c", "user.name=Prueba", "-c", "user.email=prueba@local"];
const git = (cwd, ...a) => execFileSync("git", [...conHooks, ...a], { cwd, encoding: "utf8" });
const guardar = (cwd, mensaje, env = process.env) => spawnSync("git", [...conHooks, "commit", "-q", "-m", mensaje], { cwd, encoding: "utf8", env });

const TSCONFIG = JSON.stringify({ compilerOptions: { strict: true, noEmit: true, target: "es2023", module: "preserve", moduleResolution: "bundler" }, include: ["*.ts"] });
const BIOME = JSON.stringify({ linter: { enabled: true, rules: { preset: "recommended" } }, formatter: { enabled: false }, assist: { enabled: false }, files: { includes: ["*.ts"] } });

function repoNuevo({ tsconfig = true, biome = true } = {}) {
	const dir = mkdtempSync(join(tmpdir(), "revision-"));
	execFileSync("git", ["init", "-q", "-b", "main"], { cwd: dir });
	if (tsconfig) writeFileSync(join(dir, "tsconfig.json"), TSCONFIG);
	if (biome) writeFileSync(join(dir, "biome.json"), BIOME);
	writeFileSync(join(dir, "LEEME.md"), "prueba\n");
	git(dir, "add", "-A");
	git(dir, "commit", "-q", "-m", "inicio");
	return dir;
}

test("revisionesQueTocan: solo con código en el guardado y con la configuración en la raíz", () => {
	const dir = repoNuevo({ biome: false });
	try {
		assert.deepEqual(revisionesQueTocan(dir, ["LEEME.md"]), { contexto: [], historia: [], interno: [], tipos: false, lint: false, go: [] });
		assert.deepEqual(revisionesQueTocan(dir, ["a.ts"]), { contexto: [], historia: ["a.ts"], interno: [], tipos: true, lint: false, go: [] });
		assert.deepEqual(revisionesQueTocan(dir, ["motor/x.go"]), { contexto: [], historia: [], interno: [], tipos: false, lint: false, go: ["motor/x.go"] });
		assert.deepEqual(revisionesQueTocan(dir, ["LEEME.md"], true), { contexto: [], historia: ["LEEME.md"], interno: ["LEEME.md"], tipos: false, lint: false, go: [] });
		assert.deepEqual(revisionesQueTocan(dir, ["motor/x.go"], true).interno, []);
		assert.deepEqual(revisionesQueTocan(dir, ["motor/x.go"], true).historia, [], "el motor heredado conserva los comentarios originales de su autor");
	} finally {
		borrar(dir, { carpeta: true });
	}
});

test("un error de tipos no deja guardar y dice el archivo y la línea; corregido, guarda", () => {
	const dir = repoNuevo();
	try {
		writeFileSync(join(dir, "suma.ts"), 'export const suma = (a: number, b: number): number => a + b;\nexport const total: number = suma(1, "2");\n');
		git(dir, "add", "suma.ts");
		const mal = guardar(dir, "con error");
		assert.notEqual(mal.status, 0);
		assert.match(mal.stderr, /No se guarda/);
		assert.match(mal.stderr, /suma\.ts\(2,/);
		writeFileSync(join(dir, "suma.ts"), "export const suma = (a: number, b: number): number => a + b;\nexport const total: number = suma(1, 2);\n");
		git(dir, "add", "suma.ts");
		const bien = guardar(dir, "sin error");
		assert.equal(bien.status, 0, bien.stderr);
		assert.match(bien.stderr, /tipos, lint sin errores/);
	} finally {
		borrar(dir, { carpeta: true });
	}
});

test("la revisión de tipos no deja su tsconfig temporal en la carpeta temporal", () => {
	const dir = repoNuevo({ biome: false });
	try {
		const raiz = resolve(git(dir, "rev-parse", "--show-toplevel").trim());
		const temporal = join(tmpdir(), "nzc-revision", `${createHash("sha1").update(raiz).digest("hex").slice(0, 12)}.json`);
		writeFileSync(join(dir, "uno.ts"), "export const uno: number = 1;\n");
		git(dir, "add", "uno.ts");
		const r = guardar(dir, "con código");
		assert.equal(r.status, 0, r.stderr);
		assert.match(r.stderr, /tipos sin errores/);
		assert.equal(existsSync(temporal), false, `quedó ${temporal}`);
	} finally {
		borrar(dir, { carpeta: true });
	}
});

test("un aviso del lint no deja guardar", () => {
	const dir = repoNuevo({ tsconfig: false });
	try {
		writeFileSync(join(dir, "x.ts"), "export function f(): number {\n\tconst sinUsar = 1;\n\treturn 2;\n}\n");
		git(dir, "add", "x.ts");
		const r = guardar(dir, "con aviso");
		assert.notEqual(r.status, 0);
		assert.match(r.stderr, /lint/);
		assert.match(r.stderr, /noUnusedVariables/);
	} finally {
		borrar(dir, { carpeta: true });
	}
});

test("un guardado sin código no corre tipos ni lint, aunque el código del repositorio tenga errores", () => {
	const dir = repoNuevo();
	try {
		mkdirSync(join(dir, "docs"));
		writeFileSync(join(dir, "malo.ts"), 'export const n: number = "texto";\n');
		writeFileSync(join(dir, "docs", "nota.md"), "solo texto\n");
		git(dir, "add", "docs/nota.md");
		const r = guardar(dir, "solo documentos");
		assert.equal(r.status, 0, r.stderr);
		assert.doesNotMatch(r.stderr, /tipos|lint/);
	} finally {
		borrar(dir, { carpeta: true });
	}
});

test("sin las herramientas instaladas avisa y deja guardar", () => {
	const dir = repoNuevo();
	const vacia = mkdtempSync(join(tmpdir(), "sin-herramientas-"));
	try {
		writeFileSync(join(dir, "malo.ts"), 'export const n: number = "texto";\n');
		git(dir, "add", "malo.ts");
		const r = guardar(dir, "sin herramientas", { ...process.env, NZC_REVISION_HERRAMIENTAS: vacia });
		assert.equal(r.status, 0, r.stderr);
		assert.match(r.stderr, /falta TypeScript y Biome/);
		assert.match(r.stderr, /extra de la revisión de código: se suma volviendo a correr instalar\.ps1/);
	} finally {
		borrar(dir, { carpeta: true });
		borrar(vacia, { carpeta: true });
	}
});

const com = (texto) => "/" + "/ " + texto;
const diferenciaDe = (archivo, lineas) => [`+++ b/${archivo}`, `@@ -0,0 +1,${lineas.length} @@`, ...lineas.map((l) => `+${l}`)].join("\n");

test("buscarHistoria reconoce fechas, quién lo decidió y cómo era antes, con archivo y línea", () => {
	const lineas = [
		"const a = 1;",
		com("Se guarda al cerrar. " + "19/11/" + "2026"),
		com("Decisión " + "del usuario: sin animación."),
		com("Abre el menú (antes " + "se cerraba)."),
		"# esto no es comentario en .ts",
	];
	const h = buscarHistoria(diferenciaDe("x.ts", lineas));
	assert.deepEqual(h.map((x) => [x.linea, x.familia]), [[2, "fecha"], [3, "quién lo pidió o decidió"], [4, "cómo era antes"]]);
});

test("buscarHistoria deja pasar lo vigente, lo que va entre comillas y la excepción con motivo", () => {
	const lineas = [
		com("Antes de guardar se revisan las claves (antes de subir, también)."),
		com('Formato del registro: "21/11/' + '2026 a las 10:00 hrs".'),
		com("nzc-ignore historia: ejemplo del formato"),
		com("* [H1] 21/11/" + "2026 · pregunta"),
		'const url = "https://ejemplo.pe/2026-11-21";',
	];
	assert.deepEqual(buscarHistoria(diferenciaDe("x.ts", lineas)), []);
});

test("los nombres de los autores salen de Git y cuentan como quién lo pidió; las palabras comunes no", () => {
	const autores = patronDeAutores(["Ramira Quispe", "Prueba", "Entorno"]);
	assert.ok(autores);
	assert.equal(buscarHistoria(diferenciaDe("x.ts", [com("Así lo quiso Ramíra.")]), autores).length, 1);
	assert.equal(buscarHistoria(diferenciaDe("x.ts", [com("Una prueba de nzc-shell.")]), autores).length, 0);
});

test("en un repositorio de producto, los documentos .md cuentan la línea entera; los avisos de licencia no se revisan", () => {
	assert.equal(buscarHistoria(diferenciaDe("docs/x.md", ["Se decidi" + "ó usar la barra abajo."])).length, 1);
	assert.equal(buscarHistoria(diferenciaDe("docs/x.md", ["Formato: `21/11/" + "2026 a las 10:00 hrs`."])).length, 0);
	assert.equal(tieneComentarios("AVISOS-DE-TERCEROS.md", true), false);
	assert.equal(tieneComentarios("LICENSE-engram", true), false);
	assert.equal(tieneComentarios("docs/vision.md", true), true);
	assert.equal(tieneComentarios("docs/vision.md"), false, "fuera de un repositorio de producto, los documentos no se revisan");
});

test("la lista interna frena sus expresiones en cualquier línea nueva, también entre comillas", () => {
	const patron = patronInterno("# comentario\nPalabraReservada\n\\bOtraCosa\\b\n\n");
	const lineas = ['const t = "una PalabraReservada aquí";', "texto limpio", "la otracosa también", "OtraCosaMás no"];
	assert.deepEqual(buscarInternos(diferenciaDe("lib/x.ts", lineas), patron).map((h) => [h.linea, h.termino]), [[1, "PalabraReservada"], [3, "otracosa"]]);
	assert.deepEqual(buscarInternos(diferenciaDe("AVISOS-DE-TERCEROS.md", ["PalabraReservada"]), patron), []);
	assert.deepEqual(buscarInternos(diferenciaDe("lib/x.ts", ["// nzc-ignore interno: nombre de un formato", "PalabraReservada"]), patron), []);
	assert.equal(patronInterno("# solo comentarios\n\n"), undefined);
});

test("en PowerShell y Bash el comentario va con #", () => {
	assert.equal(comentarioDe("Write-Host 'hola' # a pedido " + "del usuario", "instalar.ps1"), "a pedido " + "del usuario");
	assert.equal(buscarHistoria(diferenciaDe("instalar.ps1", ["# Paso 2 (antes" + ": paso 3)"])).length, 1);
});

test("un comentario nuevo con historia no deja guardar; uno viejo no frena aunque el archivo cambie", () => {
	const dir = repoNuevo({ tsconfig: false, biome: false });
	try {
		writeFileSync(join(dir, "viejo.mjs"), [com("Decisión " + "del fundador: tal cual."), "export const a = 1;", ""].join("\n"));
		execFileSync("git", ["add", "viejo.mjs"], { cwd: dir });
		execFileSync("git", ["-c", "user.name=P", "-c", "user.email=p@l", "commit", "-q", "--no-verify", "-m", "viejo"], { cwd: dir });
		writeFileSync(join(dir, "viejo.mjs"), [com("Decisión " + "del fundador: tal cual."), "export const a = 2;", ""].join("\n"));
		git(dir, "add", "viejo.mjs");
		const viejo = guardar(dir, "cambia el código, no el comentario");
		assert.equal(viejo.status, 0, viejo.stderr);
		writeFileSync(join(dir, "nuevo.mjs"), [com("Así lo pidi" + "ó el dueño el 21 de " + "noviembre."), "export const b = 1;", ""].join("\n"));
		git(dir, "add", "nuevo.mjs");
		const nuevo = guardar(dir, "comentario con historia");
		assert.notEqual(nuevo.status, 0);
		assert.match(nuevo.stderr, /historia/);
		assert.match(nuevo.stderr, /nuevo\.mjs:1/);
	} finally {
		borrar(dir, { carpeta: true });
	}
});

test("un archivo de contexto que pasa el tope no deja guardar; dentro del tope, sí", () => {
	const dir = repoNuevo({ tsconfig: false, biome: false });
	try {
		mkdirSync(join(dir, "parte"));
		writeFileSync(join(dir, "parte", "AGENTS.md"), "# Reglas\n" + "Una regla corta.\n".repeat(400));
		git(dir, "add", "parte/AGENTS.md");
		const largo = guardar(dir, "contexto largo");
		assert.notEqual(largo.status, 0);
		assert.match(largo.stderr, /contexto/);
		assert.match(largo.stderr, /parte\/AGENTS\.md: .* caracteres; sobran/);
		writeFileSync(join(dir, "parte", "AGENTS.md"), "# Reglas\nUna regla corta.\n");
		git(dir, "add", "parte/AGENTS.md");
		const corto = guardar(dir, "contexto corto");
		assert.equal(corto.status, 0, corto.stderr);
		assert.deepEqual(revisionesQueTocan(dir, ["CLAUDE.md", "docs/x.md"]).contexto, ["CLAUDE.md"]);
	} finally {
		borrar(dir, { carpeta: true });
	}
});

test("buscarComentarios: en el código del producto, toda línea nueva con comentario se frena, con archivo y línea", () => {
	const lineas = ["const a = 1;", com("explica algo"), `const b = 2; ${com("al final")}`, "/" + "* bloque *" + "/", "const c = 3;"];
	assert.deepEqual(buscarComentarios(diferenciaDe("lib/x.ts", lineas)).map((h) => h.linea), [2, 3, 4]);
	assert.deepEqual(buscarComentarios(diferenciaDe("instalar.ps1", ["Write-Host 'hola' # nota", "# otra"])).map((h) => h.linea), [1, 2]);
});

test("buscarComentarios deja pasar lo que va entre comillas, las directivas de Go, el motor heredado y los documentos", () => {
	const lineas = ['const u = "https://ejemplo.pe";', `const c = "cmd /${"/"}c dir";`, "const t = `a /" + "/ b`;", 'const m = "**Qué**: algo";'];
	assert.deepEqual(buscarComentarios(diferenciaDe("lib/x.ts", lineas)), []);
	assert.deepEqual(buscarComentarios(diferenciaDe("motor/internal/x.go", ["/" + "/go:embed static", com("de Engram")])), []);
	assert.deepEqual(buscarComentarios(diferenciaDe("cmd/x.go", ["/" + "/go:build windows"])), []);
	assert.deepEqual(buscarComentarios(diferenciaDe("docs/x.md", [com("texto")])), []);
	assert.deepEqual(buscarComentarios(diferenciaDe("instalar.ps1", ['$c = "#FFF"', 'Write-Host "paso # 2"'])), []);
});

test("en un repositorio de producto un comentario nuevo no deja guardar; fuera de uno, sí", () => {
	const dir = repoNuevo({ tsconfig: false, biome: false });
	const lista = join(tmpdir(), `lista-interna-${Date.now()}.txt`);
	try {
		writeFileSync(join(dir, "a.mjs"), [`export const a = 1; ${com("una nota")}`, ""].join("\n"));
		git(dir, "add", "a.mjs");
		const libre = guardar(dir, "fuera de un producto");
		assert.equal(libre.status, 0, libre.stderr);
		writeFileSync(lista, "NadaQueBuscar\n");
		git(dir, "config", "--local", "nzc.terminosInternos", lista);
		writeFileSync(join(dir, "b.mjs"), [`export const b = 1; ${com("otra nota")}`, ""].join("\n"));
		git(dir, "add", "b.mjs");
		const producto = guardar(dir, "en un producto");
		assert.notEqual(producto.status, 0);
		assert.match(producto.stderr, /comentarios/);
		assert.match(producto.stderr, /b\.mjs:1/);
	} finally {
		borrar(dir, { carpeta: true });
		borrar(lista);
	}
});
