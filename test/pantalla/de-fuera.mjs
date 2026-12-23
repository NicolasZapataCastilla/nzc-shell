export const guardar = (clase, ruta, que_hace) => ({ herramienta: { nombre: "traer_de_fuera", argumentos: { accion: "guardar", clase, ruta, origen: "https://github.com/alguien/cosas", que_hace } } });

const textoDe = (m) => (typeof m?.content === "string" ? m.content : JSON.stringify(m?.content ?? ""));
export const responderCon = (pasos) => (mensajes) => {
	const i = mensajes.findLastIndex((m) => m.role === "user");
	const pedido = textoDe(mensajes[i]).replace(/\\+/g, "/");
	const n = pasos.findIndex(([clave]) => pedido.includes(clave));
	if (n < 0) return { texto: "Listo." };
	const hechas = mensajes.slice(i + 1).filter((m) => m.role === "tool").length;
	if (!hechas) return { herramienta: { nombre: "tool_search", argumentos: { query: pasos[n][1].herramienta.nombre } } };
	return hechas > 1 ? { texto: `Terminé el pedido ${n + 1}.` } : pasos[n][1];
};

export const devueltoEn = (tuberia) => () => textoDe(tuberia.pedidos.flatMap((p) => p.mensajes).findLast((m) => m.role === "tool"));
export const traerCon = (e) => {
	let vista = false;
	return async (tipo, donde, esperado) => {
		await e.escribir("/skills", 400);
		await e.tecla("enter", 500);
		await e.esperarTexto("Traer de fuera", 10000);
		await e.clicEn("Traer de fuera");
		await e.esperarTexto("Una conexión (MCP)", 8000);
		if (!vista) e.capturar("1-que-traer");
		vista = true;
		await e.clicEn(tipo);
		await e.esperarTexto("¿Dónde está?", 8000);
		await e.escribir(donde, 300);
		await e.tecla("enter", 500);
		await e.esperarTexto(esperado, 60000);
	};
};
