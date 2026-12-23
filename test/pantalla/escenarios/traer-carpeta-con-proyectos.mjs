import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { borrarCarpeta } from "../../borrar-carpeta.mjs";
import { tmpdir } from "node:os";
import { join } from "node:path";

export const descripcion = "Clic en 👤 Sin proyecto → ＋ Crear proyecto en una carpeta que guarda otro proyecto con Git: dice por qué esa carpeta no puede ser el proyecto y ofrece crear uno nuevo en la carpeta de proyectos; Esc cancela sin escribir nada en la carpeta.";

const casa = mkdtempSync(join(tmpdir(), "nzc-traer-"));
mkdirSync(join(casa, ".organizacion-agentica"), { recursive: true });
writeFileSync(join(casa, ".organizacion-agentica", "espacios.json"), JSON.stringify({}));

export const entorno = { USERPROFILE: casa, OA_PROYECTOS: "" };

export const limpiar = () => borrarCarpeta(casa, { reintentos: 5, espera: 300 });

export function preparar({ repositorio }) {
	const r = repositorio({ "notas.md": "notas\n" }, "mis-cosas");
	const otro = join(r.dir, "otro");
	mkdirSync(otro);
	writeFileSync(join(otro, "a.txt"), "a\n");
	execFileSync("git", ["init", "-q", "-b", "main"], { cwd: otro });
	return r;
}

export async function correr(e, { comprobar, preparado }) {
	await e.esperarTexto("Sin proyecto", 15000);
	await e.clicEn("Sin proyecto");
	await e.esperarTexto("Crear proyecto", 8000);
	await e.clicEn("Crear proyecto");
	await e.esperarTexto("no puede ser el proyecto", 8000);
	await e.esperarTexto("¿Cómo va a ser el proyecto?", 8000);
	e.capturar("1-motivo");
	const chat = e.zona("chat");
	comprobar("Dice por qué la carpeta no puede ser el proyecto y dónde va el nuevo", e.contiene('"mis-cosas" no puede ser el proyecto', "chat") && e.contiene("en tu carpeta de proyectos", "chat") && e.contiene("otro", "chat"), chat.split("\n").filter((l) => l.trim()).slice(0, 6).join(" | "));
	comprobar("Ofrece los dos tipos para el proyecto nuevo", e.contiene("¿Cómo va a ser el proyecto?") && e.contiene("Monolítico") && e.contiene("Modular"));
	await e.tecla("esc", 1500);
	e.capturar("2-cancelado");
	comprobar("Cancelar no escribe nada en la carpeta", !existsSync(join(preparado.dir, "proyecto.json")) && !existsSync(join(preparado.dir, "0_Memoria")) && !existsSync(join(preparado.dir, "AGENTS.md")));
}
