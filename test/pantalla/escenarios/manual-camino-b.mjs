import { existsSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { clicEnLaVentana, entorno as entornoA, guardarYVolver, leer, parte1, parte3, parte4, parte5, pausa, preparar as prepararA, tuberiaFalsa as tuberiaA } from "./manual-camino-a.mjs";

export const descripcion = "El manual por el camino B: la parte 1 en Evento; la parte 2 crea desde Evento el proyecto «Evento con partes» en la carpeta Proyectos ofrecida con ★, con Logística y Difusión, que recibe el resultado de Logística, y lo ve en Ver todo el proyecto; desde ahí, guardar y volver atrás, la parte 3 (con Difusión, que ve la misma memoria del proyecto), la 4 y la 5, todo en Logística.";

export const diseno = { configuracionHecha: false, recorridoVisto: [], plegadas: undefined };
export const sinPersona = true;
export const tuberiaFalsa = tuberiaA;
export const entorno = entornoA;
export const preparar = prepararA;

async function parteEscrita(e, nombre) {
	await e.esperarTexto("Nombre de la parte", 8000);
	await e.escribir(nombre);
	await e.tecla("enter", 800);
	await e.esperarTexto(`La parte se llamará "${nombre}"`, 8000);
	await e.clicEn("Sí, crearla");
}

const otraParte = (difusion) => async (e, { comprobar, abrirOtra }, c) => {
	await e.clicEn("👤");
	await e.esperarTexto("Ir a otra parte", 8000);
	await e.clicEn("Ir a otra parte");
	await e.esperarTexto("¿Qué parte abres en una pestaña nueva?", 8000);
	comprobar(c("paso 13 B: Ir a otra parte ofrece Difusión"), e.contiene("Difusión", "chat"));
	await e.clicEn("‹ Volver");
	await e.esperarTexto("Ver todo el proyecto", 8000);
	await e.tecla("esc", 800);
	const otra = await abrirOtra(difusion);
	await otra.esperarTexto("MEMORIA", 20000);
	await pausa(2000);
	await otra.clicEn("MEMORIA");
	await otra.esperarTexto("TRABAJO ACTUAL", 8000);
	await pausa(2500);
	otra.capturar("p3b-difusion");
	comprobar(c("paso 13 B: Difusión ve el mismo recuerdo y la misma wiki"), otra.contiene("Fecha y lugar del evento", "panel") && otra.contiene("Cómo llegar al salón", "panel"));
	await otra.cerrar();
	comprobar(c("paso 14: vuelves a tu pestaña"), e.pantalla().includes("👤"));
};

export async function correr(e, ctx) {
	const { comprobar, preparado } = ctx;
	await parte1(e, ctx);
	const espacio = join(preparado.casa, "Proyectos");

	writeFileSync(join(preparado.casa, ".organizacion-agentica", "carpetas-recientes.json"), JSON.stringify([preparado.dir]));
	await e.clicEn("👤 Sin proyecto");
	await e.esperarTexto("＋ Crear proyecto", 8000);
	await e.clicEn("＋ Crear proyecto");
	await e.esperarTexto("¿Para qué vas a usar esta carpeta?", 8000);
	await e.clicEn("Para un proyecto grande con partes");
	await e.esperarTexto("¿En qué carpeta van los proyectos?", 8000);
	e.capturar("p2b-espacio");
	const marcada = e.lineas().find((l) => l.includes("★"))?.replace(/\s+/g, " ").trim() ?? "";
	comprobar("P2 B paso 2: ¿En qué carpeta van los proyectos?, con ★ en la carpeta Proyectos", marcada.includes(espacio), marcada);
	await clicEnLaVentana(e, "¿En qué carpeta van los proyectos?", "Proyectos");
	await e.esperarTexto("Proyecto nuevo: nombre", 8000);
	comprobar("P2 B paso 3: Proyecto nuevo: nombre", true);
	await e.escribir("Evento con partes");
	await e.tecla("enter", 800);
	await parteEscrita(e, "Logística");
	await e.esperarTexto("Evento con partes · sin propósito", 20000);
	await pausa(1500);
	e.capturar("p2b-proyecto");
	comprobar("P2 B paso 5: 👤 con el código y Evento con partes, y ▾ Logística en ARCHIVOS", /👤 \d\d_\d\d_N\d\d Evento con partes/.test(e.pantalla()) && e.pantalla().includes("▾ Logística"));
	const carpeta = existsSync(espacio) ? readdirSync(espacio).find((n) => /^\d\d_\d\d_N\d\d Evento con partes$/.test(n)) : undefined;
	const base = join(espacio, carpeta ?? "-");
	comprobar("P2 B paso 5: el proyecto está en Proyectos, con 0_Memoria y Logística con su Git", existsSync(join(base, "0_Memoria", ".git")) && existsSync(join(base, "Logística", ".git")));

	await e.clicEn("👤");
	await e.esperarTexto("＋ Agregar parte", 8000);
	await e.clicEn("＋ Agregar parte");
	await parteEscrita(e, "Difusión");
	await e.esperarTexto('¿De qué parte recibe el resultado "Difusión"?', 8000);
	comprobar('P2 B paso 6: ¿De qué parte recibe el resultado "Difusión"?', true);
	await clicEnLaVentana(e, '¿De qué parte recibe el resultado "Difusión"?', "Logística");
	await e.esperarTexto("Parte creada", 15000);
	comprobar("P2 B paso 7: Parte creada, con Sí, pasar marcado", /★\s*Sí, pasar/.test(e.zona("chat")));
	await e.clicEn("Quedarme aquí");
	await pausa(1000);
	comprobar('P2 B paso 8: Parte "Difusión" creada y sigues en Logística', e.contiene('Parte "Difusión" creada', "chat") && e.pantalla().includes("▾ Logística"));
	comprobar("P2 B paso 8: Difusión recibe el resultado de Logística", JSON.stringify(leer(join(base, "proyecto.json")).partes?.Difusión?.recibeDe) === JSON.stringify(["Logística"]));
	await e.clicEn("👤");
	await e.esperarTexto("Ver todo el proyecto", 8000);
	await e.clicEn("Ver todo el proyecto");
	await e.esperarTexto("Difusión; recibe el resultado de", 8000);
	e.capturar("p2b-ver-todo");
	comprobar("P2 B paso 9: Difusión; recibe el resultado de: Logística", e.contiene("Difusión; recibe el resultado de: Logística", "visor"));
	comprobar("P2 B: Evento sigue como carpeta suelta, sin volverse proyecto", existsSync(join(preparado.dir, "evento.md")) && !existsSync(join(preparado.dir, "proyecto.json")));

	const logistica = join(base, "Logística");
	await guardarYVolver(e, ctx, logistica, "B");
	await parte3(e, ctx, logistica, "B", otraParte(join(base, "Difusión")));
	await parte4(e, ctx, logistica, "B");
	await parte5(e, ctx, logistica, "B");
}
