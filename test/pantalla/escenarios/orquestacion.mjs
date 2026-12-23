import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export const descripcion = "Pestaña ORQUESTACIÓN con dos familias falsas: el ajuste fino de PUESTOS muestra quién ocupa cada puesto, con los apagados juntos al final, una fila desplegada con su respaldo en pausa, la lista de modelos al agregar respaldo al Verificador (se guarda y se va el aviso) y la ficha de un puesto en el visor.";

export const diseno = { altoAbajo: 6 };

export const tuberiaFalsa = { modelo: "falsa-alfa" };

export const preparar = ({ repositorio }) => repositorio({ "notas.md": "notas\n" });

const ALFA = "tuberia-falsa/falsa-alfa";
const BETA = "tuberia-falsa/falsa-beta";

export async function correr(e, { comprobar }) {
	await e.esperarTexto("falsa-alfa", 15000);
	const hasta = Date.now() + 20 * 60_000;
	writeFileSync(join(e.agente, "reparto.json"), JSON.stringify({ activo: "Diario", repartos: { Diario: { explorador: { ocupa: ALFA, esfuerzo: "low", respaldo: [{ ocupa: BETA }] }, verificador: { ocupa: ALFA } } } }));
	writeFileSync(join(e.agente, "pausas.json"), JSON.stringify({ [`modelo:${BETA}`]: hasta }));
	await e.clicEn("ORQ");
	await e.esperarTexto("Asignación: Diario", 10000);
	await e.clicEn("Ajuste fino por puesto");
	await e.esperarTexto("▸ Explorador", 5000);
	e.capturar("1-pestana");
	const p1 = e.pantalla();
	comprobar("La pestaña dice la asignación que vale aquí y su botón ⚙ Asignaciones, sin nombrar proveedores", p1.includes("Asignación: Diario") && p1.includes("⚙ Asignaciones") && !p1.includes("ahora con"));
	comprobar("El Principal muestra el modelo de la barra y el Trabajador, sin fila, el de la conversación", /Principal\s+falsa-alfa/.test(p1) && /Trabajador\s+conversación/.test(p1));
	comprobar("El Explorador muestra a falsa-alfa con un respaldo (+1)", /Explorador\s+falsa-alfa \+1/.test(p1));
	comprobar("Los puestos apagados no aparecen en el panel", !p1.includes("apagados") && !p1.includes("Vigía"));
	comprobar("Avisa que el Medio solo tiene modelos de un proveedor", p1.includes("⚠") && e.contiene("solo tiene modelos de un proveedor"));
	comprobar("Abre con PUESTOS desplegada y sin la sección REPARTO aparte", p1.includes("▾ PUESTOS") && !p1.includes("REPARTO"));
	comprobar("El comando /asignar tiene su lugar: no aparece el aviso de comando nuevo", !p1.includes("comando nuevo sin lugar"));

	await e.clicEn("▸ Explorador");
	await e.esperarTexto("+ agregar respaldo", 5000);
	e.capturar("2-fila-desplegada");
	const p2 = e.pantalla();
	const reloj = new Date(hasta).toTimeString().slice(0, 5);
	comprobar("La fila desplegada marca con ● a quien se le pide y el respaldo en pausa con su hora", p2.includes("● falsa-alfa · low") && p2.includes(`pausa ${reloj}`));
	await e.clicEn("▾ Explorador");

	await e.clicEn("▸ Verificador");
	await e.esperarTexto("+ agregar respaldo", 5000);
	await e.clicEn("+ agregar respaldo");
	await e.esperarTexto("Verificador: respaldo 1", 5000);
	const desplegada = e.pantalla();
	comprobar("La fila desplegada muestra el tope de su nivel y dejarlo sin fila", desplegada.includes("tope: 2 M tokens (su nivel)") && desplegada.includes("↺ dejarlo sin fila"));
	e.capturar("3-lista-de-modelos");
	const p3 = e.pantalla();
	comprobar("La lista ofrece el modelo conectado que falta (falsa-beta) y no repite al que ya ocupa", p3.includes(BETA) && !p3.includes(`${ALFA}\n`));
	await e.clicEn(BETA);
	await e.esperarTexto("Esfuerzo de falsa-beta", 5000);
	await e.clicEn("El de la conversación");
	await e.esperarQueSeVaya("⚠", 6000);
	const guardado = JSON.parse(readFileSync(join(e.agente, "reparto.json"), "utf8"));
	comprobar("Se guardó al momento en reparto.json, sin esfuerzo propio", guardado.repartos.Diario.verificador.respaldo?.[0]?.ocupa === BETA && !guardado.repartos.Diario.verificador.respaldo[0].esfuerzo);
	comprobar("Con otra familia en su respaldo, el aviso del Verificador se fue", !e.pantalla().includes("⚠"));
	await e.clicEn("▾ Verificador");

	await e.clicEn("▸ Explorador");
	await e.esperarTexto("ⓘ qué hace este puesto", 5000);
	await e.clicEn("ⓘ qué hace este puesto");
	await e.esperarTexto("PUESTO · EXPLORADOR", 5000);
	comprobar("Desde la fila de un puesto se abre su ficha", e.pantalla().includes("PUESTO · EXPLORADOR"));
	e.capturar("4-ficha-del-puesto");
	comprobar("La ficha del puesto se abre en el visor con su propósito", e.contiene("Propósito", "visor"));
	await e.clicEn("▾ Explorador");
	await e.clicEn("Ajuste fino por puesto");
	await e.clicEn("▾ PUESTOS");
	await e.clicEn("POSTULANTES");
	await e.esperarTexto("▾ POSTULANTES", 5000);
	const plegadas = e.pantalla();
	comprobar("POSTULANTES agrupa por proveedor, cada uno plegado con cuántos modelos tiene", /▸ falsa-alfa\s+1/.test(plegadas) && /▸ falsa-beta\s+1/.test(plegadas));
	await e.clicEn("▸ falsa-alfa");
	await e.esperarTexto("▾ falsa-alfa", 5000);
	await e.clicEn("▸ falsa-beta");
	await e.esperarTexto("▾ falsa-beta", 5000);
	e.capturar("5-postulantes");
	const p5 = e.pantalla();
	comprobar("POSTULANTES lista los dos modelos conectados con su vía, y beta en pausa (⏸)", /falsa-alfa\s+local/.test(p5) && /falsa-beta\s+local ⏸/.test(p5));
	await e.clic(e.ubicar("local ⏸").fila, 6);
	await e.esperarTexto("Ver la ficha", 5000);
	await e.clicEn("Ver la ficha");
	await e.esperarTexto("POSTULANTE · FALSA-BETA", 5000);
	e.capturar("6-ficha-del-postulante");
	comprobar("La ficha dice tubería, vía y familia deducida, del catálogo y sin gastar tokens", e.contiene("Tubería:", "visor") && e.contiene("deducida del nombre", "visor") && e.contiene("Ventana de contexto: 32 k", "visor"));
	comprobar("Tus datos: un modelo local no los saca del equipo", e.contiene("No salen del equipo", "visor"));
	comprobar("El estado muestra la pausa y las cualidades quedan sin medir", e.contiene("En pausa hasta las", "visor") && e.contiene("Sin medir", "visor"));

	await e.clic(e.ubicar("local ⏸").fila, 6);
	await e.esperarTexto("Corregir la familia", 5000);
	await e.clicEn("Corregir la familia");
	await e.esperarTexto("Familia de falsa-beta", 5000);
	await e.clicEn("falsa-alfa", { desdeFila: e.ubicar("Familia de falsa-beta").fila });
	await e.esperarTexto("Familia de falsa-beta: falsa-alfa", 5000);
	const conFamilia = JSON.parse(readFileSync(join(e.agente, "reparto.json"), "utf8"));
	comprobar("La familia corregida se guarda en reparto.json", conFamilia.familias?.[BETA] === "falsa-alfa");
}
