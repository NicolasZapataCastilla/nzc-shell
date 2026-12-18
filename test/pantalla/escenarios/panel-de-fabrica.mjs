import { readFileSync } from "node:fs";
import { join } from "node:path";

export const descripcion = "Panel de fábrica (sin diseño guardado): las cinco pestañas de arriba se leen enteras; GIT y ORQUESTACIÓN abren con sus secciones plegadas y MEMORIA solo con RECUERDOS abierta; una sección desplegada con un clic queda guardada.";

export const diseno = { anchoExplorador: undefined, anchoChat: undefined, plegadas: undefined };

export const abrir = { esperar: "notas.md" };

export const preparar = ({ repositorio }) => repositorio({ "notas.md": "notas\n" });

const todas = (p, textos) => textos.every((t) => p.includes(t));

export async function correr(e, { comprobar }) {
	await new Promise((r) => setTimeout(r, 2000));
	e.capturar("1-archivos");
	comprobar("Las cinco pestañas de arriba se leen enteras", todas(e.pantalla(), ["ARCHIVOS", "GIT", "MEMORIA", "ORQUESTACIÓN", "PR"]));

	await e.clicEn("GIT");
	await e.esperarTexto("HISTORIAL", 10000);
	e.capturar("2-git");
	comprobar("GIT abre con sus secciones plegadas", todas(e.pantalla(), ["▸ CAMBIOS", "▸ RAMAS", "▸ HISTORIAL", "▸ PUNTOS"]));

	await e.clicEn("MEM");
	await e.esperarTexto("RECUERDOS", 20000);
	e.capturar("3-memoria");
	comprobar("MEMORIA abre solo con RECUERDOS abierta", todas(e.pantalla(), ["▸ SOBRE TI", "▾ RECUERDOS", "▸ WIKI", "▸ PREGUNTAS ABIERTAS", "▸ TRABAJO ACTUAL"]));

	await e.clicEn("ORQ");
	await e.esperarTexto("REPARTO", 10000);
	e.capturar("4-orquestacion");
	comprobar("ORQUESTACIÓN abre con sus secciones plegadas", todas(e.pantalla(), ["▸ PUESTOS", "▸ REPARTO", "▸ POSTULANTES"]));

	await e.clicEn("REPARTO");
	await e.esperarTexto("Principal", 10000);
	e.capturar("5-reparto-desplegado");
	comprobar("Un clic despliega REPARTO", e.pantalla().includes("▾ REPARTO"));
	const guardado = JSON.parse(readFileSync(join(e.agente, "diseno-pantalla.json"), "utf8"));
	comprobar("Lo desplegado queda guardado para la próxima vez", Array.isArray(guardado.plegadas) && !guardado.plegadas.includes("orq-reparto") && guardado.plegadas.includes("cambios"));
}
