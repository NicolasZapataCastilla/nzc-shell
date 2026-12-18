import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export const descripcion = "Pestaña ORQUESTACIÓN con dos familias falsas: REPARTO muestra quién ocupa cada puesto, una fila desplegada con su respaldo en pausa, la lista de modelos al agregar respaldo al Verificador (se guarda y se va el aviso) y la ficha de un puesto en el visor.";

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
	await e.esperarTexto("Reparto: Diario", 10000);
	await e.esperarTexto("Explorador", 5000);
	e.capturar("1-pestana");
	const p1 = e.pantalla();
	comprobar("La pestaña dice el reparto que vale aquí y su botón ⚙ Repartos", p1.includes("Reparto: Diario") && p1.includes("⚙ Repartos"));
	comprobar("El Principal es el de la barra y el Trabajador, sin fila, el de la conversación", /Principal\s+barra/.test(p1) && /Trabajador\s+conversación/.test(p1));
	comprobar("El Explorador muestra a falsa-alfa con un respaldo (+1)", /Explorador\s+falsa-alfa \+1/.test(p1));
	comprobar("Los puestos por medir aparecen apagados", /Vigía\s+apagado/.test(p1));
	comprobar("Avisa que el Verificador no tiene otra familia en su respaldo", p1.includes("⚠") && p1.includes("verificador"));
	comprobar("PUESTOS abre plegada", p1.includes("▸ PUESTOS"));
	comprobar("El comando /reparto tiene su lugar: no aparece el aviso de comando nuevo", !p1.includes("comando nuevo sin lugar"));

	await e.clicEn("Explorador");
	await e.esperarTexto("+ agregar respaldo", 5000);
	e.capturar("2-fila-desplegada");
	const p2 = e.pantalla();
	const reloj = new Date(hasta).toTimeString().slice(0, 5);
	comprobar("La fila desplegada marca con ● a quien se le pide y el respaldo en pausa con su hora", p2.includes("● falsa-alfa · low") && p2.includes(`pausa ${reloj}`));
	await e.clicEn("Explorador");

	await e.clicEn("Verificador", { indice: 0 });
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
	await e.clicEn("Verificador", { indice: 0 });

	await e.clicEn("PUESTOS");
	await e.esperarTexto("Dirección", 5000);
	await e.clicEn("Vigía");
	await e.esperarTexto("PUESTO · VIGÍA", 5000);
	e.capturar("4-ficha-del-puesto");
	const p4 = e.pantalla();
	comprobar("La ficha del puesto se abre en el visor con su propósito y su estado", p4.includes("Propósito") && p4.includes("por medir"));

	await e.clicEn("PUESTOS");
	await e.clicEn("POSTULANTES");
	await e.esperarTexto("▾ POSTULANTES", 5000);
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
