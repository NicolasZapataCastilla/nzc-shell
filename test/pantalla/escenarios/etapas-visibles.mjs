export const descripcion = "Etapas visibles: Explorando al leer; Implementando · caro tras escribir src/ventas/carrito.ts; Revisando tras correr node --test; la fila del principal en AGENTES AHORA dice la misma etapa.";

export const tuberiaFalsa = {
	modelo: "falsa-alfa",
	guion: [
		{ herramienta: { nombre: "read", argumentos: { path: "README.md" } }, demora: 3500 },
		{ herramienta: { nombre: "write", argumentos: { path: "src/ventas/carrito.ts", content: "export const total = (a, b) => a + b;\n" } } },
		{ herramienta: { nombre: "bash", argumentos: { command: "node --test" } }, demora: 3500 },
		{ texto: "Listo: carrito y pruebas.", demora: 3500 },
	],
};

export const preparar = ({ repositorio }) => repositorio({ "README.md": "# Tienda\n" });

export async function correr(e, { comprobar }) {
	await e.esperarTexto("ARCHIVOS", 15000);
	await e.escribir("Crea el carrito y corre las pruebas");
	await e.tecla("enter", 300);
	await e.esperarTexto("Explorando", 8000);
	e.capturar("1-explorando");
	comprobar("Al empezar el pedido dice Explorando, también en AGENTES AHORA", e.pantalla().includes("Explorando") && e.pantalla().includes("explorando"));

	await e.esperarTexto("Implementando · caro", 10000);
	e.capturar("2-implementando");
	comprobar("Tras escribir código dice Implementando con el nivel fijado, también en AGENTES AHORA", e.pantalla().includes("Implementando · caro") && e.pantalla().includes("implementando · caro"));

	await e.esperarTexto("Revisando · caro", 10000);
	e.capturar("3-revisando");
	comprobar("Tras correr las pruebas dice Revisando, también en AGENTES AHORA", e.pantalla().includes("Revisando · caro") && e.pantalla().includes("revisando · caro"));

	await e.esperarTexto("Listo: carrito y pruebas.", 15000);
	await e.esperarQueSeVaya("Revisando · caro", 5000).catch(() => {});
	e.capturar("4-termino");
	comprobar("Al terminar, AGENTES AHORA ya no muestra una etapa", !e.pantalla().includes("revisando · caro") && e.pantalla().includes("terminó en"));
}
