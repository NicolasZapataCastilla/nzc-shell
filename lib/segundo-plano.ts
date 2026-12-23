import { getShellConfig } from "@earendil-works/pi-coding-agent";
import { type ChildProcess, spawn } from "node:child_process";
import { closeSync, mkdirSync, openSync, writeSync } from "node:fs";
import { join } from "node:path";
import { abrirSalida, buscarProceso, CARPETA_SALIDAS, guardarProceso, lanzarVigia, leerProcesos, nuevoId, type Proceso, ubicar } from "./procesos.ts";
import { raizDeProyecto } from "./proyectos.ts";

const MAXIMO = 6;
const ESPACIO = Symbol.for("organizacion-agentica.segundo-plano");
type Registro = { propios: Map<number, ChildProcess>; aviso?: (t: string) => void };
const global = globalThis as typeof globalThis & { [ESPACIO]?: Registro };
export const registro = (): Registro => (global[ESPACIO] ??= { propios: new Map() });

export function iniciar(comando: string, carpeta: string, nombre?: string): Proceso | string {
	const activos = leerProcesos().filter((p) => p.fin === undefined);
	if (activos.length >= MAXIMO) return `There are already ${MAXIMO} background jobs running in this environment (${activos.map((p) => `#${p.id} ${p.nombre}`).join(", ")}). Stop one first.`;
	mkdirSync(CARPETA_SALIDAS, { recursive: true });
	const id = nuevoId();
	const archivo = join(CARPETA_SALIDAS, `${Date.now()}-${id}.log`);
	const shell = getShellConfig();
	const porArgumento = shell.commandTransport !== "stdin";
	const salida = abrirSalida(archivo);
	let proceso: ChildProcess;
	try {
		proceso = spawn(shell.shell, porArgumento ? [...shell.args, comando] : shell.args, {
			cwd: carpeta,
			windowsHide: true,
			detached: true,
			stdio: [porArgumento ? "ignore" : "pipe", salida, salida],
		});
	} finally {
		closeSync(salida);
	}
	if (!porArgumento) { proceso.stdin?.write(comando + "\n"); proceso.stdin?.end(); }
	proceso.unref();
	const { grupo, parte } = ubicar(carpeta, raizDeProyecto(carpeta));
	const p: Proceso = { id, pid: proceso.pid ?? -1, dueno: process.pid, nombre: (nombre?.trim() || comando).slice(0, 60), comando, carpeta, grupo, parte, archivo, inicio: Date.now() };
	const r = registro();
	proceso.on("exit", (codigo) => {
		r.propios.delete(id);
		const actual = buscarProceso(id);
		if (actual && actual.pid === p.pid && actual.fin === undefined) guardarProceso({ ...actual, fin: Date.now(), codigo });
		if (actual?.detenido) return;
		r.aviso?.(`El trabajo en segundo plano #${id} (${p.nombre}) terminó solo${codigo !== null ? ` (código ${codigo})` : ""}.`);
	});
	proceso.on("error", (e) => {
		try { const fd = openSync(archivo, "a"); writeSync(fd, `\n[no se pudo iniciar: ${e.message}]\n`); closeSync(fd); } catch {  }
		guardarProceso({ ...p, fin: Date.now(), codigo: -1 });
	});
	if (proceso.pid === undefined) return "The command could not be started.";
	r.propios.set(id, proceso);
	guardarProceso(p);
	lanzarVigia();
	return p;
}
