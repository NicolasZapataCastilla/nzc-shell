import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { borrarCarpeta } from "../../borrar-carpeta.mjs";

export const descripcion = "Proyecto movido a una carpeta que nzc-shell no conoce: con \"Sí, traer y reparar\" suma el espacio y la pestaña pasa sola a una conversación nueva que ya usa la memoria del proyecto.";

const casa = mkdtempSync(join(tmpdir(), "nzc-movido-nuevo-"));
const conocido = join(casa, "Proyectos");
const nuevo = join(casa, "Otro disco");
const proyecto = join(nuevo, "26_11_N02 Prueba");
const principal = join(proyecto, "1 Principal");
const anterior = join(conocido, "26_11_N02 Prueba");

mkdirSync(join(casa, ".organizacion-agentica"), { recursive: true });
writeFileSync(join(casa, ".organizacion-agentica", "espacios.json"), JSON.stringify({ proyectos: [conocido] }));

export const entorno = { USERPROFILE: casa, OA_PROYECTOS: "", MEMORIAM_PORT: null };

export const limpiar = () => borrarCarpeta(casa, { reintentos: 5, espera: 300 });

export function preparar() {
	mkdirSync(principal, { recursive: true });
	mkdirSync(conocido, { recursive: true });
	writeFileSync(join(proyecto, "proyecto.json"), JSON.stringify({ nombre: "26_11_N02 Prueba", codigo: "26_11_N02", creado: Date.now(), ubicacion: anterior }));
	const git = (...a) => execFileSync("git", ["-c", "user.name=Prueba", "-c", "user.email=prueba@local", "-c", "core.hooksPath=", ...a], { cwd: principal, encoding: "utf8" });
	git("init", "-q", "-b", "main");
	writeFileSync(join(principal, "precios.md"), "arroz 4.50\n");
	git("add", "-A");
	git("commit", "-q", "-m", "Inicio");
	return { dir: principal, borrar: () => {} };
}

export async function correr(e, { comprobar }) {
	await e.esperarTexto("El proyecto cambió de lugar", 15000);
	e.capturar("1-pregunta");
	comprobar("Pregunta si trae el historial", e.pantalla().includes("¿Traigo su historial de chats"));
	const base = join(proyecto, "0_Memoria", ".memoria");
	comprobar("Antes de aceptar, la memoria del proyecto todavía no se usa", !existsSync(join(base, "engram.db")));

	await e.clicEn("Sí, traer y reparar");
	await e.esperarTexto("ya usa la memoria del proyecto", 20000);
	e.capturar("2-conversacion-nueva");
	const p = e.pantalla();
	comprobar("Avisa que la conversación nueva ya usa la memoria del proyecto", p.includes("Esta conversación nueva ya usa la memoria del proyecto"));
	comprobar("No queda el aviso de memoria general", !p.includes("sigue con la memoria general"));
	const espacios = JSON.parse(readFileSync(join(casa, ".organizacion-agentica", "espacios.json"), "utf8")).proyectos ?? [];
	comprobar("Suma la carpeta nueva como espacio de proyectos", espacios.some((x) => x.toLowerCase() === nuevo.toLowerCase()));
	let creada = false;
	for (let i = 0; i < 40 && !creada; i++) {
		creada = existsSync(join(base, "engram.db"));
		if (!creada) await new Promise((r) => setTimeout(r, 500));
	}
	comprobar("La memoria del proyecto queda abierta en 0_Memoria", creada);
}
