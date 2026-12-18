export const descripcion = "Puntos deshechos: el modelo falso escribe notas.md y después ideas.md; ↶ Deshacer el último pedido con «Sí, volver archivos y conversación» deshace ideas.md y PUNTOS lo muestra con ↶ y «deshecho»; un segundo Deshacer ofrece el pedido de notas.md, el anterior, sin saltárselo.";

export const tuberiaFalsa = {
	modelo: "falsa-alfa",
	guion: [
		{ herramienta: { nombre: "write", argumentos: { path: "notas.md", content: "una nota\n" } } },
		{ texto: "Listo: notas.md." },
		{ herramienta: { nombre: "write", argumentos: { path: "ideas.md", content: "una idea\n" } } },
		{ texto: "Listo: ideas.md." },
	],
};

export const preparar = ({ repositorio }) => repositorio({ "README.md": "# Tienda\n" });

export async function correr(e, { comprobar }) {
	await e.esperarTexto("ARCHIVOS", 15000);
	await e.escribir("Crea notas.md con una nota");
	await e.tecla("enter", 300);
	await e.esperarTexto("Listo: notas.md.", 20000);
	await e.escribir("Crea ideas.md con una idea");
	await e.tecla("enter", 300);
	await e.esperarTexto("Listo: ideas.md.", 20000);
	await e.clicEn("GIT");
	await e.esperarTexto("Deshacer el último pedido", 8000);
	comprobar("Antes de deshacer, PUNTOS muestra el pedido para elegirlo", e.contiene("▸ Crea ideas.md", "panel"));

	await e.clicEn("Deshacer el último pedido");
	await e.esperarTexto("Sí, volver archivos y conversación", 8000);
	await e.clicEn("Sí, volver archivos y conversación");
	await e.esperarTexto("Listo: se deshizo", 10000);
	await e.esperarTexto("deshecho", 8000).catch(() => {});
	e.capturar("1-deshecho");
	const fila = e.lineas().find((l) => l.includes("↶ Crea ideas.md"))?.replace(/\s+/g, " ") ?? "";
	comprobar("PUNTOS muestra el pedido apagado, con ↶ y «deshecho»", fila.includes("↶ Crea ideas.md") && fila.includes("deshecho"), fila.trim());
	comprobar("Ya no aparece como un punto para elegir", !e.contiene("▸ Crea ideas.md", "panel"));

	await new Promise((r) => setTimeout(r, 2000));
	await e.clicEn("Deshacer el último pedido");
	await e.esperarTexto("Deshacer:", 8000).catch(() => {});
	e.capturar("2-segundo-deshacer");
	comprobar("Un segundo Deshacer ofrece el pedido anterior, sin saltárselo", e.contiene('Deshacer: "Crea notas.md', "chat"), e.zona("chat").split("\n").filter((l) => l.trim()).slice(-6).join(" | "));
}
