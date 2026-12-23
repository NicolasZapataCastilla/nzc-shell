export const descripcion = "Desde /mcps, \"＋ Agregar una herramienta\" pregunta cuál y le encarga a la IA buscar primero un MCP existente.";

export const tuberiaFalsa = { modelo: "falsa-alfa", guion: [{ texto: "Busco primero si ya existe un MCP para GitHub." }] };

export const preparar = ({ repositorio }) => repositorio({ "proyecto.json": JSON.stringify({ nombre: "Prueba MCP" }), "notas.md": "notas\n" });

export async function correr(e, { comprobar, tuberia }) {
	await e.esperarTexto("MCP: navegador", 15000);
	await e.escribir("/mcps", 400);
	await e.tecla("enter", 1500);
	await e.esperarTexto("Herramientas MCP", 8000);
	e.capturar("1-lista-con-agregar");
	comprobar("La lista trae la fila para agregar una herramienta", e.pantalla().includes("＋ Agregar una herramienta"));

	await e.clicEn("Agregar una herramienta");
	await e.esperarTexto("¿Qué herramienta quieres conectar?", 5000);
	e.capturar("2-pregunta-cual");
	await e.escribir("GitHub", 300);
	await e.tecla("enter", 500);
	await e.esperarTexto("Busco primero si ya existe un MCP para GitHub.", 30000);
	e.capturar("3-la-ia-recibe-el-encargo");
	const pedidos = JSON.stringify(tuberia.pedidos.flatMap((p) => p.mensajes).filter((m) => m.role === "user"));
	comprobar("La IA recibe el encargo con la skill y la búsqueda primero", pedidos.includes("Conecta GitHub a este lugar con la skill conectar-herramienta") && pedidos.includes("primero busca si ya existe un servidor MCP"));
}
