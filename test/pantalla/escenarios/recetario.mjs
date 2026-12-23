import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pausa } from "./manual-monolitico.mjs";

export const descripcion = "Recetario: un pedido repetido en conversaciones anteriores hace que la conversación, al abrirse, lleve la nota oculta (con recetario encendida), una sola vez; recetario guardar abre la ventana «Guardar el comando /resumen-ventas» y con Guardar queda prompts/resumen-ventas.md; al volver a abrir no se repite la nota.";

const DOLAR = "$";
const ARGUMENTO = `${DOLAR}{1:-esta semana}`;
const PEDIDO = "Resume las ventas de la semana en una tabla por día";
const textoDe = (m) => (typeof m?.content === "string" ? m.content : JSON.stringify(m?.content ?? ""));
const guardar = { herramienta: { nombre: "recetario", argumentos: { accion: "guardar", nombre: "resumen-ventas", descripcion: "Resume las ventas de una semana en una tabla por día", pedido: `Resume las ventas de ${ARGUMENTO} en una tabla por día.`, argumento: "[semana]" } } };

export const responder = (mensajes) => {
	const i = mensajes.findLastIndex((m) => m.role === "user");
	const ultimo = textoDe(mensajes[i]);
	const hechas = mensajes.slice(i + 1).flatMap((m) => (m.role === "assistant" ? (m.tool_calls ?? []).map((t) => t.function?.name) : []));
	if (ultimo.includes("Sí, guárdalo")) return hechas.includes("recetario") ? { texto: "Guardado: /resumen-ventas." } : guardar;
	return { texto: mensajes.map(textoDe).join("\n").includes("<repeated_request>") ? "Listo. ¿Lo guardo como tu comando /resumen-ventas?" : "Listo." };
};

export const tuberiaFalsa = { modelo: "falsa-alfa", guion: Array.from({ length: 20 }, () => ({ segun: responder })) };

export const preparar = ({ repositorio }) => repositorio({ "README.md": "# Tienda\n" });

const conversacionesAnteriores = (agente) => {
	const carpeta = join(agente, "sessions", "--anteriores--");
	mkdirSync(carpeta, { recursive: true });
	const ahora = Date.now();
	const linea = (o) => JSON.stringify(o);
	const conversacion = (id, textos) =>
		[linea({ type: "session", id, timestamp: new Date(ahora - 86400000).toISOString(), cwd: carpeta }), ...textos.map((t, n) => linea({ type: "message", timestamp: new Date(ahora - 86400000 + n * 60000).toISOString(), message: { role: "user", content: [{ type: "text", text: t }] } }))].join("\n");
	writeFileSync(join(carpeta, "a.jsonl"), `${conversacion("a", [PEDIDO, "sí, procede"])}\n`);
	writeFileSync(join(carpeta, "b.jsonl"), `${conversacion("b", ["resume las ventas de esta semana en una tabla por día", "Resume ventas de la semana en tabla"])}\n`);
};

const conNota = (p) => textoDe({ content: p?.mensajes ?? [] }).split("<repeated_request>").length - 1;

export async function correr(e, { comprobar, tuberia }) {
	await e.esperarTexto("ARCHIVOS", 15000);
	conversacionesAnteriores(e.agente);
	await e.escribir("/reload");
	await e.tecla("enter", 500);
	await pausa(5000);
	await e.escribir("Qué dice el README");
	await e.tecla("enter", 500);
	await e.esperarTexto("Lo guardo como tu comando", 60000);
	e.capturar("1-ofrece");
	const primero = tuberia.pedidos.at(-1);
	comprobar("Al abrir, la conversación lleva la nota del pedido repetido, una vez, con su ejemplo", conNota(primero) === 1 && JSON.stringify(primero.mensajes).includes("Resume ventas de la semana en tabla"));
	comprobar("Con la herramienta recetario encendida", primero.herramientas.includes("recetario"), primero.herramientas.join(", "));
	comprobar("La nota no se ve en el chat", !e.contiene("repeated_request", "chat"));

	await e.escribir("Sí, guárdalo");
	await e.tecla("enter", 500);
	await e.esperarTexto("Guardar el comando /resumen-ventas", 30000);
	e.capturar("2-confirmar");
	await e.clicEn("Guardar", { desdeFila: e.ubicar("Guardar el comando").fila + 1 });
	await e.esperarTexto("Guardado: /resumen-ventas", 30000);
	const ruta = join(e.agente, "prompts", "resumen-ventas.md");
	comprobar("Con un clic queda el comando en la carpeta de plantillas", existsSync(ruta) && readFileSync(ruta, "utf8").includes(ARGUMENTO));
	comprobar("Queda anotado que ya se sugirió", (JSON.parse(readFileSync(join(e.agente, "recetario.json"), "utf8")).sugeridos ?? []).length === 1);

	await e.escribir("/reload");
	await e.tecla("enter", 500);
	await pausa(5000);
	await e.escribir("Qué dice el README otra vez");
	await e.tecla("enter", 500);
	await pausa(4000);
	comprobar("Al volver a abrir no se suma otra nota", conNota(tuberia.pedidos.at(-1)) === 1);
	comprobar("Recargar no cierra Pi", !e.contiene("uncaughtException"));

	await e.escribir("/resu");
	await pausa(1500);
	e.capturar("3-sugerencias");
	comprobar("Al escribir / aparece el comando guardado con su descripción", e.contiene("→ resumen-ventas") && e.contiene("Resume las ventas de una semana"));
	await e.escribir("men-ventas");
	await e.tecla("esc", 400);
	await e.tecla("enter", 500);
	await pausa(4000);
	e.capturar("4-comando-usado");
	comprobar("El comando guardado funciona después de recargar: manda el pedido completo", JSON.stringify(tuberia.pedidos.at(-1)?.mensajes ?? []).includes("Resume las ventas de esta semana en una tabla por día."));
}
