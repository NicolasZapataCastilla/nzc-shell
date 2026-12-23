import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { borrarCarpeta } from "../../borrar-carpeta.mjs";

export const descripcion = "Mide, sin gastar tokens, lo que recibe el modelo en el primer pedido de una sesión en otra carpeta y en un proyecto: las instrucciones por sección y cada herramienta con su peso.";

const casa = mkdtempSync(join(tmpdir(), "nzc-medir-"));
mkdirSync(join(casa, ".organizacion-agentica", "sesiones"), { recursive: true });
const firma = { GIT_AUTHOR_NAME: "Prueba", GIT_AUTHOR_EMAIL: "prueba@local", GIT_COMMITTER_NAME: "Prueba", GIT_COMMITTER_EMAIL: "prueba@local" };

export const entorno = { USERPROFILE: casa, HOME: casa, OA_PROYECTOS: "", ...firma };
export const tuberiaFalsa = { modelo: "falsa-alfa", guion: [{ modelo: "falsa-alfa", texto: "Hola." }, { modelo: "falsa-alfa", texto: "Hola de nuevo." }] };
export const limpiar = () => borrarCarpeta(casa, { reintentos: 5, espera: 300 });

const otra = join(casa, "Otra");
const proyecto = join(casa, "Evento");
const lib = (n) => JSON.stringify(pathToFileURL(join(import.meta.dirname, "..", "..", "..", "lib", n)).href);

export function preparar() {
	for (const c of [otra, proyecto]) {
		mkdirSync(c);
		execFileSync("git", ["init", "-q", "-b", "main"], { cwd: c });
	}
	writeFileSync(join(otra, "notas.md"), "notas\n");
	execFileSync(process.execPath, ["--input-type=module", "-e", `const E = await import(${lib("alta-en-sitio.ts")}); await E.darDeAltaEnSitio(${JSON.stringify(proyecto)});`], { env: { ...process.env, ...entorno }, encoding: "utf8" });
	return { dir: otra };
}

function medir(pedido, lugar) {
	const sistema = (pedido?.mensajes ?? []).filter((m) => m.role === "system" || m.role === "developer").map((m) => (typeof m.content === "string" ? m.content : JSON.stringify(m.content))).join("\n");
	const definiciones = pedido?.definiciones ?? [];
	const herramientas = definiciones.map((d) => ({ nombre: d.function?.name, letras: JSON.stringify(d).length }));
	const carpeta = join(import.meta.dirname, "..", "informe", "arranque", lugar);
	mkdirSync(carpeta, { recursive: true });
	writeFileSync(join(carpeta, "sistema.txt"), sistema);
	writeFileSync(join(carpeta, "herramientas.json"), JSON.stringify(definiciones, null, 1));
	const letras = sistema.length + herramientas.reduce((s, h) => s + h.letras, 0);
	writeFileSync(join(carpeta, "resumen.json"), JSON.stringify({ lugar, letras, sistema: sistema.length, herramientas }, null, 1));
	return { sistema, herramientas, letras };
}

export async function correr(e, { comprobar, tuberia, abrirOtra }) {
	await e.esperarTexto("Sin proyecto", 15000);
	await e.escribir("hola");
	await e.tecla("enter", 500);
	await e.esperarTexto("Hola.", 60000);
	const a = medir(tuberia.pedidos[0], "otra-carpeta");
	comprobar("Otra carpeta: el primer pedido llegó con sus instrucciones y herramientas", a.sistema.length > 0 && a.herramientas.length > 0, `${a.letras} letras, ${a.herramientas.length} herramientas`);

	const p = await abrirOtra(proyecto);
	await p.esperarTexto("Evento", 15000);
	await p.escribir("hola");
	await p.tecla("enter", 500);
	await p.esperarTexto("Hola de nuevo.", 60000);
	const b = medir(tuberia.pedidos[1], "proyecto");
	comprobar("Proyecto: el primer pedido llegó con sus instrucciones y herramientas", b.sistema.includes("Evento") && b.herramientas.length > 0, `${b.letras} letras, ${b.herramientas.length} herramientas`);
}
