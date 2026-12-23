import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { borrarCarpeta } from "../../borrar-carpeta.mjs";

export const descripcion = "Conocerte conversando: al abrir sale la ventana «Último paso»; Ahora no deja trabajar, el pedido va sin nota y PRIMEROS PASOS lo muestra pendiente en MAIN; en una conversación nueva la ventana vuelve y Empezar abre la conversación con sobre_ti y revisar_reparto encendidas; lo guardado se ve en SOBRE TI y PRIMEROS PASOS desaparece; al borrarlo queda pendiente otra vez, y se pide con un clic";

const casa = mkdtempSync(join(tmpdir(), "nzc-conocerte-"));
mkdirSync(join(casa, "Proyectos"));
mkdirSync(join(casa, ".organizacion-agentica"));
writeFileSync(join(casa, ".organizacion-agentica", "espacios.json"), JSON.stringify({ proyectos: [join(casa, "Proyectos")] }));

export const entorno = { USERPROFILE: casa, HOME: casa, OA_PROYECTOS: "" };

export const limpiar = () => borrarCarpeta(casa, { reintentos: 5, espera: 300 });

export const persona = { acompanar: "fluir", conocerOfrecido: true };

export const tuberiaFalsa = {
	modelo: "falsa-alfa",
	guion: [
		{ modelo: "falsa-alfa", texto: "Listo: el README dice qué es el proyecto." },
		{ modelo: "falsa-alfa", texto: "Cuéntame: ¿a qué te dedicas?" },
		{ modelo: "falsa-alfa", herramienta: { nombre: "sobre_ti", argumentos: { texto: "Ana, contadora en Lima.\nQuiere ordenar sus cierres de mes." } } },
		{ modelo: "falsa-alfa", texto: "Guardado. ¿Revisamos qué modelo ocupa cada puesto?" },
		{ modelo: "falsa-alfa", herramienta: { nombre: "revisar_reparto", argumentos: {} } },
		{ modelo: "falsa-alfa", texto: "Listo, quedó como lo dejaste." },
		{ modelo: "falsa-alfa", texto: "Empecemos de nuevo: ¿quién eres?" },
	],
};

export const preparar = ({ repositorio }) => repositorio({ "README.md": "# Cierres\n" }, "cierres");

const texto = (p) => JSON.stringify(p?.mensajes ?? []);
const NOTA = "the person asked you to get to know them";

export async function correr(e, { comprobar, tuberia }) {
	const leerPersona = () => JSON.parse(readFileSync(join(e.agente, "persona.json"), "utf8"));
	await e.esperarTexto("Último paso: que nzc-shell te conozca", 15000);
	await e.esperarTexto("PRIMEROS PASOS", 8000);
	e.capturar("1-ultimo-paso");
	comprobar("La ventana sale a quien ya usaba nzc-shell y no contó nada, con sus dos opciones", e.contiene("Empezar") && e.contiene("Ahora no") && e.contiene("MEMORIA → SOBRE TI"));
	await e.clicEn("Ahora no");
	await e.esperarTexto("Queda pendiente en PRIMEROS PASOS", 8000);
	await e.esperarTexto("7/8", 8000);
	e.capturar("2-ahora-no");
	comprobar("PRIMEROS PASOS muestra en MAIN lo hecho y lo que falta", e.contiene("✓ 7 listos", "panel") && e.contiene("○ Que nzc-shell te conozca", "panel") && e.contiene("7/8", "panel"));
	await e.clicEn("cuáles");
	await e.esperarTexto("El recorrido", 5000);
	comprobar("Un clic despliega lo ya hecho", e.contiene("Tus cuentas y modelos", "panel") && e.contiene("Tu carpeta Proyectos", "panel"));
	await e.clicEn("ocultar");

	await e.escribir("Qué dice el README");
	await e.tecla("enter", 500);
	await e.esperarTexto("el README dice qué es", 60000);
	comprobar("Con Ahora no se trabaja normal: el pedido va sin nota ni ofrecimiento", !texto(tuberia.pedidos.at(-1)).includes("getting_to_know"), texto(tuberia.pedidos.at(-1)).slice(-400));

	await e.escribir("/new", 400);
	await e.tecla("enter", 800);
	await e.esperarTexto("Último paso: que nzc-shell te conozca", 20000);
	e.capturar("3-vuelve");
	comprobar("En la conversación nueva la ventana vuelve", e.contiene("Ahora no"));
	await e.clicEn("Empezar");
	await e.esperarTexto("a qué te dedicas", 60000);
	e.capturar("4-conversando");
	const primero = tuberia.pedidos.at(-1);
	comprobar("Empezar manda el pedido visible y la nota oculta", e.contiene("Quiero que nzc-shell me conozca.", "chat") && texto(primero).includes(NOTA) && !e.contiene("getting_to_know", "chat"), texto(primero).slice(-400));
	comprobar("Con sobre_ti y revisar_reparto encendidas", primero.herramientas.includes("sobre_ti") && primero.herramientas.includes("revisar_reparto"), primero.herramientas.join(", "));

	await e.escribir("Soy Ana, contadora en Lima");
	await e.tecla("enter", 500);
	await e.esperarTexto("Revisamos qué modelo", 60000);
	comprobar("sobre_ti guardó lo que contó, con el acompañamiento igual", leerPersona().sobreTi === "Ana, contadora en Lima.\nQuiere ordenar sus cierres de mes." && leerPersona().acompanar === "fluir", JSON.stringify(leerPersona()));
	e.capturar("5-completo");
	comprobar("Con todo hecho, PRIMEROS PASOS desaparece", !e.contiene("PRIMEROS PASOS", "panel"));

	await e.escribir("Sí");
	await e.tecla("enter", 500);
	await e.esperarTexto("Antes de empezar", 30000);
	e.capturar("6-revisar-reparto");
	comprobar("revisar_reparto abre la configuración inicial", e.contiene("Antes de empezar"));
	await e.tecla("esc", 800);
	await e.esperarTexto("quedó como lo dejaste", 60000);

	await e.clicEn("MEMORIA");
	await e.esperarTexto("SOBRE TI", 8000);
	await e.esperarTexto("Ana, contadora en Lima.", 8000);
	e.capturar("7-sobre-ti");
	comprobar("SOBRE TI muestra la primera línea de lo que sabe, con el acompañamiento", e.contiene("Ana, contadora en Lima.", "panel") && e.contiene("Te acompaño dejándote fluir", "panel"));
	await e.clicEn("Ana, contadora en Lima.");
	await e.esperarTexto("Borrar lo que sé de ti", 8000);
	await e.clicEn("Borrar lo que sé de ti");
	await e.esperarTexto("Sí, borrarlo", 8000);
	await e.clicEn("Sí, borrarlo");
	await e.esperarTexto("pendiente", 8000);
	e.capturar("8-borrado");
	comprobar("Borrado: SOBRE TI lo muestra pendiente y el acompañamiento queda", e.contiene("＋ Que nzc-shell te conozca", "panel") && e.contiene("pendiente", "panel") && e.contiene("PRIMEROS PASOS", "panel") && leerPersona().sobreTi === undefined && leerPersona().acompanar === "fluir", JSON.stringify(leerPersona()));

	const antes = tuberia.pedidos.length;
	await e.clicEn("＋ Que nzc-shell te conozca");
	await e.esperarTexto("Empecemos de nuevo", 60000);
	e.capturar("9-pedido");
	comprobar("Un clic en SOBRE TI empieza la conversación", tuberia.pedidos.length === antes + 1 && texto(tuberia.pedidos.at(-1)).includes(NOTA));
}
