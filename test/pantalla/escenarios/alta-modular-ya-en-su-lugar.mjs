import { existsSync, mkdirSync, mkdtempSync, readdirSync, writeFileSync } from "node:fs";
import { borrarCarpeta } from "../../borrar-carpeta.mjs";
import { tmpdir } from "node:os";
import { join } from "node:path";

export const descripcion = "Crear un proyecto Modular desde una carpeta con archivos que ya está dentro de Proyectos\\Modular: no pregunta si la mueve, pide el nombre y la primera parte, y sus archivos quedan en ella.";

const casa = mkdtempSync(join(tmpdir(), "nzc-en-su-lugar-"));
const espacio = join(casa, "Proyectos");
const carpeta = join(espacio, "Modular", "Tienda");
export const entorno = { USERPROFILE: casa, OA_PROYECTOS: "", OA_PAPELERA_DE_PRUEBA: "1" };
export const limpiar = () => borrarCarpeta(casa, { reintentos: 5, espera: 300 });

export function preparar() {
	mkdirSync(carpeta, { recursive: true });
	mkdirSync(join(casa, ".organizacion-agentica"), { recursive: true });
	writeFileSync(join(casa, ".organizacion-agentica", "espacios.json"), JSON.stringify({ proyectos: [espacio] }));
	writeFileSync(join(carpeta, "precios.md"), "arroz 4.50\n");
	return { dir: carpeta };
}

export async function correr(e, { comprobar }) {
	await e.esperarTexto("Sin proyecto", 15000);
	await e.clicEn("Sin proyecto");
	await e.esperarTexto("Crear proyecto", 8000);
	await e.clicEn("Crear proyecto");
	await e.esperarTexto("¿Para qué vas a usar esta carpeta?", 8000);
	await e.clicEn("Modular · con partes que se unen");
	await e.esperarTexto("Proyecto nuevo: nombre", 8000);
	e.capturar("1-sin-preguntar");
	comprobar("No pregunta si la mueve", !e.contiene("¿La mueves a Modular?", "chat"));
	await e.escribir("Tienda de Ana");
	await e.tecla("enter", 800);
	await e.esperarTexto("¿Cómo se llama lo que ya tienes?", 8000);
	await e.escribir("Ventas");
	await e.tecla("enter", 800);
	await e.esperarTexto("no se cambia después", 8000);
	await e.clicEn("Sí, crearla");
	await e.esperarTexto("es tu proyecto, en", 30000);
	const nuevo = readdirSync(join(espacio, "Modular")).find((n) => /^\d\d_\d\d_N01 Tienda de Ana$/.test(n));
	comprobar("El proyecto queda en Modular con sus archivos en la primera parte", Boolean(nuevo) && existsSync(join(espacio, "Modular", nuevo, "Ventas", "precios.md")), String(nuevo));
}
