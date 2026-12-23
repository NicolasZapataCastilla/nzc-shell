import { mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { borrarCarpeta } from "../../borrar-carpeta.mjs";
import { tmpdir } from "node:os";
import { join } from "node:path";

export const descripcion = "Pedido a una sesión ocupada: con la sesión ② detenida en la ventana de permiso, la ① le pide contar las filas; el pedido espera en cola, la persona elige «No permitir», la ② lo atiende y su respuesta vuelve sola a la ①. Después, con la ② ocupada en una respuesta larga, la ① le pide otra cosa y la persona detiene la ② con Esc: la ① recibe el aviso de que no se atendió.";

const casa = mkdtempSync(join(tmpdir(), "nzc-pedidos-"));
mkdirSync(join(casa, ".organizacion-agentica"), { recursive: true });
writeFileSync(join(casa, ".organizacion-agentica", "espacios.json"), JSON.stringify({}));

export const entorno = { USERPROFILE: casa, OA_PROYECTOS: "" };
export const limpiar = () => borrarCarpeta(casa, { reintentos: 5, espera: 300 });

let numeroDeLaOtra = 2;
const textoDe = (m) => (typeof m?.content === "string" ? m.content : JSON.stringify(m?.content ?? ""));

const PEDIDOS = [
	["Borra la carpeta vieja", (h) => (h.has("bash") ? { texto: "No borré la carpeta vieja: no diste permiso." } : { herramienta: { nombre: "bash", argumentos: { command: "rm -rf vieja" } } })],
	["que cuente las filas", (h) => {
		if (!h.has("tool_search")) return { herramienta: { nombre: "tool_search", argumentos: { query: "sesiones" } } };
		if (!h.has("sesiones")) return { herramienta: { nombre: "sesiones", argumentos: { accion: "enviar", numero: numeroDeLaOtra, mensaje: "Cuenta las filas de datos.csv." } } };
		return { texto: "Pedido de las filas enviado." };
	}],
	["que cuente las columnas", (h) => {
		if (!h.has("tool_search")) return { herramienta: { nombre: "tool_search", argumentos: { query: "sesiones" } } };
		if (!h.has("sesiones")) return { herramienta: { nombre: "sesiones", argumentos: { accion: "enviar", numero: numeroDeLaOtra, mensaje: "Cuenta las columnas de datos.csv." } } };
		return { texto: "Pedido de las columnas enviado." };
	}],
	["Cuenta las filas de datos.csv", () => ({ texto: "datos.csv tiene 12 filas." })],
	["Cuenta las columnas de datos.csv", () => ({ texto: "datos.csv tiene 4 columnas." })],
	["Revisa el informe largo", () => ({ demora: 20000, texto: "Informe revisado." })],
	["📬 Respuesta de la sesión", () => ({ texto: "La sesión ② respondió: 12 filas." })],
	["📭 Aviso de la sesión", () => ({ texto: "La sesión ② no atendió el pedido de las columnas." })],
];

const responder = (mensajes) => {
	if (!mensajes.some((m) => (m.role === "system" || m.role === "developer") && textoDe(m).includes("<sesiones>"))) return { texto: "Datos" };
	const i = mensajes.findLastIndex((m) => m.role === "user" && PEDIDOS.some(([clave]) => textoDe(m).includes(clave)));
	if (i < 0) return { texto: "Listo." };
	const pedido = textoDe(mensajes[i]);
	const hechas = mensajes.slice(i + 1).flatMap((m) => (m.role === "assistant" ? (m.tool_calls ?? []).map((t) => t.function?.name) : []));
	const fila = PEDIDOS.filter(([clave]) => pedido.includes(clave)).at(-1);
	return fila[1]({ has: (n) => hechas.includes(n) });
};

export const tuberiaFalsa = { modelo: "falsa-alfa", guion: Array.from({ length: 200 }, () => ({ segun: responder })) };

export const preparar = ({ repositorio }) => {
	const uno = repositorio({ "README.md": "# Pedidos\n" }, "pide");
	const otra = repositorio({ "datos.csv": "a,b,c,d\n", "vieja/nota.txt": "vieja\n" }, "atiende");
	return { ...uno, otra, borrar: () => { uno.borrar(); otra.borrar(); } };
};

const pausa = (ms) => new Promise((r) => setTimeout(r, ms));
const pedirEn = (e) => async (texto) => {
	await e.escribir(texto);
	await e.tecla("enter", 500);
};

function numeroDe(carpeta) {
	const dir = join(casa, ".organizacion-agentica", "sesiones");
	for (const n of readdirSync(dir).filter((x) => x.endsWith(".json"))) {
		try {
			const s = JSON.parse(readFileSync(join(dir, n), "utf8"));
			if (s.carpeta?.toLowerCase() === carpeta.toLowerCase()) return s.numero;
		} catch {
		}
	}
	return undefined;
}

const esperarNumero = async (carpeta, ms = 20000) => {
	const fin = Date.now() + ms;
	while (Date.now() < fin) {
		const n = numeroDe(carpeta);
		if (n) return n;
		await pausa(300);
	}
	throw new Error(`La sesión de ${carpeta} no se anotó en ${ms / 1000} s.`);
};

const userDe = (tuberia, clave) => tuberia.pedidos.some((p) => p.mensajes.some((m) => m.role === "user" && textoDe(m).includes(clave)));

export async function correr(e, { comprobar, preparado, tuberia, abrirOtra }) {
	await e.esperarTexto("Sin proyecto", 15000);
	const otra = await abrirOtra(preparado.otra.dir);
	await otra.esperarTexto("Sin proyecto", 15000);
	await esperarNumero(preparado.dir);
	numeroDeLaOtra = await esperarNumero(preparado.otra.dir);
	const pedirA = pedirEn(e);
	const pedirB = pedirEn(otra);

	await pedirB("Borra la carpeta vieja con todo lo que tiene");
	await otra.esperarTexto("No permitir", 60000);
	otra.capturar("1-ventana-de-permiso");
	comprobar("La sesión ② queda detenida en la ventana de permiso", otra.contiene("no tiene vuelta atrás", "chat"));

	await pedirA(`Pídele a la sesión ${numeroDeLaOtra} que cuente las filas de datos.csv`);
	await e.esperarTexto("Pedido de las filas enviado.", 60000);
	const resultado = tuberia.pedidos.flatMap((p) => p.mensajes).filter((m) => m.role === "tool").map(textoDe).find((t) => t.includes("Pedido enviado") || t.includes("sesión"));
	comprobar("La herramienta sesiones entregó el pedido a la ②", resultado?.includes("Pedido enviado"), resultado);
	await pausa(4000);
	otra.capturar("2-pedido-en-cola");
	comprobar("Con la ventana abierta, la ② muestra que tiene un pedido en espera", otra.contiene("Pedido en espera de la sesión"));
	comprobar("Con la ventana abierta, el pedido espera en la cola de la ② sin atenderse", otra.contiene("No permitir") && !userDe(tuberia, "📨 Pedido de la sesión"));

	await otra.clicEn("No permitir");
	await otra.esperarTexto("datos.csv tiene 12 filas.", 60000);
	otra.capturar("3-pedido-atendido");
	comprobar("La ② termina lo suyo y después atiende el pedido", otra.contiene("No borré la carpeta vieja", "chat") || userDe(tuberia, "No borré"));
	await e.esperarTexto("La sesión ② respondió: 12 filas.", 60000);
	await pausa(1500);
	e.capturar("4-respuesta-de-vuelta");
	comprobar("La respuesta de la ② vuelve sola a la ①, con lo que contestó", e.contiene("Respuesta de la sesión", "chat") && userDe(tuberia, "datos.csv tiene 12 filas."));

	await pedirB("Revisa el informe largo");
	await pausa(2500);
	await pedirA(`Pídele a la sesión ${numeroDeLaOtra} que cuente las columnas de datos.csv`);
	await e.esperarTexto("Pedido de las columnas enviado.", 60000);
	await pausa(4000);
	otra.capturar("5-ocupada-con-pedido");
	await otra.tecla("esc", 1500);
	await pausa(2000);
	otra.capturar("6-detenida");
	comprobar("El pedido quedó en el cuadro de escritura de la ②, como dice el aviso", otra.contiene("Cuenta las columnas de datos.csv"));
	comprobar("Al detener la ②, el pedido no se atiende", !tuberia.pedidos.some((p) => p.mensajes.some((m) => m.role === "user" && textoDe(m).includes("📨") && textoDe(m).includes("columnas"))));
	await e.esperarTexto("no atendió el pedido de las columnas", 60000);
	await pausa(1500);
	e.capturar("7-aviso-de-no-atendido");
	comprobar("La ① recibe el aviso de que su pedido no se atendió", e.contiene("Aviso de la sesión", "chat") && userDe(tuberia, "no atendió tu pedido"));
}
