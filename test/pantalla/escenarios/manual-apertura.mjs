export const descripcion = "/ayuda → Ayuda → Manual muestra las ocho guías en orden; la guía 1 abre en el visor Entrar y ubicarte: su título, sin el enlace al README, el plano con los dos tipos de proyecto y la primera tabla.";

export const preparar = ({ repositorio }) => repositorio({ "notas.md": "notas\n" });

export async function correr(e, { comprobar }) {
	await e.escribir("/ayuda");
	await e.tecla("enter", 1500);
	await e.clicEn("recorrido, manual, atajos");
	await e.esperarTexto("Manual", 8000);
	await e.clicEn("todo lo que puedes hacer");
	await e.esperarTexto("guía 1", 8000);
	comprobar("La lista del manual muestra las ocho guías en orden", /Entrar y ubicarte[\s\S]*Proyecto Monolítico[\s\S]*Proyecto Modular[\s\S]*Propósitos, modos y memoria[\s\S]*Agentes y niveles[\s\S]*Versiones paralelas[\s\S]*Conectar herramientas[\s\S]*Resolver y actualizar/.test(e.pantalla()));
	await e.clicEn("guía 1");
	await e.esperarTexto("MANUAL", 8000);
	await e.esperarTexto("Al terminar", 8000);
	e.capturar("1-guia-1-con-el-plano");
	const p = e.pantalla();
	comprobar("Abre la guía Entrar y ubicarte", p.includes("Entrar y ubicarte"));
	comprobar("Sin el enlace de vuelta al README", !p.includes("Volver al README"));
	comprobar("Se ven los dos tipos de proyecto en el plano", p.includes("un solo trabajo") && p.includes("partes que comparten la memoria"));
	const titulo = e.ubicar("Entrar y ubicarte");
	const conTabla = () => e.pantalla().includes("Haz") && e.pantalla().includes("Verás");
	for (let i = 0; i < 20 && !conTabla(); i++) await e.escribir(`\x1b[<65;${titulo.columna + 1};${titulo.fila + 10}M`, 150);
	e.capturar("2-guia-1-la-primera-tabla");
	comprobar("Al bajar con la rueda se ve la primera tabla, con Haz y Verás", conTabla());
}
