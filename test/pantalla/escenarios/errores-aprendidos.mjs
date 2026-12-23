import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { borrarCarpeta } from "../../borrar-carpeta.mjs";
import { pausa } from "./manual-monolitico.mjs";

export const descripcion = "Errores aprendidos: la IA anota sola un error que ya había pasado, y al terminar pregunta si se vuelve una skill o un hook; con un clic la escribe, queda resuelto y la siguiente sesión carga la skill; en 🧩 Skills y hooks aparece usada, se mejora guardando la versión anterior, se vuelve a ella, se apaga y se quita a la Papelera.";

const casa = mkdtempSync(join(tmpdir(), "nzc-aprendido-"));
mkdirSync(join(casa, ".organizacion-agentica"), { recursive: true });
writeFileSync(join(casa, ".organizacion-agentica", "espacios.json"), JSON.stringify({}));
export const entorno = { USERPROFILE: casa, OA_PROYECTOS: "" };
export const limpiar = () => borrarCarpeta(casa, { reintentos: 5, espera: 300 });

const ERROR = { tema: "botón fuera de la vista", fallo: "El botón Guardar quedó debajo de la pantalla", causa: "No se miró en una laptop", mejor: "Mirar la pantalla a 1366x650 con datos reales" };
const SKILL = "---\nname: revisar-pantallas\ndescription: Deja una pantalla lista para usarse. Use when se crea o cambia una pantalla.\n---\n\n# Revisar pantallas\n\n1. Mirar a 1366x650.\n";
const textoDe = (m) => (typeof m?.content === "string" ? m.content : JSON.stringify(m?.content ?? ""));
let ruta = "";
let id = "";

export const responder = (mensajes) => {
	const i = mensajes.findLastIndex((m) => m.role === "user");
	const ultimo = textoDe(mensajes[i]);
	const hechas = mensajes.slice(i + 1).flatMap((m) => (m.role === "assistant" ? (m.tool_calls ?? []).map((t) => t.function?.name) : []));
	if (ultimo.includes("no se ve el botón")) return hechas.includes("aprendido") ? { texto: "Corregido: el botón ya se ve." } : { herramienta: { nombre: "aprendido", argumentos: { accion: "anotar", ...ERROR, tema: "Botón fuera de vista" } } };
	if (ultimo.includes("Crea una skill con la skill crear-skill")) {
		if (!hechas.includes("write")) return { herramienta: { nombre: "write", argumentos: { path: ruta, content: SKILL } } };
		if (!hechas.includes("aprendido")) return { herramienta: { nombre: "aprendido", argumentos: { accion: "resuelto", id, skill: "revisar-pantallas" } } };
		return { texto: "Skill guardada." };
	}
	if (ultimo.includes("Revisa la pantalla nueva")) return hechas.includes("read") ? { texto: "Pantalla revisada." } : { herramienta: { nombre: "read", argumentos: { path: ruta } } };
	if (ultimo.includes("Mejora la skill")) return hechas.includes("edit") ? { texto: "Skill mejorada." } : { herramienta: { nombre: "edit", argumentos: { path: ruta, edits: [{ oldText: "1366x650", newText: "1366x650 y en un teléfono" }] } } };
	return { texto: ultimo.includes("Hola") ? "Aquí sigo." : "Listo." };
};
export const tuberiaFalsa = { modelo: "falsa-alfa", guion: Array.from({ length: 40 }, () => ({ segun: responder })) };

let carpeta;
export const preparar = ({ repositorio }) => {
	const p = repositorio({ "README.md": "# Tienda\n" }, "mi-tienda");
	carpeta = p.dir;
	return p;
};
const guardados = () => {
	const c = join(carpeta, ".propositos", "_aprendido");
	return existsSync(c) ? readdirSync(c).filter((a) => a.endsWith(".json")).map((a) => JSON.parse(readFileSync(join(c, a), "utf8"))) : [];
};
const instrucciones = (tuberia) => textoDe(tuberia.pedidos.map((p) => p.mensajes?.find((m) => m.role === "system")).findLast((m) => textoDe(m).includes("<learning>")));

export async function correr(e, { comprobar, tuberia }) {
	const cuantasRecargas = () => e.zona("chat").split("Reloaded").length;
	const recargar = async (como) => {
		const antes = cuantasRecargas();
		await como();
		for (let n = 0; n < 40 && cuantasRecargas() <= antes; n++) await pausa(500);
		await pausa(1500);
	};
	const mandar = async (t) => {
		await e.escribir(t);
		await e.tecla("enter", 500);
	};
	const abrirSkill = async () => {
		await mandar("/skills");
		await e.esperarTexto("Skills y hooks", 8000);
		await e.clicEn("revisar-pantallas", { desdeFila: e.ubicar("Las tuyas y las de este proyecto").fila });
		await e.esperarTexto("Leerla", 8000);
	};
	ruta = join(e.agente, "skills", "revisar-pantallas", "SKILL.md");
	await e.esperarTexto("Sin proyecto", 15000);
	await e.clicEn("Sin proyecto");
	await e.esperarTexto("Crear proyecto", 8000);
	await e.clicEn("Crear proyecto");
	await e.esperarTexto("¿Para qué vas a usar esta carpeta?", 8000);
	await e.clicEn("Monolítico · un solo trabajo");
	await e.esperarTexto("mi-tienda · sin", 20000);
	await e.esperarTexto("Lee este proyecto una vez", 10000);
	await e.tecla("\x7f".repeat(200), 800);

	const c = join(carpeta, ".propositos", "_aprendido");
	mkdirSync(c, { recursive: true });
	id = "20261201-100000-abcd";
	writeFileSync(join(c, `${id}.json`), JSON.stringify({ id, ...ERROR, veces: [{ fecha: "2026-12-01T15:00:00.000Z", sesion: "otra" }], estado: "abierto" }));
	await recargar(() => mandar("/reload"));
	await e.clicEn("MEMORIA");
	await e.esperarTexto("ERRORES APRENDIDOS", 8000);
	e.capturar("1-en-memoria");
	comprobar("MEMORIA muestra el error anotado", e.contiene("botón fuera de la", "panel"));

	await mandar("Otra vez no se ve el botón");
	await e.esperarTexto("Un error que se repite", 60000);
	e.capturar("2-propone");
	comprobar("La IA lo recibe al empezar, como dato", instrucciones(tuberia).includes("<learned>") && instrucciones(tuberia).includes("Mirar la pantalla a 1366x650"));
	comprobar("Se suma al mismo error, no crea otro", guardados().length === 1 && guardados()[0].veces.length === 2);
	comprobar("Pregunta después de terminar el pedido, con «Ahora no» marcado", e.contiene("Corregido: el botón ya se ve.") && e.contiene("★ Ahora no"));
	await e.clicEn("Volverlo una skill");
	await e.esperarTexto("Skill guardada.", 60000);
	e.capturar("3-guardada");
	comprobar("La skill queda en la carpeta de la persona y el error, resuelto", existsSync(ruta) && guardados()[0].estado === "resuelto" && guardados()[0].pasoA === "revisar-pantallas");

	await recargar(() => mandar("/reload"));
	await mandar("Revisa la pantalla nueva");
	await e.esperarTexto("Pantalla revisada.", 60000);
	comprobar("Recargada, la skill le llega a la IA y el error resuelto ya no", instrucciones(tuberia).includes("Deja una pantalla lista para usarse") && !instrucciones(tuberia).includes(ERROR.mejor));
	await e.clicEn("MAIN");
	await e.esperarTexto("Skills y hooks", 10000);
	e.capturar("4-main");
	comprobar("INTEGRACIONES la cuenta", e.contiene("Skills y hooks | 1 skill", "panel"));

	await abrirSkill();
	e.capturar("5-menu");
	await e.clicEn("Mejorarla");
	await e.esperarTexto("¿Qué quieres mejorar", 8000);
	await e.escribir("que mire también el teléfono");
	await e.tecla("enter", 500);
	await e.esperarTexto("Skill mejorada.", 60000);
	const anterior = join(e.agente, "skills", "revisar-pantallas", "SKILL.anterior.md");
	comprobar("Mejorarla guarda la versión anterior", readFileSync(ruta, "utf8").includes("teléfono") && existsSync(anterior) && !readFileSync(anterior, "utf8").includes("teléfono"));

	await abrirSkill();
	e.capturar("6-con-version-anterior");
	comprobar("El menú dice que se usó", JSON.parse(readFileSync(join(e.agente, "skills-usos.json"), "utf8"))["revisar-pantallas"].usos >= 1);
	await e.clicEn("Volver a la versión anterior");
	await e.esperarTexto("Recargar ahora", 8000);
	await e.clicEn("Después");
	comprobar("Volver recupera la de antes", !readFileSync(ruta, "utf8").includes("teléfono"));

	await abrirSkill();
	await e.clicEn("Apagar");
	await e.esperarTexto("quedó apagada", 8000);
	e.capturar("7-apagada");
	await recargar(() => e.clicEn("Recargar ahora"));
	await mandar("Hola");
	await e.esperarTexto("Aquí sigo.", 60000);
	comprobar("Apagada, la IA ya no la recibe", !existsSync(ruta) && !instrucciones(tuberia).includes("Deja una pantalla lista para usarse"));

	await abrirSkill();
	await e.clicEn("Quitar");
	await e.esperarTexto("va a la Papelera", 8000).catch(() => {});
	e.capturar("8-quitar");
	await e.clicEn("Quitar", { desdeFila: e.ubicar("Papelera de Windows").fila });
	await e.esperarTexto("está en la Papelera", 20000);
	comprobar("Quitarla la manda a la Papelera", !existsSync(join(e.agente, "skills", "revisar-pantallas")));
}
