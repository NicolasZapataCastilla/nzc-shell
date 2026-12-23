import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { USOS_PARA_MCP } from "../../../lib/herramientas-propias.ts";
import { pausa } from "./manual-monolitico.mjs";

export const descripcion = `Herramientas propias: herramienta_propia guardar abre «Guardar la herramienta contar-lineas» y con Guardar quedan el script, su README y el índice; corrida ${USOS_PARA_MCP + 1} veces con bash, se cuenta cada una y solo la corrida ${USOS_PARA_MCP} sugiere crear-mcp; al recargar, las instrucciones nombran la herramienta.`;

const SCRIPT = 'import { readFileSync } from "node:fs";\nconsole.log(readFileSync(process.argv[2], "utf8").split("\\n").length);\n';
const textoDe = (m) => (typeof m?.content === "string" ? m.content : JSON.stringify(m?.content ?? ""));
let comando = "";

export const responder = (mensajes) => {
	const i = mensajes.findLastIndex((m) => m.role === "user");
	const ultimo = textoDe(mensajes[i]);
	const hechas = mensajes.slice(i + 1).flatMap((m) => (m.role === "assistant" ? (m.tool_calls ?? []).map((t) => t.function?.name) : []));
	if (ultimo.includes("Guarda un script")) {
		if (!hechas.includes("tool_search")) return { herramienta: { nombre: "tool_search", argumentos: { query: "herramientas propias guardar script" } } };
		if (!hechas.includes("herramienta_propia"))
			return { herramienta: { nombre: "herramienta_propia", argumentos: { accion: "guardar", nombre: "contar-lineas", descripcion: "Cuenta las líneas de un archivo de texto.", lenguaje: "node", script: SCRIPT, uso: "Argumento: la ruta del archivo. Imprime el número de líneas." } } };
		return { texto: "Guardé la herramienta contar-lineas." };
	}
	if (ultimo.includes("Cuenta las líneas")) {
		const veces = hechas.filter((h) => h === "bash").length;
		if (veces < USOS_PARA_MCP + 1) return { herramienta: { nombre: "bash", argumentos: { command: `${comando} README.md ${veces + 1}` } } };
		return { texto: "Listo: conté las líneas." };
	}
	return { texto: "Listo." };
};

export const tuberiaFalsa = { modelo: "falsa-alfa", guion: Array.from({ length: 40 }, () => ({ segun: responder })) };

export const preparar = ({ repositorio }) => repositorio({ "README.md": "# Tienda\nuno\ndos\n" });

export async function correr(e, { comprobar, tuberia }) {
	const carpeta = join(e.agente, "herramientas");
	comando = `node "${join(carpeta, "contar-lineas", "contar-lineas.mjs").replace(/\\/g, "/")}"`;
	await e.esperarTexto("ARCHIVOS", 15000);
	await e.escribir("Guarda un script para contar líneas");
	await e.tecla("enter", 500);
	await e.esperarTexto("Guardar la herramienta contar-lineas", 30000);
	e.capturar("1-confirmar");
	await e.clicEn("Guardar", { desdeFila: e.ubicar("Guardar la herramienta").fila + 1 });
	await e.esperarTexto("Guardé la herramienta", 30000);
	comprobar("Con un clic quedan el script, su README y el índice", existsSync(join(carpeta, "contar-lineas", "contar-lineas.mjs")) && existsSync(join(carpeta, "contar-lineas", "README.md")) && readFileSync(join(carpeta, "INDICE.md"), "utf8").includes("contar-lineas"));

	await e.escribir("Cuenta las líneas del README");
	await e.tecla("enter", 500);
	await e.esperarTexto("conté las líneas", 90000);
	await pausa(1000);
	e.capturar("2-corridas");
	const resultados = (tuberia.pedidos.at(-1)?.mensajes ?? []).filter((m) => m.role === "tool").map(textoDe);
	const conMcp = resultados.filter((t) => t.includes("crear-mcp"));
	const usos = JSON.parse(readFileSync(join(carpeta, "usos.json"), "utf8"))["contar-lineas"];
	comprobar(`Cada corrida se cuenta (${USOS_PARA_MCP + 1})`, usos?.veces === USOS_PARA_MCP + 1, JSON.stringify(usos));
	comprobar("La herramienta corrió de verdad (imprime 4 líneas)", resultados.some((t) => t.includes("4")));
	comprobar("Solo una corrida sugiere volverla un MCP", conMcp.length === 1, String(conMcp.length));

	await e.escribir("/reload");
	await e.tecla("enter", 500);
	await pausa(5000);
	await e.escribir("Hola");
	await e.tecla("enter", 500);
	await pausa(4000);
	comprobar("Al recargar, las instrucciones nombran la herramienta", JSON.stringify(tuberia.pedidos.at(-1)?.mensajes ?? []).includes("Your own saved tools") && JSON.stringify(tuberia.pedidos.at(-1)?.mensajes ?? []).includes("contar-lineas"));
}
