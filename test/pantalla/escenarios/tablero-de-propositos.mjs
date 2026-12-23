import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { borrarCarpeta } from "../../borrar-carpeta.mjs";
import { hostname, tmpdir } from "node:os";
import { join } from "node:path";

export const descripcion = "Tablero de propósitos: el agente toma «Caja» y queda asignado a su sesión (también en su espejo de Git); no toma «Precios», en proceso con otro equipo, y dice quién lo tiene; «Ver todo el proyecto» muestra las cuatro columnas con el asignado.";

const casa = mkdtempSync(join(tmpdir(), "nzc-tablero-"));
mkdirSync(join(casa, ".organizacion-agentica"), { recursive: true });
writeFileSync(join(casa, ".organizacion-agentica", "espacios.json"), JSON.stringify({}));

export const entorno = { USERPROFILE: casa, OA_PROYECTOS: "" };
export const abrir = { columnas: 260 };
export const limpiar = () => borrarCarpeta(casa, { reintentos: 5, espera: 300 });

export const tuberiaFalsa = {
	modelo: "falsa-alfa",
	guion: [
		{ modelo: "falsa-alfa", herramienta: { nombre: "proyectos", argumentos: { accion: "asociar", proyecto: "mi-caja", proposito: "Caja", crear: true } } },
		{ modelo: "falsa-alfa", texto: "Tomé Caja." },
		{ modelo: "falsa-alfa", herramienta: { nombre: "proyectos", argumentos: { accion: "asociar", proyecto: "mi-caja", proposito: "Precios" } } },
		{ modelo: "falsa-alfa", texto: "Precios lo tiene otra persona: no lo toco." },
	],
};

let carpeta;
export const preparar = ({ repositorio }) => {
	const p = repositorio({ "README.md": "# Caja\n" }, "mi-caja");
	carpeta = p.dir;
	return p;
};

const resultados = (tuberia) => tuberia.pedidos.flatMap((p) => p.mensajes.filter((m) => m.role === "tool").map((m) => (typeof m.content === "string" ? m.content : JSON.stringify(m.content))));

export async function correr(e, { comprobar, tuberia }) {
	await e.esperarTexto("Sin proyecto", 15000);
	await e.clicEn("Sin proyecto");
	await e.esperarTexto("Crear proyecto", 8000);
	await e.clicEn("Crear proyecto");
	await e.esperarTexto("¿Para qué vas a usar esta carpeta?", 8000);
	await e.clicEn("Monolítico · un solo trabajo");
	await e.esperarTexto("mi-caja · sin", 20000);
	await e.tecla("\x7f".repeat(200), 800);
	const precios = join(carpeta, ".propositos", "precios");
	mkdirSync(precios, { recursive: true });
	writeFileSync(join(precios, "proposito.json"), JSON.stringify({ nombre: "Precios", estado: "en_proceso", creado: 1, actualizado: 1, historial: [], asignado: { quien: "Rosa · sesión 1", equipo: "PC-ROSA", pid: 1, desde: 1 } }));
	await e.escribir("Toma la caja");
	await e.tecla("enter", 500);
	await e.esperarTexto("Tomé Caja.", 60000);
	const caja = JSON.parse(readFileSync(join(carpeta, ".propositos", "caja", "proposito.json"), "utf8"));
	comprobar("Caja queda en proceso y asignada a esta sesión de este equipo", caja.estado === "en_proceso" && caja.asignado?.equipo === hostname() && /sesión/.test(caja.asignado?.quien ?? ""), JSON.stringify(caja.asignado));
	const espejo = JSON.parse(readFileSync(join(carpeta, ".memoriam", "propositos", "caja", "proposito.json"), "utf8"));
	comprobar("El asignado viaja en el espejo de Git", espejo.asignado?.equipo === hostname(), JSON.stringify(espejo));

	await e.escribir("Toma también los precios");
	await e.tecla("enter", 500);
	await e.esperarTexto("no lo toco", 60000);
	const negado = resultados(tuberia).find((t) => t.includes("Do not take it"));
	comprobar("No toma Precios y dice quién lo tiene y en qué equipo", !!negado && negado.includes("Rosa · sesión 1 on PC-ROSA"), negado);
	comprobar("La sesión sigue con Caja", /👤 mi-caja · Caja/.test(e.pantalla()));

	await e.clicEn("👤 mi-caja · Caja");
	await e.esperarTexto("Ver todo el proyecto", 8000);
	await e.clicEn("Ver todo el proyecto");
	await e.esperarTexto("Por hacer", 8000);
	e.capturar("1-tablero");
	comprobar("El tablero tiene sus cuatro columnas", e.contiene("Por hacer (0)") && e.contiene("En proceso (2)") && e.contiene("Por unir (0)") && e.contiene("Culminado (0)"));
	comprobar("En proceso muestra a quién está asignado cada uno", e.contiene("Rosa · sesión 1 (PC-ROSA)") && e.contiene(`(${hostname()})`));
}
