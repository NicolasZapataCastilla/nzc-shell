import test from "node:test";
import { borrar } from "../lib/borrar.ts";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";
import { pathToFileURL } from "node:url";

const ALTA = JSON.stringify(pathToFileURL(join(import.meta.dirname, "..", "lib", "alta-en-sitio.ts")).href);
const IDENTIDAD = { GIT_AUTHOR_NAME: "P", GIT_AUTHOR_EMAIL: "p@l", GIT_COMMITTER_NAME: "P", GIT_COMMITTER_EMAIL: "p@l" };
const git = (cwd, ...a) => execFileSync("git", a, { cwd, encoding: "utf8", env: { ...process.env, ...IDENTIDAD } }).trim();

const DEL_ENTORNO = new Set(["proyecto.json", "AGENTS.md", ".gitignore", ".engram/config.json"]);

function traer(casa, carpeta) {
	const guion = `const E = await import(${ALTA}); try { await E.darDeAltaEnSitio(${JSON.stringify(carpeta)}); console.log("null"); } catch (e) { console.log(JSON.stringify(e.message)); }`;
	const salida = execFileSync(process.execPath, ["--input-type=module", "-e", guion], { env: { ...process.env, ...IDENTIDAD, USERPROFILE: casa, HOME: casa }, encoding: "utf8" }).trim();
	return JSON.parse(salida.split("\n").pop());
}

function foto(carpeta) {
	const archivos = {};
	const mirar = (dir) => {
		for (const h of readdirSync(dir, { withFileTypes: true })) {
			const ruta = join(dir, h.name);
			const rel = relative(carpeta, ruta).replaceAll("\\", "/");
			if (rel === ".git" || rel === "0_Memoria" || DEL_ENTORNO.has(rel)) continue;
			if (h.isDirectory()) mirar(ruta);
			else archivos[rel] = createHash("sha256").update(readFileSync(ruta)).digest("hex");
		}
	};
	mirar(carpeta);
	return archivos;
}

function escribir(carpeta, archivos) {
	for (const [rel, texto] of Object.entries(archivos)) {
		mkdirSync(dirname(join(carpeta, rel)), { recursive: true });
		writeFileSync(join(carpeta, rel), texto);
	}
}

function nuevaCasa() {
	const casa = mkdtempSync(join(tmpdir(), "traer-"));
	mkdirSync(join(casa, ".organizacion-agentica"), { recursive: true });
	return casa;
}

test("una carpeta sin Git: sus archivos quedan iguales, el primer guardado los trae y deja fuera las claves y las dependencias", () => {
	const casa = nuevaCasa();
	try {
		const carpeta = join(casa, "Documentos", "presupuesto 2027");
		escribir(carpeta, {
			"notas.md": "# Notas\r\ncon fin de línea de Windows\r\n",
			"datos/ventas.csv": "mes,total\nenero,10\n",
			"datos/año pasado/resumen.txt": "con tilde y ñ\n",
			".env": "CLAVE=valor-secreto\n",
			"node_modules/paquete/index.js": "module.exports = 1;\n",
		});
		const antes = foto(carpeta);
		assert.equal(traer(casa, carpeta), null);
		assert.deepEqual(foto(carpeta), antes, "ningún archivo cambia ni desaparece");
		assert.equal(git(carpeta, "log", "--format=%s"), "Inicio del proyecto");
		const guardados = git(carpeta, "-c", "core.quotepath=false", "ls-files").split("\n");
		for (const f of ["notas.md", "datos/ventas.csv", "datos/año pasado/resumen.txt"]) assert.ok(guardados.includes(f), f);
		assert.ok(!guardados.includes(".env"), "la clave no entra al historial");
		assert.ok(!guardados.some((f) => f.startsWith("node_modules/")), "las dependencias no entran al historial");
		assert.equal(git(carpeta, "status", "--short"), "", "todo quedó guardado o ignorado");
	} finally {
		borrar(casa, { carpeta: true });
	}
});

test("un repositorio con historia: guardados, ramas, etiquetas, cambios a medias y lo apartado quedan como estaban", () => {
	const casa = nuevaCasa();
	try {
		const carpeta = join(casa, "mi-app");
		escribir(carpeta, { "src/app.js": "v1\n", ".gitignore": "# mío\r\n*.log\r\n/salida/\r\n", "LEEME.md": "hola\n" });
		git(carpeta, "init", "-q", "-b", "master");
		git(carpeta, "add", "-A");
		git(carpeta, "commit", "-q", "-m", "Primero");
		git(carpeta, "tag", "-a", "v1.0", "-m", "versión 1");
		git(carpeta, "switch", "-q", "-c", "experimento");
		escribir(carpeta, { "src/prueba.js": "x\n" });
		git(carpeta, "add", "-A");
		git(carpeta, "commit", "-q", "-m", "Prueba");
		git(carpeta, "switch", "-q", "master");
		escribir(carpeta, { "src/app.js": "v2\n" });
		git(carpeta, "commit", "-q", "-am", "Segundo");
		escribir(carpeta, { "src/app.js": "v3 a medias\n" });
		git(carpeta, "stash", "-q");
		escribir(carpeta, { "src/app.js": "v4 en el índice\n" });
		git(carpeta, "add", "src/app.js");
		escribir(carpeta, { "src/app.js": "v5 sin agregar\n", "borrador.txt": "nuevo\n", "error.log": "ignorado\n" });
		const estado = () => ({
			cabeza: git(carpeta, "rev-parse", "HEAD"),
			rama: git(carpeta, "branch", "--show-current"),
			ramas: git(carpeta, "for-each-ref", "--format=%(refname) %(objectname)"),
			apartado: git(carpeta, "stash", "list", "--format=%H"),
			indice: git(carpeta, "diff", "--cached"),
			sinAgregar: git(carpeta, "diff", "--", "src"),
		});
		const antes = { estado: estado(), archivos: foto(carpeta), gitignore: readFileSync(join(carpeta, ".gitignore"), "utf8") };
		assert.equal(traer(casa, carpeta), null);
		assert.deepEqual(estado(), antes.estado, "ni un guardado, rama, etiqueta, apartado ni cambio a medias se mueve");
		assert.deepEqual(foto(carpeta), antes.archivos, "ningún archivo cambia ni desaparece");
		const gitignore = readFileSync(join(carpeta, ".gitignore"), "utf8");
		assert.ok(gitignore.startsWith(antes.gitignore), "lo que tenía el .gitignore queda igual, al principio");
		assert.match(gitignore, /\/proyecto\.json/);
		const cambios = git(carpeta, "status", "--short", "--untracked-files=all").split("\n");
		assert.ok(cambios.includes("?? AGENTS.md") && cambios.some((l) => /^ ?M \.gitignore$/.test(l)), `lo que suma el alta queda como cambios para guardar: ${JSON.stringify(cambios)}`);
		assert.ok(!cambios.some((l) => /proyecto\.json|0_Memoria|error\.log/.test(l)), "lo de nzc-shell y lo ignorado no aparecen");
	} finally {
		borrar(casa, { carpeta: true });
	}
});

test("un proyecto que ya usa otro agente: sus instrucciones, su configuración y sus skills quedan intactas y no nace un AGENTS.md", () => {
	const casa = nuevaCasa();
	try {
		const conClaude = join(casa, "con-claude");
		escribir(conClaude, {
			"CLAUDE.md": "# Reglas\nusa pnpm\n",
			".claude/settings.json": '{ "permissions": { "allow": ["Bash(pnpm test)"] } }\n',
			".claude/skills/revisar/SKILL.md": "---\nname: revisar\ndescription: revisa\n---\nrevisa\n",
			".claude/commands/subir.md": "sube\n",
			"src/index.ts": "export {};\n",
		});
		const conAgents = join(casa, "con-agents");
		escribir(conAgents, { "AGENTS.md": "# Mis reglas\n", ".agents/skills/probar/SKILL.md": "---\nname: probar\ndescription: prueba\n---\nprueba\n" });
		for (const carpeta of [conClaude, conAgents]) {
			git(carpeta, "init", "-q", "-b", "main");
			git(carpeta, "add", "-A");
			git(carpeta, "commit", "-q", "-m", "Inicio");
		}
		const antes = { claude: foto(conClaude), agents: readFileSync(join(conAgents, "AGENTS.md"), "utf8") };
		assert.equal(traer(casa, conClaude), null);
		assert.equal(traer(casa, conAgents), null);
		assert.deepEqual(foto(conClaude), antes.claude, "CLAUDE.md y .claude quedan iguales");
		assert.equal(existsSync(join(conClaude, "AGENTS.md")), false, "con CLAUDE.md no nace un AGENTS.md: el agente lee el que había");
		assert.equal(readFileSync(join(conAgents, "AGENTS.md"), "utf8"), antes.agents, "su AGENTS.md no se pisa");
		assert.ok(existsSync(join(conAgents, ".agents", "skills", "probar", "SKILL.md")));
	} finally {
		borrar(casa, { carpeta: true });
	}
});

test("un repositorio con un submódulo también se puede traer, sin tocar el submódulo", () => {
	const casa = nuevaCasa();
	try {
		const libreria = join(casa, "libreria");
		escribir(libreria, { "lib.js": "1\n" });
		git(libreria, "init", "-q", "-b", "main");
		git(libreria, "add", "-A");
		git(libreria, "commit", "-q", "-m", "Librería");
		const carpeta = join(casa, "con-submodulo");
		escribir(carpeta, { "app.js": "1\n" });
		git(carpeta, "init", "-q", "-b", "main");
		git(carpeta, "-c", "protocol.file.allow=always", "submodule", "add", "-q", libreria, "vendor/libreria");
		git(carpeta, "add", "-A");
		git(carpeta, "commit", "-q", "-m", "Con submódulo");
		const antes = { cabeza: git(carpeta, "rev-parse", "HEAD"), sub: git(carpeta, "submodule", "status") };
		assert.equal(traer(casa, carpeta), null);
		assert.equal(git(carpeta, "rev-parse", "HEAD"), antes.cabeza);
		assert.equal(git(carpeta, "submodule", "status"), antes.sub, "el submódulo queda en su guardado");
		assert.ok(existsSync(join(carpeta, "proyecto.json")));
	} finally {
		borrar(casa, { carpeta: true });
	}
});

test("una carpeta que guarda otros proyectos sueltos con Git no se trae como uno solo, y dice por qué", () => {
	const casa = nuevaCasa();
	try {
		const carpeta = join(casa, "mis-proyectos");
		for (const p of ["uno", "dos"]) {
			escribir(join(carpeta, p), { "a.txt": "a\n" });
			git(join(carpeta, p), "init", "-q", "-b", "main");
		}
		assert.match(traer(casa, carpeta), /ya contiene otros proyectos con Git \(.*uno.*\)/);
		assert.equal(existsSync(join(carpeta, "proyecto.json")), false, "no se escribe nada");
		assert.equal(existsSync(join(carpeta, ".git")), false);
	} finally {
		borrar(casa, { carpeta: true });
	}
});
