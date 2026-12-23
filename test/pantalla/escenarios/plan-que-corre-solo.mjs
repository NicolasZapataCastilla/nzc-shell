import { clicEnElPanel, clicEnLaBarra, enElPanel, pausa } from "./manual-monolitico.mjs";

export const descripcion = "Plan que corre solo: aprobado una vez, el agente sigue dos vueltas sin mensajes de la persona; se detiene ante una pregunta (⏸ plan en pausa en TAREAS); la persona salta «Pedir al proveedor» con clic y el agente recibe la lista nueva; ▶ Seguir lo retoma y el plan termina solo.";

const SIGUE = "[The plan runs on its own";
const TITULOS = ["Contar el inventario", "Ordenar los estantes", "Anotar los faltantes", "Pedir al proveedor"];
const textoDe = (m) => (typeof m?.content === "string" ? m.content : JSON.stringify(m?.content ?? ""));
const lista = (hechas, enCurso, saltadas = []) =>
	TITULOS.map((title, i) => ({ id: i + 1, title, status: saltadas.includes(i + 1) ? "dropped" : i < hechas ? "done" : i === enCurso ? "in_progress" : "pending" }));
const escribirTareas = (tasks) => ({ herramienta: { nombre: "todo", argumentos: { action: "write", tasks } } });

export const responder = (mensajes) => {
	const todo = mensajes.map(textoDe).join("\n");
	if (todo.includes("<nota_actual>")) return { texto: "INTENCION:\nOrdenar el inventario.\nALCANCE:\nSolo lo pedido.\nLISTA:\n- [ ] 1. Contar\nEVIDENCIA:\nNada aún.\nSIGUIENTE:\nContar." };
	if (todo.includes("Nombra este guardado")) return { texto: "Inventario" };
	const i = mensajes.findLastIndex((m) => m.role === "user");
	const hechas = mensajes.slice(i + 1).flatMap((m) => (m.role === "assistant" ? (m.tool_calls ?? []).map((t) => t.function?.name) : []));
	const vueltas = mensajes.filter((m) => m.role === "user" && textoDe(m).includes(SIGUE)).length;
	const llamadas = mensajes.flatMap((m) => (m.role === "assistant" ? (m.tool_calls ?? []).map((x) => x.function?.name) : []));
	if (!llamadas.includes("presentar_plan")) return { herramienta: { nombre: "presentar_plan", argumentos: { titulo: "Inventario", plan: `Resumen: ordeno el inventario en cuatro tareas.\n\n${TITULOS.map((t, n) => `${n + 1}. ${t}.`).join("\n")}` } } };
	if (vueltas === 0) {
		if (!hechas.includes("tool_search")) return { herramienta: { nombre: "tool_search", argumentos: { query: "todo" } } };
		if (!hechas.includes("todo")) return escribirTareas(lista(0, 0));
		return { texto: "Conté el inventario." };
	}
	const saltoProveedor = todo.includes("[dropped] Pedir al proveedor");
	if (vueltas === 1) return hechas.includes("todo") ? { texto: "Ordené los estantes." } : escribirTareas(lista(1, 1));
	if (vueltas === 2) return hechas.includes("todo") ? { texto: "Anoté los faltantes. ¿Pido al proveedor ahora o esperas al lunes?" } : escribirTareas(lista(2, 2));
	return hechas.includes("todo") ? { texto: "Listo: el inventario quedó ordenado." } : escribirTareas(lista(3, -1, saltoProveedor ? [4] : []).map((t) => (t.status === "pending" ? { ...t, status: "done" } : t)));
};

export const tuberiaFalsa = { modelo: "falsa-alfa", guion: Array.from({ length: 80 }, () => ({ segun: responder })) };

export const preparar = ({ repositorio }) => repositorio({ "README.md": "# Tienda\n" });

const vueltasEnviadas = (tuberia) => (tuberia.pedidos.at(-1)?.mensajes ?? []).filter((m) => m.role === "user" && textoDe(m).includes(SIGUE));

export async function correr(e, { comprobar, tuberia }) {
	await e.esperarTexto("ARCHIVOS", 15000);
	await clicEnLaBarra(e, "Normal");
	await e.esperarTexto("¿Cuánto te pregunta la IA?", 8000);
	await e.clicEn("Plan: solo lee y te propone");
	await pausa(800);
	await e.escribir("Ordena el inventario de la tienda");
	await e.tecla("enter", 500);
	await e.esperarTexto("Aprobar y ejecutar", 30000);
	await e.clicEn("Aprobar y ejecutar");
	await e.esperarTexto("Plan en pausa", 60000);
	await pausa(1500);
	e.capturar("1-en-pausa");
	const personas = (tuberia.pedidos.at(-1)?.mensajes ?? []).filter((m) => m.role === "user" && !textoDe(m).includes(SIGUE) && !textoDe(m).startsWith("Current todo"));
	comprobar("Aprobado una vez, siguió dos vueltas solo", vueltasEnviadas(tuberia).length === 2);
	comprobar("La persona escribió un solo pedido", personas.filter((m) => textoDe(m).includes("Ordena el inventario")).length === 1);
	comprobar("Se detiene ante la pregunta y TAREAS dice ⏸ plan en pausa", e.contiene("el agente te hizo una pregunta") && e.contiene("plan en pausa", "panel"));
	comprobar("El aviso para seguir no aparece en el chat", !e.contiene("The plan runs on its own", "chat"));

	await clicEnElPanel(e, "Pedir al proveedor", enElPanel(e, "▾ TAREAS").fila);
	await e.esperarTexto("Saltar esta tarea", 8000);
	e.capturar("2-menu-de-la-tarea");
	await e.clicEn("Saltar esta tarea");
	await pausa(1200);
	comprobar("Saltada con clic: la tarea queda con ✕", /✕\s*Pedir al proveedor/.test(e.zona("panel")));

	await clicEnElPanel(e, "▶ Seguir");
	await e.esperarTexto("Plan terminado", 60000);
	await pausa(1200);
	e.capturar("3-terminado");
	const ultimos = (tuberia.pedidos.at(-1)?.mensajes ?? []).map(textoDe).join("\n");
	comprobar("▶ Seguir lo retoma y el agente recibe la lista con la tarea saltada", vueltasEnviadas(tuberia).length === 3 && ultimos.includes("[dropped] Pedir al proveedor"));
	comprobar("Al terminar, TAREAS ya no muestra la fila del plan", !e.contiene("plan en pausa", "panel") && !e.contiene("el plan corre solo", "panel"));
}
