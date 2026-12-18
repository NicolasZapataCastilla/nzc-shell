import { existsSync } from "node:fs";
import { join } from "node:path";

export const descripcion = "Desde /mcps, quitar una conexión MCP con dos clics: su carpeta se borra y deja de aparecer.";

const CONEXION = join("0_Memoria", "conexiones", "falso");

export const preparar = ({ repositorio }) =>
	repositorio({
		"proyecto.json": JSON.stringify({ nombre: "Prueba quitar" }),
		[join(CONEXION, "conexion.json")]: JSON.stringify({ nombre: "Falso", descripcion: "Servidor de prueba", via: "mcp", permiso: "lectura", claves: [], mcp: { command: "node", args: ["-e", "setInterval(() => {}, 1000)"] } }),
	});

export async function correr(e, { comprobar, preparado }) {
	await e.esperarTexto("MCP: conexion-falso", 15000);
	await e.escribir("/mcps", 400);
	await e.tecla("enter", 1500);
	await e.esperarTexto("Herramientas MCP", 8000);
	comprobar("La conexión aparece con la opción de quitarla", e.pantalla().includes("apagado · clic para prender o quitar"));

	await e.clicEn("clic para prender o quitar");
	await e.esperarTexto("está apagado", 5000);
	e.capturar("1-opciones-de-la-conexion");
	comprobar("Ofrece Prender y Quitar", e.pantalla().includes("Prender") && e.pantalla().includes("borra la conexión de este lugar"));

	await e.clicEn("borra la conexión de este lugar");
	await e.esperarTexto("Borrar la conexión", 5000);
	e.capturar("2-confirmar");
	await e.clicEn("Quitar");
	await e.esperarTexto("conexión quitada", 8000);
	await new Promise((r) => setTimeout(r, 11000));
	e.capturar("3-quitada");
	comprobar("La carpeta de la conexión se borró", !existsSync(join(preparado.dir, CONEXION)));
	comprobar("Ya no aparece en INTEGRACIONES", !e.pantalla().includes("conexion-falso"));
}
