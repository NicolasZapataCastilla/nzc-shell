export const descripcion = "/ayuda → Ayuda → Manual muestra las cinco partes en orden; la parte 1 abre en el visor Entrar y ubicarte: su título, sin el enlace al README, el plano con los dos caminos y la primera tabla.";

export const preparar = ({ repositorio }) => repositorio({ "notas.md": "notas\n" });

export async function correr(e, { comprobar }) {
	await e.escribir("/ayuda");
	await e.tecla("enter", 1500);
	await e.clicEn("recorrido de bienvenida, manual");
	await e.esperarTexto("Manual", 8000);
	await e.clicEn("todo lo que puedes hacer");
	await e.esperarTexto("parte 1", 8000);
	comprobar("La lista del manual muestra las cinco partes en orden", /Entrar y ubicarte[\s\S]*Tu proyecto y guardar[\s\S]*Organizar el trabajo[\s\S]*Los agentes[\s\S]*Crecer y resolver/.test(e.pantalla()));
	await e.clicEn("parte 1");
	await e.esperarTexto("MANUAL", 8000);
	await e.esperarTexto("Al terminar", 8000);
	e.capturar("1-parte-1-con-el-plano");
	const p = e.pantalla();
	comprobar("Abre la parte Entrar y ubicarte", p.includes("Entrar y ubicarte"));
	comprobar("Sin el enlace de vuelta al README", !p.includes("Volver al README"));
	comprobar("Se ven los dos caminos del plano", p.includes("Un solo trabajo") && p.includes("Con partes"));
	comprobar("Se ve la primera tabla, con Haz y Verás", p.includes("Haz") && p.includes("Verás"));
}
