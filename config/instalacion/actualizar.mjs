import { spawnSync } from "node:child_process";
import { existsSync, lstatSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { borrarTodo } from "./borrar.mjs";
import { preguntarEnConsola, procesosEnLaCarpeta, programarBorrado } from "./desinstalar.mjs";
import { carpetaDeVersion, leerPuntero, quitarVersion } from "./versiones.mjs";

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

export async function actualizar({ carpeta, actual, repo, env = process.env, mostrar = console.log, preguntar = preguntarEnConsola, casa = homedir(), procesos = procesosEnLaCarpeta, programar = programarBorrado }) {
	if (!repo) return { codigo: 1, mensaje: "no sé de qué repositorio traer nzc-shell" };
	const ultima = ultimaVersionPublicada(repo, env);
	if (!ultima) return { codigo: 1, mensaje: `no pude leer las versiones publicadas de ${repo}: revisa la conexión a internet y vuelve a probar` };
	if (compararVersiones(ultima, actual) <= 0) return { codigo: 0, mensaje: `ya tienes la última versión publicada (${actual})` };
	const datos = join(casa, ".organizacion-agentica");
	mostrar(`nzc: hay una versión nueva, la ${ultima} (tienes la ${actual}). Elige cómo instalarla:`);
	mostrar("  1. Actualizar: conserva tus cuentas, sesiones, ajustes y memoria, y la versión anterior para volver con nzc volver.");
	mostrar(`  2. Instalar limpio: borra tus datos de nzc-shell (${datos}) y la versión anterior, e instala la nueva como la primera vez. La memoria de cada proyecto, que vive en su carpeta, no se toca.`);
	const eleccion = await preguntar("Escribe 1 para actualizar, 2 para instalar limpio o n para salir:");
	if (eleccion !== "1" && eleccion !== "2") return { codigo: 0, mensaje: "no se cambió nada" };
	const limpio = eleccion === "2";
	if (limpio) {
		const propios = new Set([process.pid, process.ppid]);
		const abiertos = procesos(carpeta).filter((p) => !propios.has(p.pid));
		if (abiertos.length) return { codigo: 1, mensaje: `para instalar limpio, cierra nzc-shell en todas sus ventanas (siguen abiertos: ${abiertos.map((p) => p.nombre).join(", ")}) y vuelve a probar; no se cambió nada` };
		if ((await preguntar(`Se borran tus cuentas conectadas, sesiones, ajustes y la memoria general. ¿Seguir? Escribe s para seguir o n para salir:`)) !== "s") return { codigo: 0, mensaje: "no se cambió nada" };
	}
	const clon = join(carpeta, "cache", `nzc-shell-${ultima}`);
	borrarTodo(clon);
	mostrar(`nzc: trayendo nzc-shell ${ultima} (tienes la ${actual})…`);
	try {
		const traer = spawnSync("git", ["clone", "--quiet", "--depth", "1", "--branch", `v${ultima}`, "--recurse-submodules", "--shallow-submodules", repo, clon], { stdio: "inherit", env, windowsHide: true });
		if (traer.status !== 0) return { codigo: 1, mensaje: `no pude traer la versión ${ultima}; sigue la ${actual}` };
		if (limpio && existsSync(datos) && !lstatSync(datos).isSymbolicLink()) {
			mostrar(`nzc: borrando tus datos de nzc-shell (${datos})…`);
			borrarTodo(datos);
		}
		mostrar(`nzc: instalando nzc-shell ${ultima}${limpio ? " desde cero" : ` al lado de la ${actual}`}…`);
		const instalar = spawnSync("powershell.exe", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", join(clon, "instalar.ps1")], { stdio: "inherit", env });
		const deDatos = limpio ? " Tus datos ya se borraron: vuelve a correr nzc actualizar." : "";
		if (instalar.status !== 0) return { codigo: 1, mensaje: `la instalación de la ${ultima} no terminó; sigue la ${actual}.${deDatos}` };
		if (leerPuntero(carpeta).actual !== ultima) return { codigo: 1, mensaje: `no se instaló la ${ultima}; sigue la ${actual}.${deDatos}` };
		if (!limpio) return { codigo: 0, mensaje: `nzc-shell ${ultima} instalada. Las pestañas abiertas siguen con la ${actual}; abre nzc de nuevo. Para volver: nzc volver.` };
		const { anterior } = leerPuntero(carpeta);
		if (anterior && anterior !== ultima) {
			borrarTodo(join(carpeta, "anterior.txt"));
			if (!quitarVersion(carpeta, anterior)) programar({ rutas: [carpetaDeVersion(carpeta, anterior)], pids: [process.pid, process.ppid] });
		}
		return { codigo: 0, mensaje: `nzc-shell ${ultima} instalada desde cero. Abre nzc: la configuración inicial te pide conectar tus cuentas.` };
	} finally {
		borrarTodo(clon);
	}
}
