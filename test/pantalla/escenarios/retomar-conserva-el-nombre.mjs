import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync } from "node:fs";
import { borrarCarpeta } from "../../borrar-carpeta.mjs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

export const descripcion = "En un proyecto de un solo trabajo: la conversación nueva se llama como el proyecto; la persona la renombra, conversa, empieza otra y la retoma desde ☰ Historial: vuelve con su nombre y con el proyecto en la línea 👤.";

const casa = mkdtempSync(join(tmpdir(), "nzc-retomar-"));
mkdirSync(join(casa, ".organizacion-agentica"), { recursive: true });
const firma = { GIT_AUTHOR_NAME: "Prueba", GIT_AUTHOR_EMAIL: "prueba@local", GIT_COMMITTER_NAME: "Prueba", GIT_COMMITTER_EMAIL: "prueba@local" };

export const entorno = { USERPROFILE: casa, HOME: casa, OA_PROYECTOS: "", ...firma };
export const limpiar = () => borrarCarpeta(casa, { reintentos: 5, espera: 300 });
export const tuberiaFalsa = { modelo: "falsa-alfa", guion: [{ texto: "Hola, aquí estoy." }] };

const lib = (n) => JSON.stringify(pathToFileURL(join(import.meta.dirname, "..", "..", "..", "lib", n)).href);

export function preparar() {
	const dir = join(casa, "Trabajo");
	mkdirSync(dir);
	execFileSync(process.execPath, ["--input-type=module", "-e", `const E = await import(${lib("alta-en-sitio.ts")}); await E.darDeAltaEnSitio(${JSON.stringify(dir)});`], { env: { ...process.env, ...entorno }, encoding: "utf8" });
	return { dir };
}

const pausa = (ms) => new Promise((r) => setTimeout(r, ms));

export async function correr(e, { comprobar }) {
	const cabecera = () => e.lineas().find((l) => l.includes("☰ Historial"))?.replace(/\s+/g, " ") ?? "";
	const pedir = async (texto) => {
		await e.escribir(texto);
		await e.tecla("enter", 500);
	};
	await e.esperarTexto("falsa-alfa", 15000);
	await pausa(2000);
	comprobar("La conversación nueva se llama como el proyecto", / Trabajo ☰ Historial/.test(cabecera()), cabecera().trim());

	const h = e.ubicar("☰ Historial");
	await e.clic(h.fila, h.columna - 50);
	await e.esperarTexto("Nombre de esta conversación", 5000);
	await e.escribir("Mi conversación");
	await e.tecla("enter", 1200);
	await pedir("hola");
	await e.esperarTexto("Hola, aquí estoy.", 20000);
	await pausa(1000);
	e.capturar("1-nombrada");
	comprobar("La persona le pone su nombre", cabecera().includes("Mi conversación"), cabecera().trim());

	await pedir("/new");
	await e.esperarTexto("New session started", 10000);
	await pausa(1500);
	await e.clicEn("☰ Historial");
	await e.esperarTexto("Conversaciones anteriores", 5000);
	e.capturar("2-historial");
	comprobar("☰ Historial la lista con su nombre", e.contiene("Mi conversación", "chat"));
	const marcada = e.lineas().find((l) => l.includes("★"))?.replace(/\s+/g, " ").trim() ?? "";
	comprobar("La ★ está en la conversación más reciente, no en Borrar varias…", !marcada.includes("Borrar varias") && /\d\d\/\d\d/.test(marcada), marcada);
	await e.clicEn("Mi conversación", { desdeFila: e.ubicar("Conversaciones anteriores").fila + 1 });
	await e.esperarTexto("Borrar (va a la papelera)", 5000);
	await e.clicEn("Abrir", { desdeFila: e.ubicar("Borrar (va a la papelera)").fila - 1 });
	await e.esperarTexto("Hola, aquí estoy.", 10000);
	await pausa(1500);
	e.capturar("3-retomada");
	comprobar("Retomada, conserva el nombre que le puso la persona", cabecera().includes("Mi conversación"), cabecera().trim());
	comprobar("Retomada, sigue asociada al proyecto en la línea 👤", e.contiene("👤 Trabajo", "chat"));
}
