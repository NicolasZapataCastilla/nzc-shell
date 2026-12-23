import { borrarCarpeta } from "../../borrar-carpeta.mjs";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

export const descripcion = "Pestaña MEMORIA de un proyecto que la memoria aún no conoce: sin error, con LO QUE RECUERDA vacío y la línea de cómo se pide en el chat.";

const raiz = mkdtempSync(join(tmpdir(), "nzc-memoria-nuevo-"));
const carpeta = join(raiz, "proyecto-clonado");

export const entorno = { MEMORIAM_DATA_DIR: join(raiz, "memoria") };

export function preparar() {
	mkdirSync(join(carpeta, ".engram"), { recursive: true });
	writeFileSync(join(carpeta, ".engram", "config.json"), JSON.stringify({ project_name: "Proyecto Clonado" }));
	writeFileSync(join(carpeta, "notas.md"), "notas\n");
	return { dir: carpeta, borrar: () => borrarCarpeta(raiz, { reintentos: 5, espera: 300 }) };
}

export async function correr(e, { comprobar }) {
	await e.esperarTexto("ARCHIVOS", 15000);
	await e.clicEn("MEMORIA");
	await e.esperarTexto("LO QUE RECUERDA", 20000);
	await e.esperarTexto("Todavía no hay recuerdos", 20000).catch(() => {});
	e.capturar("1-pestana");
	const p = e.pantalla();
	comprobar("No muestra error al leer la memoria", !p.includes("No se pudo leer la memoria") && !p.includes("not found"));
	comprobar("LO QUE RECUERDA está vacío y listo", p.includes("Todavía no hay recuerdos guardados."));
	comprobar("Dice cómo se pide en el chat, sin buscador", p.includes("Pídelo en el chat") && !p.includes("Buscar en los recuerdos"));
}
