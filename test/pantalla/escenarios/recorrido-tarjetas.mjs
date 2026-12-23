export const descripcion = "/ayuda → Ayuda → Recorrido de bienvenida: La pantalla nombra el panel en naranja, el color con que se remarca; La barra habla del modelo, el modo y el cupo, sin /mcps; Tu proyecto dice que va en Proyectos, en Monolítico o en Modular; UNIR enseña a pedir una versión paralela y a decidir archivo por archivo; y MAIN explica las INTEGRACIONES (tus skills y hooks, y los programas de afuera, apagados para no gastar, con /mcps).";

export const preparar = ({ repositorio }) => repositorio({ "notas.md": "notas\n" });

export async function correr(e, { comprobar }) {
	await e.escribir("/ayuda", 400);
	await e.tecla("enter", 1200);
	await e.clicEn("recorrido, manual, atajos");
	await e.esperarTexto("Recorrido de bienvenida", 5000);
	await e.clicEn("Recorrido de bienvenida");
	await e.esperarTexto("1 de 14", 5000);
	await e.tecla("enter", 600);
	await e.esperarTexto("2 de 14", 5000);
	e.capturar("1-la-pantalla");
	comprobar("La pantalla nombra el panel en naranja", e.contiene("Izquierda (naranja)") && !e.contiene("amarillo"));
	await e.tecla("enter", 600);
	await e.tecla("enter", 600);
	await e.esperarTexto("4 de 14", 5000);
	e.capturar("2-la-barra");
	comprobar("La barra habla del modelo, el modo y el cupo, sin /mcps", e.contiene("tu modelo y el modo") && e.contiene("el cupo de tu cuenta") && !e.contiene("/mcps"));
	await e.tecla("enter", 600);
	await e.esperarTexto("5 de 14", 5000);
	e.capturar("3-tu-proyecto");
	comprobar("Tu proyecto dice que va en Proyectos, en Monolítico o en Modular", e.contiene("va en tu carpeta") && e.contiene("en Monolítico si es un solo trabajo") && e.contiene("Modular si tiene partes"));
	for (let k = 5; k < 10; k++) await e.tecla("enter", 500);
	await e.esperarTexto("10 de 14", 5000);
	e.capturar("4-unir");
	comprobar("UNIR enseña cómo pedir una versión paralela y que se decide archivo por archivo", e.contiene("una pestaña nueva trabaja en una copia de tu proyecto") && e.contiene("varias a la vez") && e.contiene("la unes, si sigue trabajando o si la rechazas"));
	await e.tecla("enter", 500);
	await e.tecla("enter", 500);
	await e.esperarTexto("12 de 14", 5000);
	e.capturar("5-main");
	comprobar("MAIN dice dónde le enseñas tu forma de hacer algo", e.contiene("Skills y hooks le enseña tu"));
	comprobar("MAIN explica las INTEGRACIONES: programas de afuera, apagados para no gastar, con /mcps", e.contiene("◀ MAIN") && e.contiene("los MCP son los programas de") && e.contiene("afuera que la IA puede usar") && e.contiene("/mcps, y la IA te pide prender uno"));
}
