import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { borrarCarpeta } from "../../borrar-carpeta.mjs";

export const descripcion = "Una carpeta con varios proyectos: se eligen cuáles sumar con clics, cada uno queda con su memoria donde estaba, y la memoria que Claude Code guardó de uno entra con otro clic.";

const casa = mkdtempSync(join(tmpdir(), "nzc-sumar-"));
mkdirSync(join(casa, ".organizacion-agentica"), { recursive: true });
writeFileSync(join(casa, ".organizacion-agentica", "espacios.json"), JSON.stringify({}));
export const entorno = { USERPROFILE: casa, OA_PROYECTOS: "" };
export const limpiar = () => borrarCarpeta(casa, { reintentos: 5, espera: 300 });
const git = (cwd, ...a) => execFileSync("git", ["-c", "user.name=P", "-c", "user.email=p@l", ...a], { cwd, encoding: "utf8" }).trim();

export function preparar({ repositorio }) {
	const r = repositorio({ "notas.md": "notas\n" }, "mis-cosas");
	for (const n of ["blog", "tienda", "viejo"]) {
		const dir = join(r.dir, n);
		mkdirSync(dir);
		writeFileSync(join(dir, "CLAUDE.md"), `# ${n}\n`);
		git(dir, "init", "-q", "-b", "main");
		git(dir, "add", ".");
		git(dir, "commit", "-q", "-m", "Primer guardado");
		writeFileSync(join(dir, "a-medias.txt"), "sin guardar\n");
	}
	const memoria = join(casa, ".claude", "projects", resolve(r.dir, "tienda").replace(/[^a-zA-Z0-9]/g, "-"), "memory");
	mkdirSync(memoria, { recursive: true });
	writeFileSync(join(memoria, "project_pagos.md"), "---\nname: project-pagos\ndescription: Los pagos se confirman a mano\n---\nSe confirma cada pago con su número de operación.\n");
	return r;
}

export async function correr(e, { comprobar, preparado }) {
	const dir = (n) => join(preparado.dir, n);
	const historia = git(dir("tienda"), "log", "--format=%H");
	await e.esperarTexto("Sin proyecto", 15000);
	await e.clicEn("Sin proyecto");
	await e.esperarTexto("Crear proyecto", 8000);
	await e.clicEn("Crear proyecto");
	await e.esperarTexto("Sumar los 3 que ya están adentro", 8000);
	e.capturar("1-ofrece-sumar");
	await e.clicEn("Sumar los 3 que ya están adentro");
	await e.esperarTexto("¿Cuáles sumas?", 8000);
	await e.clicEn("☑ viejo");
	await e.esperarTexto("☐ viejo", 5000);
	e.capturar("2-cuales");
	await e.clicEn("Listo, sumar 2");
	await e.esperarTexto("¿Traes su memoria de Claude Code?", 30000);
	e.capturar("3-su-memoria");
	comprobar("Muestra antes qué memoria entra", e.contiene("Los pagos se confirman a mano"));
	await e.clicEn("Traer la nota");
	await e.esperarTexto("Proyectos sumados", 30000);
	e.capturar("4-sumados");
	comprobar("Los elegidos son proyectos y el otro no", existsSync(join(dir("blog"), "proyecto.json")) && existsSync(join(dir("tienda"), "proyecto.json")) && !existsSync(join(dir("viejo"), "proyecto.json")));
	comprobar("Su historia y sus cambios a medias siguen igual", git(dir("tienda"), "log", "--format=%H") === historia && readFileSync(join(dir("tienda"), "a-medias.txt"), "utf8") === "sin guardar\n" && readFileSync(join(dir("tienda"), "CLAUDE.md"), "utf8") === "# tienda\n");
	comprobar("La memoria quedó en su proyecto", existsSync(join(dir("tienda"), "0_Memoria", ".memoria", "engram.db")) && !existsSync(join(dir("blog"), "0_Memoria", ".memoria", "engram.db")));
	await e.clicEn("PROYECTOS");
	await e.esperarTexto("tienda", 8000);
	e.capturar("5-en-proyectos");
	comprobar("Aparecen en PROYECTOS", e.contiene("blog") && e.contiene("tienda"));
}
