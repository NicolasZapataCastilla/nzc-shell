import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { borrarCarpeta } from "../../borrar-carpeta.mjs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { claveDeConversaciones } from "../../../lib/mudanza.ts";

export const descripcion = "Clic en 👤 Sin proyecto → ＋ Crear proyecto → Monolítico · un solo trabajo, en una carpeta fuera de la carpeta de proyectos: pregunta si la mueve a Monolítico; con «Moverla» la copia entera a Proyectos\\Monolítico, el proyecto nace ahí, la pestaña pasa a la copia, el chat de antes aparece en ☰ Historial y la carpeta vieja sigue intacta hasta cerrar la pestaña (después va a la Papelera).";

const casa = mkdtempSync(join(tmpdir(), "nzc-monolitico-"));
const espacio = join(casa, "Proyectos");
mkdirSync(join(espacio, "Monolítico"), { recursive: true });
mkdirSync(join(espacio, "Modular"), { recursive: true });
mkdirSync(join(casa, ".organizacion-agentica"), { recursive: true });
writeFileSync(join(casa, ".organizacion-agentica", "espacios.json"), JSON.stringify({ proyectos: [espacio] }));

export const entorno = { USERPROFILE: casa, OA_PROYECTOS: "", OA_PAPELERA_DE_PRUEBA: "1" };

export const limpiar = () => borrarCarpeta(casa, { reintentos: 5, espera: 300 });

export const preparar = ({ repositorio }) => repositorio({ "notas.md": "invitados: 30\n", "Invitados/confirmados.md": "Ana\n" }, "Evento");

function chatDeAntes(agente, cwd) {
	const carpeta = join(agente, "sessions", claveDeConversaciones(cwd));
	mkdirSync(carpeta, { recursive: true });
	const ts = new Date(Date.now() - 3600_000).toISOString();
	const lineas = [
		{ type: "session", version: 3, id: "01a1f558-49c8-7496-8ec3-01906ac856cc", timestamp: ts, cwd },
		{ type: "message", id: "m1", parentId: null, timestamp: ts, message: { role: "user", content: [{ type: "text", text: "Organiza la lista de invitados" }], timestamp: 1 } },
		{ type: "message", id: "m2", parentId: "m1", timestamp: ts, message: { role: "assistant", content: [{ type: "text", text: "Listo." }], api: "x", provider: "prueba", model: "modelo-prueba", usage: { input: 1, output: 1, cacheRead: 0, cacheWrite: 0, totalTokens: 2, cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 } }, stopReason: "stop", timestamp: 2 } },
	];
	writeFileSync(join(carpeta, `${ts.replace(/[:.]/g, "-")}_01a1f558-49c8-7496-8ec3-01906ac856cc.jsonl`), lineas.map((l) => JSON.stringify(l)).join("\n") + "\n");
}

export async function correr(e, { comprobar, preparado }) {
	const origen = preparado.dir;
	const destino = join(espacio, "Monolítico", "Evento");
	chatDeAntes(e.agente, origen);
	await e.esperarTexto("Sin proyecto", 15000);
	await e.clicEn("Sin proyecto");
	await e.esperarTexto("Crear proyecto", 8000);
	await e.clicEn("Crear proyecto");
	await e.esperarTexto("¿Para qué vas a usar esta carpeta?", 8000);
	e.capturar("1-para-que");
	comprobar("Las dos opciones se llaman Monolítico y Modular", e.contiene("Monolítico · un solo trabajo", "chat") && e.contiene("Modular · con partes que se unen", "chat"));
	await e.clicEn("Monolítico · un solo trabajo");
	await e.esperarTexto("¿La mueves a Monolítico?", 8000);
	e.capturar("2-la-mueves");
	comprobar("Pregunta si la mueve, con Moverla marcada y Dejarla donde está", e.contiene("★ Moverla a", "chat") && e.contiene("Dejarla donde está", "chat"));
	comprobar("Explica que la vieja va a la Papelera al cerrar la pestaña", e.contiene("Papelera de reciclaje al cerrar esta pestaña", "chat"));
	await e.clicEn("Moverla a");
	await e.esperarTexto("Evento · sin", 20000);
	await e.esperarTexto("es tu proyecto, ahora en", 8000).catch(() => {});
	e.capturar("3-movida");
	comprobar("La copia está en Proyectos\\Monolítico\\Evento, con sus archivos", readFileSync(join(destino, "notas.md"), "utf8") === "invitados: 30\n" && readFileSync(join(destino, "Invitados", "confirmados.md"), "utf8") === "Ana\n");
	let ficha = {};
	try {
		ficha = JSON.parse(readFileSync(join(destino, "proyecto.json"), "utf8"));
	} catch {
	}
	comprobar("El proyecto nace en la copia: ficha monolítica y 0_Memoria con su Git", ficha.modo === "unico" && existsSync(join(destino, "0_Memoria", ".git")), JSON.stringify(ficha));
	comprobar("La carpeta vieja sigue intacta y sin ficha mientras la pestaña está abierta", readFileSync(join(origen, "notas.md"), "utf8") === "invitados: 30\n" && !existsSync(join(origen, "proyecto.json")));
	comprobar("El aviso dice dónde quedó, el chat de antes y la Papelera al cerrar", e.contiene("es tu proyecto, ahora en", "chat") && e.contiene("chat de antes está en ☰ Historial", "chat") && e.contiene("Papelera de reciclaje cuando cierres esta pestaña", "chat"), e.zona("chat").split("\n").filter((l) => l.trim()).slice(0, 8).join(" | "));
	let lista = {};
	try {
		lista = JSON.parse(readFileSync(join(casa, ".organizacion-agentica", "espacios.json"), "utf8"));
	} catch {
	}
	comprobar("En la lista de trabajos queda la copia, no la vieja", Array.isArray(lista.trabajos) && lista.trabajos.length === 1 && lista.trabajos[0].toLowerCase() === destino.toLowerCase(), JSON.stringify(lista.trabajos));
	const recientes = JSON.parse(readFileSync(join(casa, ".organizacion-agentica", "carpetas-recientes.json"), "utf8"));
	comprobar("Las carpetas recientes tienen la copia y ya no la vieja", recientes[0].toLowerCase() === destino.toLowerCase() && !recientes.some((r) => r.toLowerCase() === origen.toLowerCase()), JSON.stringify(recientes));
	comprobar("ARCHIVOS muestra la copia", e.zona("panel").includes("notas.md") && e.zona("panel").includes("0_Memoria"));
	await e.clicEn("Historial");
	await e.esperarTexto("Organiza la lista de invitados", 8000).catch(() => {});
	e.capturar("4-historial");
	comprobar("☰ Historial muestra el chat de antes", e.pantalla().includes("Organiza la lista de invitados"));
	await e.tecla("esc", 800);
	comprobar("Los chats de antes también siguen en la carpeta vieja", readdirSync(join(e.agente, "sessions", claveDeConversaciones(origen))).length >= 1);
}
