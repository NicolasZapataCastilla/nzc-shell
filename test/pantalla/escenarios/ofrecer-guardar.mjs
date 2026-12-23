export const descripcion = "Cuando algo vale la pena recordar, la IA pregunta con un clic «¿Lo guardo en la memoria?», con lo que guardaría; «Sí, guardarlo» le dice que lo guarde, y una segunda oferta en el mismo pedido no abre otra ventana.";

const QUE = "Los precios del menú van sin IGV porque el local está en el Nuevo RUS.";

export const tuberiaFalsa = {
	modelo: "falsa-alfa",
	guion: [
		{ herramienta: { nombre: "tool_search", argumentos: { query: "ofrecer_guardar" } } },
		{ herramienta: { nombre: "ofrecer_guardar", argumentos: { que: QUE } } },
		{ herramienta: { nombre: "ofrecer_guardar", argumentos: { que: "Otra cosa" } } },
		{ texto: "Listo, quedó guardado." },
	],
};

export const preparar = ({ repositorio }) => repositorio({ "proyecto.json": JSON.stringify({ nombre: "Prueba memoria" }) });

export async function correr(e, { comprobar, tuberia }) {
	await e.esperarTexto("Escribe aquí", 15000);
	await e.escribir("Arma el menú sin IGV, que estamos en el Nuevo RUS");
	await e.tecla("enter", 500);
	await e.esperarTexto("¿Lo guardo en la memoria?", 20000);
	e.capturar("1-oferta");
	const p = e.pantalla().replace(/[│\s]+/g, " ");
	comprobar("La ventana dice qué guardaría y ofrece Sí y No con clic", p.includes("van sin IGV porque el local está en el Nuevo") && p.includes("RUS.") && p.includes("Sí, guardarlo") && /\bNo\b/.test(p));

	await e.clicEn("Sí, guardarlo");
	await e.esperarTexto("Listo, quedó guardado.", 20000);
	e.capturar("2-respondida");
	const resultados = tuberia.pedidos.flatMap((x) => x.mensajes).filter((m) => m.role === "tool").map((m) => (typeof m.content === "string" ? m.content : JSON.stringify(m.content)));
	comprobar("El sí le dice a la IA que lo guarde", resultados.some((t) => t.includes("The person said yes")), resultados.join(" | ").slice(0, 300));
	comprobar("Una segunda oferta en el mismo pedido no abre otra ventana", resultados.some((t) => t.includes("already offered once")) && !e.pantalla().includes("¿Lo guardo en la memoria?"));
}
