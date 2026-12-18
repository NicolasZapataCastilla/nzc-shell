export const descripcion = "Riesgo fijado al inicio: tras escribir src/ventas/carrito.ts el modelo recibe \"[ODD] Consequence level fixed for this work: caro\"; tras escribir un archivo de pagos recibe que subió a irreversible.";

export const tuberiaFalsa = {
	modelo: "falsa-alfa",
	guion: [
		{ herramienta: { nombre: "write", argumentos: { path: "src/ventas/carrito.ts", content: "export const total = (a, b) => a + b;\n" } } },
		{ herramienta: { nombre: "write", argumentos: { path: "src/caja.ts", content: "import Stripe from 'stripe';\n" } } },
		{ texto: "Listo: carrito y caja." },
	],
};

export const preparar = ({ repositorio }) => repositorio({ "README.md": "# Tienda\n" });

const resultados = (tuberia) =>
	tuberia.pedidos
		.flatMap((p) => p.mensajes)
		.filter((m) => m.role === "tool")
		.map((m) => (typeof m.content === "string" ? m.content : JSON.stringify(m.content)));

export async function correr(e, { comprobar, tuberia }) {
	await e.esperarTexto("ARCHIVOS", 15000);
	await e.escribir("Crea el carrito y la caja");
	await e.tecla("enter", 500);
	await e.esperarTexto("Listo: carrito y caja.", 30000);
	e.capturar("1-terminado");
	const r = resultados(tuberia);
	comprobar("Tras el primer archivo, el modelo recibe el nivel fijado: caro", r.some((t) => t.includes("[ODD] Consequence level fixed for this work: caro") && t.includes("src/ventas/carrito.ts")));
	comprobar("Tras el archivo de pagos, recibe que subió a irreversible", r.some((t) => t.includes("raised for this work: irreversible") && t.includes("src/caja.ts")));
	comprobar("El aviso dice lo que pide el nivel", r.some((t) => t.includes("approval to merge")));
}
