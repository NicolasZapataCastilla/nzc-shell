export const descripcion = "/ayuda → Ayuda → ¿Está todo bien? revisa la instalación sin cambiar nada y dice cada cosa, con su arreglo si falla; ‹ Volver regresa al menú.";

export const preparar = ({ repositorio }) => repositorio({ "notas.md": "notas\n" });

export async function correr(e, { comprobar }) {
	await e.escribir("/ayuda", 400);
	await e.tecla("enter", 1200);
	await e.clicEn("recorrido, manual, atajos");
	await e.esperarTexto("¿Está todo bien?", 5000);
	e.capturar("1-en-el-menu");
	await e.clicEn("¿Está todo bien?");
	await e.esperarTexto("Solo se miró", 20000);
	e.capturar("2-resultado");
	const p = e.pantalla();
	comprobar("Dice cuántas cosas revisó y las nombra", /\d+ cosas revisadas/.test(p) && p.includes("Git") && p.includes("El disco"));
	comprobar("No muestra código ni un error", !/undefined|Error:/.test(p));
	await e.clicEn("‹ Volver");
	await e.esperarTexto("Recorrido", 5000);
	comprobar("‹ Volver regresa al menú de Ayuda", e.contiene("Versión"));
}
