import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { agentes, clicEnLaVentana, conectar, crearMonolitico, entorno as entornoA, leer, paralelas, parte1, pausa, preparar as prepararA, propositosYMemoria, resolver, tuberiaFalsa as tuberiaA } from "./manual-monolitico.mjs";

export const descripcion = "Las ocho guías del manual en orden: el proyecto Monolítico de la guía 2 pasa a Modular en la 3, con sus archivos, sus guardados y su memoria (Logística es su primera parte), suma Difusión, que recibe el resultado de Logística, y lo muestra en Ver todo el proyecto; las guías 4 a 8 se hacen en Logística, y Difusión ve la misma memoria.";

export const diseno = { configuracionHecha: false, recorridoVisto: [], primerProyecto: false, plegadas: undefined };
export const sinPersona = true;
export const tuberiaFalsa = tuberiaA;
export const entorno = entornoA;
export const preparar = prepararA;

const otraParte = (difusion) => async (e, { comprobar, abrirOtra }, c) => {
	await e.clicEn("👤");
	await e.esperarTexto("Ir a otra parte", 8000);
	await e.clicEn("Ir a otra parte");
	await e.esperarTexto("¿Qué parte abres en una pestaña nueva?", 8000);
	comprobar(c("paso 16: Ir a otra parte ofrece Difusión"), e.contiene("Difusión", "chat"));
	await e.clicEn("‹ Volver");
	await e.esperarTexto("Ver todo el proyecto", 8000);
	await e.tecla("esc", 800);
	const otra = await abrirOtra(difusion);
	await otra.esperarTexto("MEMORIA", 20000);
	await pausa(2000);
	await otra.clicEn("MEMORIA");
	await otra.esperarTexto("PÁGINAS DEL PROYECTO", 8000);
	if (otra.contiene("▸ PÁGINAS DEL PROYECTO", "panel")) await otra.clicEn("▸ PÁGINAS DEL PROYECTO");
	await pausa(2500);
	otra.capturar("p3b-difusion");
	comprobar(c("paso 16: Difusión ve el mismo recuerdo y las mismas páginas"), otra.contiene("Fecha y lugar del evento", "panel") && otra.contiene("Cómo llegar al salón", "panel"));
	await otra.cerrar();
	comprobar(c("paso 17: vuelves a tu pestaña"), e.pantalla().includes("👤"));
};

async function pasarAModular(e, { comprobar, preparado }) {
	const c = (t) => `G3 Modular ${t}`;
	await e.clicEn("👤");
	await e.esperarTexto("Pasarlo a Modular · con partes que se unen", 8000);
	await e.clicEn("Pasarlo a Modular");
	await e.esperarTexto('¿Pasas "Evento" a Modular?', 8000);
	comprobar(c("paso 2: dice qué va a pasar con cada cosa"), e.contiene("queda en su primera parte", "chat") && e.contiene("Papelera de reciclaje", "chat"));
	await e.clicEn("Sí, elegir el nombre de su primera parte");
	await e.esperarTexto("¿Cómo se llama lo que ya tienes?", 8000);
	comprobar(c("paso 3: ¿Cómo se llama lo que ya tienes?"), true);
	await e.escribir("Logística");
	await e.tecla("enter", 800);
	await e.esperarTexto('La parte se llamará "Logística"', 8000);
	await e.clicEn("Sí, crearla");
	await e.esperarTexto("ya es Modular", 40000);
	await e.clicEn("ARCHIVOS");
	await pausa(1500);
	e.capturar("g3-ya-es-modular");
	comprobar(c("paso 4: ya es Modular, 👤 Evento › Logística y ▾ Logística con tus archivos"), /👤 Evento › Logística/.test(e.pantalla()) && e.contiene("▾ Logística", "panel") && ["evento.md", "tareas.md", "Invitados"].every((t) => e.contiene(t, "panel")));
	const modular = join(preparado.casa, "Proyectos", "Modular");
	const carpeta = readdirSync(modular).find((n) => /^\d\d_\d\d_N\d\d Evento$/.test(n));
	const base = join(modular, carpeta ?? "-");
	await e.clicEn("GIT");
	await e.esperarTexto("HISTORIAL", 8000);
	await pausa(1500);
	e.capturar("g3-git");
	comprobar(c("paso 5: los guardados de antes siguen en GIT, y la memoria, en el proyecto"), e.contiene("Sexto pendiente", "panel") && existsSync(join(base, "0_Memoria", ".git")) && existsSync(join(base, "Logística", ".git")) && !existsSync(join(base, "Logística", "0_Memoria")));

	await e.clicEn("👤");
	await e.esperarTexto("＋ Agregar parte", 8000);
	await e.clicEn("＋ Agregar parte");
	await e.esperarTexto("Nombre de la parte", 8000);
	await e.escribir("Difusión");
	await e.tecla("enter", 800);
	await e.esperarTexto('La parte se llamará "Difusión"', 8000);
	await e.clicEn("Sí, crearla");
	await e.esperarTexto('¿De qué parte recibe el resultado "Difusión"?', 8000);
	comprobar(c('paso 6: ¿De qué parte recibe el resultado "Difusión"?'), true);
	await clicEnLaVentana(e, '¿De qué parte recibe el resultado "Difusión"?', "Logística");
	await e.esperarTexto("Parte creada", 15000);
	comprobar(c("paso 7: Parte creada, con Sí, pasar marcado"), /★\s*Sí, pasar/.test(e.zona("chat")));
	await e.clicEn("Quedarme aquí");
	await pausa(1000);
	await e.clicEn("ARCHIVOS");
	await pausa(800);
	comprobar(c('paso 8: Parte "Difusión" creada y sigues en Logística'), e.contiene('Parte "Difusión" creada', "chat") && e.pantalla().includes("▾ Logística"));
	comprobar(c("paso 8: la ficha dice que Difusión recibe el resultado de Logística"), JSON.stringify(leer(join(base, "proyecto.json")).partes?.Difusión?.recibeDe) === JSON.stringify(["Logística"]));
	await e.clicEn("👤");
	await e.esperarTexto("Ver todo el proyecto", 8000);
	await e.clicEn("Ver todo el proyecto");
	await e.esperarTexto("Difusión; recibe el resultado de", 8000);
	e.capturar("g3-ver-todo");
	comprobar(c("paso 9: Difusión; recibe el resultado de: Logística"), e.contiene("Difusión; recibe el resultado de: Logística", "visor"));
	return base;
}

export async function correr(e, ctx) {
	await parte1(e, ctx);
	await crearMonolitico(e, ctx);
	const base = await pasarAModular(e, ctx);
	const logistica = join(base, "Logística");
	await propositosYMemoria(e, ctx, logistica, "Modular", otraParte(join(base, "Difusión")));
	await agentes(e, ctx, "Modular");
	await paralelas(e, ctx, logistica, "Modular");
	await conectar(e, ctx, "Modular");
	await resolver(e, ctx, logistica, "Modular");
}
