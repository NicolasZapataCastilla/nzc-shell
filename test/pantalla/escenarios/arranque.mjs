export const descripcion = "Abrir \"En qué se va el contexto\" y ver la sección Arranque: el total estimado, el techo, el archivo de contexto que pasa el tope marcado y las herramientas de la que más pesa a la que menos.";

export const preparar = ({ repositorio }) => repositorio({ "AGENTS.md": "# Reglas del proyecto\n" + "Una regla del proyecto, escrita con calma.\n".repeat(150) });

export async function correr(e, { comprobar }) {
	await e.escribir("/contexto");
	await e.tecla("enter", 2500);
	await e.esperarTexto("Arranque", 10000);
	e.capturar("vista-del-contexto");
	const p = e.pantalla();
	comprobar("La vista tiene la sección Arranque con el total estimado y el techo", p.includes("Arranque") && /Techo: 18\.000/.test(p), p.split("\n").find((l) => l.includes("Techo"))?.trim());
	comprobar("Marca el AGENTS.md que pasa el tope de 5.000 caracteres", e.contiene("AGENTS.md ⚠", "visor"));
	comprobar("Lista las herramientas declaradas", p.includes("Herramientas declaradas"));
	comprobar("Dice el lugar y las herramientas diferidas", /Lugar: otra carpeta/.test(p) && p.includes("Diferidas"), p.split("\n").find((l) => l.includes("Lugar"))?.trim());
}
