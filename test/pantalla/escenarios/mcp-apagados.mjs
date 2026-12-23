export const descripcion = "Abrir nzc-shell con el navegador apagado, y prenderlo y apagarlo con clic desde /mcps.";

export const preparar = ({ repositorio }) => repositorio({ "proyecto.json": JSON.stringify({ nombre: "Prueba MCP" }), "notas.md": "notas\n" });

const lineaMcp = (p) => p.split("\n").find((l) => l.includes("MCP: navegador"))?.trim();
const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

async function abrirMcps(e) {
	await e.escribir("/mcps", 400);
	await e.tecla("enter", 1500);
	await e.esperarTexto("Herramientas MCP", 8000);
}

export async function correr(e, { comprobar }) {
	await e.esperarTexto("INTEGRACIONES", 15000);
	await e.esperarTexto("MCP: navegador", 15000);
	e.capturar("1-al-abrir");
	comprobar("Al abrir, el navegador está apagado", /MCP: navegador · apagado/.test(e.pantalla()), lineaMcp(e.pantalla()));

	await e.escribir("/", 1200);
	e.capturar("2-comandos-a-la-vista");
	comprobar("Al escribir \"/\" se ve /mcps", /mcps/.test(e.pantalla()));
	await e.tecla("retroceso", 300);

	await abrirMcps(e);
	e.capturar("3-lista-de-mcps");
	const p3 = e.pantalla();
	comprobar("/mcps lista el navegador apagado", /navegador\s+apagado · clic para prender/.test(p3) && !p3.includes("Detalle técnico"), p3.split("\n").find((l) => l.includes("navegador") && l.includes("clic"))?.trim());

	comprobar("/mcps lista Context7 apagado", /context7\s+apagado · clic para prender/.test(p3), p3.split("\n").find((l) => l.includes("context7"))?.trim());

	await e.clicEn("navegador", { desdeFila: e.ubicar("Herramientas MCP").fila });
	let listo = false;
	for (let i = 0; i < 12 && !listo; i++) {
		await esperar(5000);
		listo = /MCP: navegador(?! ·)/.test(e.pantalla());
	}
	await esperar(1500);
	e.capturar("4-prendido-con-clic");
	comprobar("Con un clic se prende y INTEGRACIONES lo muestra listo", listo, lineaMcp(e.pantalla()));
	comprobar("El chat dice una sola vez que quedó prendido, sin un \"Prendiendo…\" colgado", /"navegador" prendido para esta sesión\./.test(e.pantalla()) && !/Prendiendo/.test(e.pantalla()));

	await abrirMcps(e);
	comprobar("La lista lo muestra prendido con sus herramientas", /navegador\s+prendido · \d+ herramientas/.test(e.pantalla()));
	await e.clicEn("prendido ·");
	await e.esperarTexto("está prendido", 5000);
	e.capturar("5-opciones-del-prendido");
	await e.clicEn("Apagar");
	let apagado = false;
	for (let i = 0; i < 6 && !apagado; i++) {
		await esperar(3000);
		apagado = /MCP: navegador · apagado/.test(e.pantalla());
	}
	e.capturar("6-apagado-con-clic");
	comprobar("Con otro clic se apaga", apagado, lineaMcp(e.pantalla()));
}
