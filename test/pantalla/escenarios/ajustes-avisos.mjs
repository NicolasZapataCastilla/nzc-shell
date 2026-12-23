import { readFileSync } from "node:fs";
import { join } from "node:path";

export const descripcion = "En /ayuda → Avisos, ‹ Volver dentro de Sonidos y de Notificación de Windows vuelve a la categoría, y elegir un valor lo guarda.";

export const preparar = ({ repositorio }) => repositorio({ "notas.md": "# Prueba\n" });

const der = (e) => e.chat();

export async function correr(e, { comprobar }) {
	await e.escribir("/ayuda");
	await e.tecla("enter", 1500);
	await e.clicEn("Avisos   ");
	await e.esperarTexto("Notificación de Windows");
	e.capturar("categoria-avisos");
	comprobar("La categoría Avisos muestra Sonidos y Notificación de Windows", der(e).includes("Sonidos") && der(e).includes("Notificación de Windows"));

	await e.clicEn("Sonidos   ");
	await e.esperarTexto("Encendidos");
	e.capturar("opcion-sonidos");
	comprobar("Sonidos ofrece ‹ Volver, Encendidos y Apagados, con el actual marcado", der(e).includes("‹ Volver") && der(e).includes("Encendidos") && /Apagados\s+← ahora/.test(der(e)));

	await e.clicEn("‹ Volver");
	await e.esperarTexto("Notificación de Windows");
	e.capturar("volver-desde-sonidos");
	comprobar("‹ Volver dentro de Sonidos vuelve a la categoría Avisos (no cierra el menú)", der(e).includes("Notificación de Windows") && der(e).includes("Probar"));

	await e.clicEn("Sonidos   ");
	await e.esperarTexto("Encendidos");
	await e.clicEn("Encendidos");
	await e.esperarTexto("Sonidos de aviso encendidos");
	e.capturar("sonidos-encendidos");
	const avisos = JSON.parse(readFileSync(join(e.agente, "avisos.json"), "utf8"));
	comprobar("Elegir Encendidos avisa y lo guarda en avisos.json", avisos.activos === true);

	await e.escribir("/ayuda");
	await e.tecla("enter", 1500);
	await e.clicEn("Avisos   ");
	await e.esperarTexto("Notificación de Windows");
	await e.clicEn("Notificación de Windows");
	await e.esperarTexto("Probar ahora");
	e.capturar("opcion-notificacion");
	await e.clicEn("‹ Volver");
	await e.esperarTexto("Terminó");
	e.capturar("volver-desde-notificacion");
	comprobar("‹ Volver dentro de Notificación de Windows vuelve a la categoría Avisos", der(e).includes("Sonidos") && der(e).includes("Probar"));
	await e.tecla("esc");
}
