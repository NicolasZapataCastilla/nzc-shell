import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { borrarTodo } from "./borrar.mjs";

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");

export function repositorioDeNzc(env = process.env, raiz = RAIZ) {
	if (env.NZC_REPOSITORIO) return env.NZC_REPOSITORIO;
	const { repository } = JSON.parse(readFileSync(join(raiz, "package.json"), "utf8"));
	return typeof repository === "string" ? repository : repository?.url;
}

export function compararVersiones(a, b) {
	const pa = a.split(".").map(Number);
	const pb = b.split(".").map(Number);
	for (let i = 0; i < 3; i++) if (pa[i] !== pb[i]) return (pa[i] ?? 0) - (pb[i] ?? 0);
	return 0;
}

export function ultimaVersionPublicada(repo, env = process.env) {
	const r = spawnSync("git", ["ls-remote", "--tags", "--refs", repo], { encoding: "utf8", env, windowsHide: true, timeout: 60_000 });
	if (r.status !== 0) return undefined;
	const versiones = [...r.stdout.matchAll(/refs\/tags\/v(\d+\.\d+\.\d+)$/gm)].map((m) => m[1]);
	return versiones.sort(compararVersiones).at(-1);
}

export function actualizar({ carpeta, actual, repo, env = process.env, mostrar = console.log }) {
	if (!repo) return { codigo: 1, mensaje: "no sé de qué repositorio traer nzc-shell" };
	const ultima = ultimaVersionPublicada(repo, env);
	if (!ultima) return { codigo: 1, mensaje: `no pude leer las versiones publicadas de ${repo}: revisa la conexión a internet y vuelve a probar` };
	if (compararVersiones(ultima, actual) <= 0) return { codigo: 0, mensaje: `ya tienes la última versión publicada (${actual})` };
	const clon = join(carpeta, "cache", `nzc-shell-${ultima}`);
	borrarTodo(clon);
	mostrar(`nzc: trayendo nzc-shell ${ultima} (tienes la ${actual})…`);
	try {
		const traer = spawnSync("git", ["clone", "--quiet", "--depth", "1", "--branch", `v${ultima}`, "--recurse-submodules", "--shallow-submodules", repo, clon], { stdio: "inherit", env, windowsHide: true });
		if (traer.status !== 0) return { codigo: 1, mensaje: `no pude traer la versión ${ultima}; sigue la ${actual}` };
		mostrar(`nzc: instalando nzc-shell ${ultima} al lado de la ${actual}…`);
		const instalar = spawnSync("powershell.exe", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", join(clon, "instalar.ps1")], { stdio: "inherit", env });
		if (instalar.status !== 0) return { codigo: 1, mensaje: `la instalación de la ${ultima} no terminó; sigue la ${actual}` };
		return { codigo: 0, mensaje: `nzc-shell ${ultima} instalada. Las pestañas abiertas siguen con la ${actual}; abre nzc de nuevo. Para volver: nzc volver.` };
	} finally {
		borrarTodo(clon);
	}
}
