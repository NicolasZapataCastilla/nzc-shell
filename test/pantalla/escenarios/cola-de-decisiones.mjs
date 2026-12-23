import { mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { borrarCarpeta } from "../../borrar-carpeta.mjs";
import { tmpdir } from "node:os";
import { join } from "node:path";

export const descripcion = "Cola de decisiones: el agente anota «¿Tabla o lista?» y sigue con lo demás (avisa dónde responderla); PROYECTOS → Te necesitan la muestra; al elegir «Lista», la respuesta queda guardada, le llega al agente como mensaje y la sección queda vacía; una respondida desde otra pestaña también le llega sola.";

const casa = mkdtempSync(join(tmpdir(), "nzc-decisiones-"));
mkdirSync(join(casa, ".organizacion-agentica"), { recursive: true });
writeFileSync(join(casa, ".organizacion-agentica", "espacios.json"), JSON.stringify({}));

export const entorno = { USERPROFILE: casa, OA_PROYECTOS: "" };
export const limpiar = () => borrarCarpeta(casa, { reintentos: 5, espera: 300 });

export const tuberiaFalsa = {
	modelo: "falsa-alfa",
	guion: [
		{ modelo: "falsa-alfa", herramienta: { nombre: "anotar_decision", argumentos: { pregunta: "¿El informe va en tabla o en lista?", opciones: [{ etiqueta: "Tabla (recomendada)", detalle: "se lee de un vistazo" }, { etiqueta: "Lista" }], bloquea: "el formato del informe" } } },
		{ modelo: "falsa-alfa", texto: "Sigo con los cálculos, que no dependen de eso." },
		{ modelo: "falsa-alfa", texto: "Listo: el informe va en lista." },
		{ modelo: "falsa-alfa", herramienta: { nombre: "anotar_decision", argumentos: { pregunta: "¿Lo mando por correo?", opciones: [{ etiqueta: "Sí" }, { etiqueta: "No" }] } } },
		{ modelo: "falsa-alfa", texto: "Mientras, reviso las cifras." },
		{ modelo: "falsa-alfa", texto: "Recibido: no lo mando." },
	],
};

let carpeta;
export const preparar = ({ repositorio }) => {
	const p = repositorio({ "README.md": "# Informe\n" }, "mi-informe");
	carpeta = p.dir;
	return p;
};

const enCola = () => {
	const c = join(carpeta, ".propositos", "_decisiones");
	try {
		return readdirSync(c).filter((a) => a.endsWith(".json")).map((a) => JSON.parse(readFileSync(join(c, a), "utf8")));
	} catch {
		return [];
	}
};

export async function correr(e, { comprobar, tuberia }) {
	await e.esperarTexto("Sin proyecto", 15000);
	await e.clicEn("Sin proyecto");
	await e.esperarTexto("Crear proyecto", 8000);
	await e.clicEn("Crear proyecto");
	await e.esperarTexto("¿Para qué vas a usar esta carpeta?", 8000);
	await e.clicEn("Monolítico · un solo trabajo");
	await e.esperarTexto("mi-informe · sin", 20000);
	await e.tecla("\x7f".repeat(200), 800);
	await e.escribir("Arma el informe del mes");
	await e.tecla("enter", 500);
	await e.esperarTexto("Sigo con los cálculos", 60000);
	e.capturar("1-anotada");
	comprobar("El aviso dice dónde responderla", e.contiene("PROYECTOS → Te necesitan", "chat"));
	const [d] = enCola();
	comprobar("La decisión queda en la cola del proyecto, sin respuesta", !!d && d.pregunta === "¿El informe va en tabla o en lista?" && d.respuesta === undefined, JSON.stringify(d));
	comprobar("El agente siguió sin esperar la respuesta", tuberia.pedidos.length === 2);

	await e.clicEn("PROYECTOS ●");
	await e.esperarTexto("TE NECESITAN", 8000);
	await e.esperarTexto("El informe va en tabla", 8000);
	e.capturar("2-en-el-panel");
	comprobar("PROYECTOS → Te necesitan muestra la pregunta con el clic para responder", e.contiene("¿El informe va en tabla", "panel") && e.contiene("responder", "panel"));
	await e.clicEn("MEMORIA");
	await e.esperarTexto("LO QUE RECUERDA", 8000);
	comprobar("MEMORIA ya no tiene la sección DECISIONES", !e.contiene("DECISIONES", "panel"));
	await e.clicEn("PROYECTOS ●");
	await e.esperarTexto("El informe va en tabla", 8000);
	await e.clicEn("El informe va en tabla", { desdeFila: e.ubicar("TE NECESITAN")?.fila ?? 1 });
	await e.esperarTexto("Decisión pendiente", 8000);
	e.capturar("3-responder");
	comprobar("Al responder se ven las opciones y lo que espera la respuesta", e.contiene("Tabla (recomendada)") && e.contiene("Espera esta respuesta: el formato del informe"));
	await e.clicEn("Lista");
	await e.esperarTexto("Listo: el informe va en lista.", 60000);
	e.capturar("4-respondida");
	const [r] = enCola();
	comprobar("La respuesta queda guardada y entregada", r?.respuesta === "Lista" && !!r.entregada, JSON.stringify(r));
	const ultimo = (tuberia.pedidos.at(-1)?.mensajes ?? []).filter((m) => m.role === "user").map((m) => (typeof m.content === "string" ? m.content : JSON.stringify(m.content))).at(-1) ?? "";
	comprobar("La respuesta le llegó al agente como mensaje", ultimo.includes("«¿El informe va en tabla o en lista?»: Lista"), ultimo);
	await e.esperarQueSeVaya("El informe va en tabla", 8000).catch(() => {});
	comprobar("Te necesitan ya no muestra la decisión respondida", !e.contiene("El informe va en tabla", "panel") && !e.contiene("TE NECESITAN", "panel"));

	await e.escribir("¿Y el envío?");
	await e.tecla("enter", 500);
	await e.esperarTexto("Mientras, reviso las cifras.", 60000);
	const otra = enCola().find((x) => x.pregunta === "¿Lo mando por correo?");
	comprobar("La segunda decisión queda en la cola", !!otra && otra.respuesta === undefined);
	const archivo = join(carpeta, ".propositos", "_decisiones", `${otra.id}.json`);
	writeFileSync(archivo, JSON.stringify({ ...otra, respuesta: "No", respondida: new Date().toISOString() }));
	await e.esperarTexto("Recibido: no lo mando.", 30000);
	e.capturar("5-desde-otra-pestana");
	const despues = enCola().find((x) => x.id === otra.id);
	comprobar("La respuesta dada desde otra pestaña llega sola y queda entregada", !!despues?.entregada);
}
