export const descripcion = "Una opción larga de \"La IA te pregunta\" se lee entera en varias líneas y se elige con un clic en su última línea.";

const DETALLE = "la ven todas las personas del equipo, se revisa antes de volverla estándar y queda anotada con su autor y la fecha en que se propuso, hasta el final ZETAFINAL";

export const tuberiaFalsa = {
	modelo: "falsa-alfa",
	guion: [
		{ herramienta: { nombre: "tool_search", argumentos: { query: "preguntar" } } },
		{
			herramienta: {
				nombre: "preguntar",
				argumentos: {
					pregunta: "¿Dónde guardo la skill que acabo de probar? Pasó sus pruebas con tres casos de ejemplo y un pedido que no debe activarla.",
					opciones: [
						{ etiqueta: "Carpeta personal (recomendada)", detalle: "Solo la usas tú." },
						{ etiqueta: "Compartida", detalle: DETALLE },
					],
				},
			},
		},
		{ texto: "Anotado." },
	],
};

export const preparar = ({ repositorio }) => repositorio({ "proyecto.json": JSON.stringify({ nombre: "Prueba pregunta" }) });

export async function correr(e, { comprobar, tuberia }) {
	await e.esperarTexto("Escribe aquí", 15000);
	await e.escribir("Prueba la pregunta");
	await e.tecla("enter", 500);
	await e.esperarTexto("La IA te pregunta", 20000);
	e.capturar("1-opcion-larga");
	const p = e.pantalla();
	comprobar("La pregunta se lee entera", p.replace(/[│\s]+/g, " ").includes("un pedido que no debe activarla."));
	comprobar("La opción larga llega hasta su última palabra", p.includes("ZETAFINAL"));
	comprobar("La opción larga ocupa más de una línea", p.split("\n").filter((l) => l.includes("Compartida")).length === 1 && !p.split("\n").find((l) => l.includes("Compartida"))?.includes("ZETAFINAL"));

	await e.clicEn("ZETAFINAL");
	await e.esperarTexto("Anotado.", 20000);
	e.capturar("2-elegida");
	const resultados = tuberia.pedidos.flatMap((x) => x.mensajes).filter((m) => m.role === "tool").map((m) => (typeof m.content === "string" ? m.content : JSON.stringify(m.content)));
	comprobar("El clic en la última línea eligió esa opción", resultados.some((t) => t.includes("The user chose: Compartida")), resultados.join(" | ").slice(0, 200));
}
