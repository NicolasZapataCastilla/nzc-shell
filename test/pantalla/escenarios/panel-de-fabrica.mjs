import { readFileSync } from "node:fs";
import { join } from "node:path";

export const descripcion = "Panel de fábrica (sin diseño guardado): las cinco pestañas de arriba se leen enteras y abajo se abre PROYECTOS; GIT y ORQUESTACIÓN abren con sus secciones plegadas y MEMORIA solo con LO QUE RECUERDA abierta; una sección desplegada con un clic queda guardada.";

export const diseno = { anchoExplorador: undefined, anchoChat: undefined, plegadas: undefined, pestanaAbajo: undefined };

export const abrir = { esperar: "notas.md" };

export const preparar = ({ repositorio }) => repositorio({ "notas.md": "notas\n" });

const todas = (p, textos) => textos.every((t) => p.includes(t));

export async function correr(e, { comprobar }) {
	await new Promise((r) => setTimeout(r, 2000));
	e.capturar("1-archivos");
	comprobar("Las cinco pestañas de arriba se leen enteras", todas(e.pantalla(), ["ARCHIVOS", "GIT", "MEMORIA", "ORQUESTACIÓN", "UNIR"]));
	comprobar("Abajo solo MAIN y PROYECTOS, y se abre primero MAIN", /│\s*MAIN[^│]*│/.test(e.pantalla()) && e.pantalla().indexOf("MAIN") < e.pantalla().indexOf("PROYECTOS") && !e.pantalla().includes("PROCESOS"));

	await e.clicEn("GIT");
	await e.esperarTexto("HISTORIAL", 10000);
	e.capturar("2-git");
	comprobar("GIT abre con sus secciones plegadas, sin RAMAS (que vive en UNIR)", todas(e.pantalla(), ["▸ CAMBIOS", "▸ HISTORIAL", "▸ PUNTOS"]) && !e.zona("panel").includes("RAMAS"));

	await e.clicEn("MEM");
	await e.esperarTexto("LO QUE RECUERDA", 20000);
	e.capturar("3-memoria");
	comprobar("MEMORIA abre solo con LO QUE RECUERDA abierta, entre sus tres secciones", todas(e.pantalla(), ["▸ SOBRE TI", "▾ LO QUE RECUERDA", "▸ PÁGINAS DEL PROYECTO"]) && !e.pantalla().includes("TRABAJO ACTUAL"));

	await e.clicEn("ORQ");
	await e.esperarTexto("PUESTOS", 10000);
	e.capturar("4-orquestacion");
	comprobar("ORQUESTACIÓN abre con PUESTOS desplegada y POSTULANTES plegada", todas(e.pantalla(), ["▾ PUESTOS", "Alto · decide", "▸ POSTULANTES"]) && !e.pantalla().includes("REPARTO"));

	await e.clicEn("POSTULANTES");
	await e.esperarTexto("▾ POSTULANTES", 10000);
	e.capturar("5-postulantes-desplegada");
	comprobar("Un clic despliega POSTULANTES", e.pantalla().includes("▾ POSTULANTES"));
	const guardado = JSON.parse(readFileSync(join(e.agente, "diseno-pantalla.json"), "utf8"));
	comprobar("Lo desplegado queda guardado para la próxima vez", Array.isArray(guardado.plegadas) && !guardado.plegadas.includes("orq-postulantes") && guardado.plegadas.includes("cambios"));
}
