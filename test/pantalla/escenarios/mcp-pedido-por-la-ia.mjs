export const descripcion = "La IA pide prender el navegador: recibe la lista de apagados, la persona aprueba con un clic y el navegador queda listo.";

export const tuberiaFalsa = {
	modelo: "falsa-alfa",
	guion: [
		{ herramienta: { nombre: "tool_search", argumentos: { query: "prender_mcp" } } },
		{ herramienta: { nombre: "prender_mcp", argumentos: { nombre: "navegador", motivo: "Para mirar cómo se ve tu página." } } },
		{ texto: "Listo, ya puedo mirar la página." },
	],
};

export const preparar = ({ repositorio }) => repositorio({ "proyecto.json": JSON.stringify({ nombre: "Prueba MCP" }), "index.html": "<h1>Hola</h1>\n" });

const lineaMcp = (p) => p.split("\n").find((l) => l.includes("MCP:"))?.trim();

export async function correr(e, { comprobar, tuberia }) {
	await e.esperarTexto("MCP: navegador", 15000);
	comprobar("Al abrir, el navegador está apagado", /MCP: navegador · apagado/.test(e.pantalla()), lineaMcp(e.pantalla()));

	await e.escribir("Mira cómo se ve mi página");
	await e.tecla("enter", 500);
	await e.esperarTexto("La IA pide un MCP", 20000);
	e.capturar("1-la-ia-pide-prenderlo");
	comprobar("La ventana dice para qué lo pide", e.pantalla().includes("Para mirar cómo se ve tu página."));

	const primero = JSON.stringify(tuberia.pedidos[0]?.mensajes ?? []);
	comprobar("El modelo recibió la lista de MCP apagados con el navegador", primero.includes("<mcp-apagados>") && primero.includes("navegador (Chrome para ver y probar páginas)"));

	await e.clicEn("Prender");
	await e.esperarTexto("Listo, ya puedo mirar la página.", 100000);
	await new Promise((r) => setTimeout(r, 11000));
	e.capturar("2-prendido");
	const resultados = tuberia.pedidos.flatMap((p) => p.mensajes).filter((m) => m.role === "tool").map((m) => (typeof m.content === "string" ? m.content : JSON.stringify(m.content)));
	comprobar("La herramienta respondió que quedó prendido, con sus herramientas", resultados.some((t) => /"navegador" is ON for this session with \d+ tools/.test(t)), resultados.join(" | ").slice(0, 200));
	comprobar("El chat dice que quedó prendido", e.pantalla().includes('"navegador" prendido para esta sesión.'));
	comprobar("INTEGRACIONES lo muestra listo", /MCP: navegador(?! ·)/.test(e.pantalla()), lineaMcp(e.pantalla()));
}
