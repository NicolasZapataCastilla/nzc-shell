import "./sin-instalacion-aislada.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { archivoDeConfianza, carpetasDeConfianza, paresDeGit, sumarConfigDeGit } from "../config/lanzador/aislado.mjs";
import { comoSeQuitaLaConfianza, confiarEnRepo, raizRepo, repoAjeno } from "../lib/puntos.ts";
import { borrarCarpeta } from "./borrar-carpeta.mjs";

const HOOKS = fileURLToPath(new URL("../config/git-hooks", import.meta.url)).replace(/[\\/]$/, "");
const claveFalsa = () => "sk-" + "Ab1".repeat(11);
const GLOBAL_DE_PRUEBA = "[user]\n\tname = Persona\n\temail = persona@local\n";

function preparar(t) {
	const c = mkdtempSync(join(tmpdir(), "nzc-git-aislado-"));
	const repo = join(c, "Práctica");
	execFileSync("git", ["init", "-q", "-b", "main", repo]);
	const global = join(c, "gitconfig-global");
	writeFileSync(global, GLOBAL_DE_PRUEBA);
	const env = { ...process.env, GIT_CONFIG_GLOBAL: global, GIT_CONFIG_NOSYSTEM: "1" };
	for (const k of Object.keys(env)) if (/^GIT_CONFIG_(COUNT|KEY_\d+|VALUE_\d+)$/.test(k)) delete env[k];
	t.after(() => borrarCarpeta(c, { reintentos: 5 }));
	return { c, repo, global, env };
}

const enNzc = (env) => ({ ...env, ...sumarConfigDeGit(env, [["core.hooksPath", HOOKS.replace(/\\/g, "/")]]) });

function hookQueAnota(archivo, texto) {
	mkdirSync(join(archivo, ".."), { recursive: true });
	writeFileSync(archivo, `#!/bin/sh\necho "${texto} $*" >> "$(git rev-parse --show-toplevel)/marca.txt"\nexit 0\n`);
	chmodSync(archivo, 0o755);
}

const guardar = (repo, env, archivo, contenido) => {
	writeFileSync(join(repo, archivo), contenido);
	execFileSync("git", ["add", archivo], { cwd: repo, env });
	return spawnSync("git", ["commit", "-q", "-m", "prueba"], { cwd: repo, env, encoding: "utf8" });
};

test("dentro de nzc-shell corren los hooks de nzc-shell y después los de husky del repositorio", (t) => {
	const p = preparar(t);
	hookQueAnota(join(p.repo, ".husky", "_", "pre-commit"), "husky");
	execFileSync("git", ["config", "core.hooksPath", ".husky/_"], { cwd: p.repo });
	const env = enNzc(p.env);
	let r = guardar(p.repo, env, "clave.txt", `CLAVE=${claveFalsa()}\n`);
	assert.notEqual(r.status, 0, "la clave frena el guardado");
	assert.match(r.stderr + r.stdout, /clave/i);
	assert.equal(existsSync(join(p.repo, "marca.txt")), false, "frena antes de llegar al de husky");
	execFileSync("git", ["rm", "-q", "--cached", "clave.txt"], { cwd: p.repo, env });
	r = guardar(p.repo, env, "notas.md", "hola\n");
	assert.equal(r.status, 0, r.stderr);
	assert.match(readFileSync(join(p.repo, "marca.txt"), "utf8"), /^husky/, "después corre el de husky");
});

test("fuera de nzc-shell los hooks de nzc-shell no corren", (t) => {
	const p = preparar(t);
	const r = guardar(p.repo, p.env, "clave.txt", `CLAVE=${claveFalsa()}\n`);
	assert.equal(r.status, 0, "sin el ambiente de nzc-shell, Git hace lo de siempre");
});

test("si los hooks de la persona son los mismos de nzc-shell no corren dos veces, y sigue el de .git/hooks", (t) => {
	const p = preparar(t);
	writeFileSync(p.global, `${GLOBAL_DE_PRUEBA}[core]\n\thooksPath = ${HOOKS.replace(/\\/g, "/")}\n`);
	hookQueAnota(join(p.repo, ".git", "hooks", "pre-commit"), "propio");
	hookQueAnota(join(p.repo, ".git", "hooks", "commit-msg"), "mensaje");
	const r = guardar(p.repo, enNzc(p.env), "notas.md", "hola\n");
	assert.equal(r.status, 0, r.stderr);
	const marcas = readFileSync(join(p.repo, "marca.txt"), "utf8").trim().split(/\r?\n/);
	assert.equal(marcas.length, 2, `cada uno una sola vez: ${marcas.join(" | ")}`);
	assert.match(marcas[0], /^propio/);
	assert.match(marcas[1], /^mensaje .*COMMIT_EDITMSG/, "commit-msg recibe el archivo del mensaje");
});

test("con hooks propios en la configuración global de la persona, siguen esos", (t) => {
	const p = preparar(t);
	const suyos = join(p.c, "hooks de la persona");
	hookQueAnota(join(suyos, "pre-commit"), "suyo");
	writeFileSync(p.global, `${GLOBAL_DE_PRUEBA}[core]\n\thooksPath = ${suyos.replace(/\\/g, "/")}\n`);
	const r = guardar(p.repo, enNzc(p.env), "notas.md", "hola\n");
	assert.equal(r.status, 0, r.stderr);
	assert.match(readFileSync(join(p.repo, "marca.txt"), "utf8"), /^suyo/);
});

test("pre-push sigue con el del repositorio y le pasa la misma lista de ramas", (t) => {
	const p = preparar(t);
	const remoto = join(p.c, "remoto.git");
	execFileSync("git", ["init", "-q", "--bare", remoto]);
	hookQueAnota(join(p.repo, ".git", "hooks", "pre-push"), "push");
	const env = enNzc(p.env);
	assert.equal(guardar(p.repo, env, "notas.md", "hola\n").status, 0);
	const r = spawnSync("git", ["push", "-q", remoto, "main"], { cwd: p.repo, env, encoding: "utf8" });
	assert.equal(r.status, 0, r.stderr);
	assert.match(readFileSync(join(p.repo, "marca.txt"), "utf8"), /^push origin|^push .*remoto/);
});

test("los hooks corren con el Node de nzc-shell aunque el PATH no tenga node", { skip: process.platform !== "win32" }, (t) => {
	const p = preparar(t);
	const git = join(execFileSync("git", ["--exec-path"], { encoding: "utf8" }).trim(), "..", "..", "..", "cmd");
	const env = enNzc({ ...p.env, NZC_NODE: process.execPath.replace(/\\/g, "/") });
	for (const k of Object.keys(env)) if (k.toLowerCase() === "path") delete env[k];
	env.Path = `${git};${process.env.SystemRoot}\\System32;${process.env.SystemRoot}`;
	assert.equal(spawnSync("where", ["node"], { env }).status, 1, "sin node en el PATH");
	const r = guardar(p.repo, env, "clave.txt", `CLAVE=${claveFalsa()}\n`);
	assert.notEqual(r.status, 0, "la revisión de claves corrió y frenó");
	assert.match(r.stderr + r.stdout, /clave/i);
});

test("la configuración de Git de la persona queda igual byte a byte después de guardar y de confiar dentro de nzc-shell", async (t) => {
	const p = preparar(t);
	const casa = join(p.c, "casa");
	const antes = { USERPROFILE: process.env.USERPROFILE, HOME: process.env.HOME, global: process.env.GIT_CONFIG_GLOBAL, nosys: process.env.GIT_CONFIG_NOSYSTEM, cuenta: process.env.GIT_CONFIG_COUNT };
	Object.assign(process.env, { USERPROFILE: casa, HOME: casa, GIT_CONFIG_GLOBAL: p.global, GIT_CONFIG_NOSYSTEM: "1", GIT_TEST_ASSUME_DIFFERENT_OWNER: "1" });
	for (const k of Object.keys(process.env)) if (/^GIT_CONFIG_(COUNT|KEY_\d+|VALUE_\d+)$/.test(k)) delete process.env[k];
	t.after(() => {
		delete process.env.GIT_TEST_ASSUME_DIFFERENT_OWNER;
		for (const k of Object.keys(process.env)) if (/^GIT_CONFIG_(COUNT|KEY_\d+|VALUE_\d+)$/.test(k)) delete process.env[k];
		for (const [k, v] of [["USERPROFILE", antes.USERPROFILE], ["HOME", antes.HOME], ["GIT_CONFIG_GLOBAL", antes.global], ["GIT_CONFIG_NOSYSTEM", antes.nosys], ["GIT_CONFIG_COUNT", antes.cuenta]]) {
			if (v === undefined) delete process.env[k];
			else process.env[k] = v;
		}
	});
	assert.equal(guardar(p.repo, { ...enNzc(p.env), GIT_TEST_ASSUME_DIFFERENT_OWNER: "0" }, "notas.md", "hola\n").status, 0);
	const ajeno = await repoAjeno(p.repo);
	assert.ok(ajeno, "Git la rechaza por ser de otro usuario");
	await confiarEnRepo(ajeno, true);
	assert.ok(await raizRepo(p.repo), "en esta misma sesión Git ya la abre");
	assert.deepEqual(carpetasDeConfianza(casa), [ajeno], "anotada en el archivo de nzc-shell");
	await confiarEnRepo(ajeno, true);
	assert.deepEqual(carpetasDeConfianza(casa), [ajeno], "sin repetirla");
	assert.equal(process.env.GIT_CONFIG_COUNT, "1", "ni en el ambiente de la sesión");
	assert.deepEqual(paresDeGit(casa).slice(1), [["safe.directory", ajeno]], "la próxima sesión la recibe del lanzador");
	assert.equal(readFileSync(p.global, "utf8"), GLOBAL_DE_PRUEBA, "~/.gitconfig igual");
	assert.match(comoSeQuitaLaConfianza(ajeno, true), new RegExp(archivoDeConfianza(casa).replace(/[\\.]/g, "\\$&")));
	assert.match(comoSeQuitaLaConfianza(ajeno, false), /git config --global --unset safe\.directory/);
});

test("los pares de Git se suman después de los que la persona ya tenía", () => {
	assert.deepEqual(sumarConfigDeGit({}, [["a.b", "1"]]), { GIT_CONFIG_COUNT: "1", GIT_CONFIG_KEY_0: "a.b", GIT_CONFIG_VALUE_0: "1" });
	assert.deepEqual(sumarConfigDeGit({ GIT_CONFIG_COUNT: "2" }, [["a.b", "1"], ["c.d", "2"]]), { GIT_CONFIG_COUNT: "4", GIT_CONFIG_KEY_2: "a.b", GIT_CONFIG_VALUE_2: "1", GIT_CONFIG_KEY_3: "c.d", GIT_CONFIG_VALUE_3: "2" });
	assert.equal(sumarConfigDeGit({ GIT_CONFIG_COUNT: "nada" }, [["a.b", "1"]]).GIT_CONFIG_COUNT, "1", "un valor que no es número se reemplaza");
	const c = mkdtempSync(join(tmpdir(), "nzc-confianza-"));
	try {
		mkdirSync(join(c, ".organizacion-agentica"));
		writeFileSync(archivoDeConfianza(c), JSON.stringify(["C:/uno", 3, ""]));
		assert.deepEqual(carpetasDeConfianza(c), ["C:/uno"]);
		const pares = paresDeGit(c);
		assert.deepEqual(pares[0], ["core.hooksPath", HOOKS.replace(/\\/g, "/")]);
		assert.deepEqual(pares[1], ["safe.directory", "C:/uno"]);
		writeFileSync(archivoDeConfianza(c), "{roto");
		assert.deepEqual(carpetasDeConfianza(c), []);
	} finally {
		borrarCarpeta(c, { reintentos: 5 });
	}
});
