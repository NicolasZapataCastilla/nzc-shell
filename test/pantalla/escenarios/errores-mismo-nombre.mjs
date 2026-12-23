import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { borrarCarpeta } from "../../borrar-carpeta.mjs";
import { pausa } from "./manual-monolitico.mjs";

export const descripcion = "Errores aprendidos con una skill y un hook que se llaman igual: al repetirse el error, la ventana muestra los dos y se mejora el que la persona elige; un nombre que no existe no queda escrito.";

const casa = mkdtempSync(join(tmpdir(), "nzc-mismo-nombre-"));
mkdirSync(join(casa, ".organizacion-agentica"), { recursive: true });
writeFileSync(join(casa, ".organizacion-agentica", "espacios.json"), JSON.stringify({}));
export const entorno = { USERPROFILE: casa, OA_PROYECTOS: "" };
export const limpiar = () => borrarCarpeta(casa, { reintentos: 5, espera: 300 });

const NOMBRE = "revisar-precios";
const DICHO = "Rosita2024";
const ERROR = { tema: "precio sin impuesto", fallo: "El total salió sin impuesto", causa: "No se preguntó", mejor: "Preguntar si el precio incluye el impuesto" };
const textoDe = (m) => (typeof m?.content === "string" ? m.content : JSON.stringify(m?.content ?? ""));

export const responder = (mensajes) => {
	const i = mensajes.findLastIndex((m) => m.role === "user");
	const ultimo = textoDe(mensajes[i]);
	const hechas = mensajes.slice(i + 1).flatMap((m) => (m.role === "assistant" ? (m.tool_calls ?? []).map((t) => t.function?.name) : []));
	if (ultimo.includes("salió sin impuesto otra vez")) return hechas.includes("aprendido") ? { texto: "Corregido: ya suma el impuesto." } : { herramienta: { nombre: "aprendido", argumentos: { accion: "anotar", ...ERROR, skill: NOMBRE } } };
	if (ultimo.includes("la fecha está mal")) return hechas.includes("aprendido") ? { texto: "Fecha corregida." } : { herramienta: { nombre: "aprendido", argumentos: { accion: "anotar", tema: "fecha al revés", fallo: "Se puso el mes antes del día", causa: "Se usó el orden de otro país", mejor: "Escribir primero el día", skill: DICHO } } };
	if (ultimo.includes("Mejora el hook")) return { texto: "Mejoro el hook." };
	if (ultimo.includes("Mejora la skill")) return { texto: "Mejoro la skill." };
	return { texto: "Listo." };
};
export const tuberiaFalsa = { modelo: "falsa-alfa", guion: Array.from({ length: 20 }, () => ({ segun: responder })) };

let carpeta;
export const preparar = ({ repositorio }) => {
	const p = repositorio({ "README.md": "# Tienda\n" }, "mi-tienda");
	carpeta = p.dir;
	return p;
};

export async function correr(e, { comprobar }) {
	const c = join(carpeta, ".propositos", "_aprendido");
	const guardados = () => (existsSync(c) ? readdirSync(c).filter((a) => a.endsWith(".json")).map((a) => JSON.parse(readFileSync(join(c, a), "utf8"))) : []);
	const mandar = async (t) => {
		await e.escribir(t);
		await e.tecla("enter", 500);
	};
	await e.esperarTexto("Sin proyecto", 15000);
	await e.clicEn("Sin proyecto");
	await e.esperarTexto("Crear proyecto", 8000);
	await e.clicEn("Crear proyecto");
	await e.esperarTexto("¿Para qué vas a usar esta carpeta?", 8000);
	await e.clicEn("Monolítico · un solo trabajo");
	await e.esperarTexto("mi-tienda · sin", 20000);
	await e.esperarTexto("Lee este proyecto una vez", 10000);
	await e.tecla("\x7f".repeat(200), 800);

	mkdirSync(join(e.agente, "skills", NOMBRE), { recursive: true });
	writeFileSync(join(e.agente, "skills", NOMBRE, "SKILL.md"), `---\nname: ${NOMBRE}\ndescription: Revisa los precios de una hoja. Use when hay precios.\n---\n\n1. Sumar el impuesto.\n`);
	mkdirSync(join(e.agente, "extensions"), { recursive: true });
	writeFileSync(join(e.agente, "extensions", `${NOMBRE}.ts`), "/** Avisa si falta el impuesto. Evento: tool_call. */\nexport default () => {};\n");
	mkdirSync(c, { recursive: true });
	const id = "20261201-100000-abcd";
	writeFileSync(join(c, `${id}.json`), JSON.stringify({ id, ...ERROR, veces: [{ fecha: "2026-12-01T15:00:00.000Z", sesion: "otra" }], estado: "abierto" }));

	await mandar("Ojo, la fecha está mal");
	await e.esperarTexto("Fecha corregida.", 60000);
	comprobar("Un nombre de skill que no existe no se escribe, y el error igual se anota", guardados().length === 2 && !JSON.stringify(guardados()).includes(DICHO));

	await mandar("El total salió sin impuesto otra vez");
	await e.esperarTexto("Un error que se repite", 60000);
	await pausa(500);
	e.capturar("1-los-dos");
	comprobar("La ventana ofrece mejorar la skill y mejorar el hook", e.contiene(`Mejorar la skill ${NOMBRE}`) && e.contiene(`Mejorar el hook ${NOMBRE}`));
	comprobar("El nombre conocido queda en la nota", guardados().length === 2 && guardados().find((a) => a.id === id)?.skill === NOMBRE);
	await e.clicEn(`Mejorar la skill ${NOMBRE}`);
	await e.esperarTexto("Mejoro la skill.", 60000);
	e.capturar("2-la-elegida");
	comprobar("Se pide mejorar la skill, que es la elegida", !e.contiene("Mejoro el hook."));
}
