import { readFileSync } from "node:fs";
import { join } from "node:path";

export const descripcion = "Conocerte conversando: el primer pedido lleva la nota oculta (hacer primero el pedido y ofrecer) con sobre_ti y revisar_reparto encendidas, y el siguiente no la repite; lo guardado se ve en SOBRE TI; revisar_reparto abre la configuración inicial; al borrarlo aparece «＋ Que nzc-shell te conozca», que manda el pedido con la nota directa.";

export const persona = { acompanar: "fluir" };

export const tuberiaFalsa = {
	modelo: "falsa-alfa",
	guion: [
		{ modelo: "falsa-alfa", texto: "Listo: el README dice qué es el proyecto. ¿Quieres que te conozca para ayudarte mejor? Puedes decir que no." },
		{ modelo: "falsa-alfa", herramienta: { nombre: "sobre_ti", argumentos: { texto: "Ana, contadora en Lima.\nQuiere ordenar sus cierres de mes." } } },
		{ modelo: "falsa-alfa", texto: "Guardado. ¿Revisamos qué modelo ocupa cada puesto?" },
		{ modelo: "falsa-alfa", herramienta: { nombre: "revisar_reparto", argumentos: {} } },
		{ modelo: "falsa-alfa", texto: "Listo, quedó como lo dejaste." },
		{ modelo: "falsa-alfa", texto: "Cuéntame: ¿a qué te dedicas?" },
	],
};

export const preparar = ({ repositorio }) => repositorio({ "README.md": "# Cierres\n" }, "cierres");

const texto = (p) => JSON.stringify(p?.mensajes ?? []);
const veces = (t, aguja) => t.split(aguja).length - 1;

export async function correr(e, { comprobar, tuberia }) {
	const leerPersona = () => JSON.parse(readFileSync(join(e.agente, "persona.json"), "utf8"));
	await e.esperarTexto("Sin proyecto", 15000);
	await e.escribir("Qué dice el README");
	await e.tecla("enter", 500);
	await e.esperarTexto("Puedes decir que no", 60000);
	e.capturar("1-ofrece");
	const [primero] = tuberia.pedidos;
	comprobar("El primer pedido lleva la nota oculta una vez, con el pedido de la persona antes", veces(texto(primero), "DO IT FIRST") === 1 && texto(primero).indexOf("Qué dice el README") < texto(primero).indexOf("DO IT FIRST"), texto(primero).slice(0, 400));
	comprobar("Con sobre_ti y revisar_reparto encendidas", primero.herramientas.includes("sobre_ti") && primero.herramientas.includes("revisar_reparto"), primero.herramientas.join(", "));
	comprobar("La nota no se ve en el chat", !e.contiene("DO IT FIRST", "chat") && !e.contiene("getting_to_know", "chat"));
	comprobar("Queda anotado que ya se ofreció", leerPersona().conocerOfrecido === true);

	await e.escribir("Sí, conóceme");
	await e.tecla("enter", 500);
	await e.esperarTexto("Revisamos qué modelo", 60000);
	comprobar("El siguiente pedido no suma otra nota", veces(texto(tuberia.pedidos.at(-1)), "DO IT FIRST") === 1);
	comprobar("sobre_ti guardó lo que contó, con el acompañamiento igual", leerPersona().sobreTi === "Ana, contadora en Lima.\nQuiere ordenar sus cierres de mes." && leerPersona().acompanar === "fluir", JSON.stringify(leerPersona()));

	await e.escribir("Sí");
	await e.tecla("enter", 500);
	await e.esperarTexto("Antes de empezar", 30000);
	e.capturar("2-revisar-reparto");
	comprobar("revisar_reparto abre la configuración inicial", e.contiene("Antes de empezar"));
	await e.tecla("esc", 800);
	await e.esperarTexto("quedó como lo dejaste", 60000);

	await e.clicEn("MEMORIA");
	await e.esperarTexto("SOBRE TI", 8000);
	await e.esperarTexto("Ana, contadora en Lima.", 8000);
	e.capturar("3-sobre-ti");
	comprobar("SOBRE TI muestra la primera línea de lo que sabe, con el acompañamiento", e.contiene("Ana, contadora en Lima.", "panel") && e.contiene("Te acompaño dejándote fluir", "panel"));
	await e.clicEn("Ana, contadora en Lima.");
	await e.esperarTexto("Borrar lo que sé de ti", 8000);
	await e.clicEn("Borrar lo que sé de ti");
	await e.esperarTexto("Sí, borrarlo", 8000);
	await e.clicEn("Sí, borrarlo");
	await e.esperarTexto("Que nzc-shell te conozca", 8000);
	e.capturar("4-borrado");
	comprobar("Borrado: SOBRE TI ofrece que nzc-shell te conozca y el acompañamiento queda", e.contiene("＋ Que nzc-shell te conozca", "panel") && leerPersona().sobreTi === undefined && leerPersona().acompanar === "fluir", JSON.stringify(leerPersona()));

	const antes = tuberia.pedidos.length;
	await e.clicEn("Que nzc-shell te conozca");
	await e.esperarTexto("a qué te dedicas", 60000);
	e.capturar("5-pedido");
	const ultimo = texto(tuberia.pedidos.at(-1));
	comprobar("Pedirlo manda el pedido visible y la nota directa, sin ofrecer", tuberia.pedidos.length === antes + 1 && e.contiene("Quiero que nzc-shell me conozca.", "chat") && ultimo.includes("the person asked you to get to know them") && veces(ultimo, "DO IT FIRST") === 1, ultimo.slice(-600));
}
