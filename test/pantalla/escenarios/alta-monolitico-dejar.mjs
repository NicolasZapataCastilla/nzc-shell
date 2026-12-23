import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { borrarCarpeta } from "../../borrar-carpeta.mjs";
import { tmpdir } from "node:os";
import { join } from "node:path";

export const descripcion = "Monolítico · un solo trabajo → Dejarla donde está: el proyecto nace en la carpeta abierta, como antes, y nada se copia a Proyectos\\Monolítico.";

const casa = mkdtempSync(join(tmpdir(), "nzc-monolitico-"));
const espacio = join(casa, "Proyectos");
mkdirSync(join(espacio, "Monolítico"), { recursive: true });
mkdirSync(join(casa, ".organizacion-agentica"), { recursive: true });
writeFileSync(join(casa, ".organizacion-agentica", "espacios.json"), JSON.stringify({ proyectos: [espacio] }));

export const entorno = { USERPROFILE: casa, OA_PROYECTOS: "", OA_PAPELERA_DE_PRUEBA: "1" };

export const limpiar = () => borrarCarpeta(casa, { reintentos: 5, espera: 300 });

export const preparar = ({ repositorio }) => repositorio({ "notas.md": "invitados: 30\n" }, "Evento");

export async function correr(e, { comprobar, preparado }) {
	await e.esperarTexto("Sin proyecto", 15000);
	await e.clicEn("Sin proyecto");
	await e.esperarTexto("Crear proyecto", 8000);
	await e.clicEn("Crear proyecto");
	await e.esperarTexto("¿Para qué vas a usar esta carpeta?", 8000);
	await e.clicEn("Monolítico · un solo trabajo");
	await e.esperarTexto("¿La mueves a Monolítico?", 8000);
	await e.clicEn("Dejarla donde está");
	await e.esperarTexto("Evento · sin", 20000);
	await e.esperarTexto("es tu proyecto", 8000).catch(() => {});
	e.capturar("1-se-queda");
	let ficha = {};
	try {
		ficha = JSON.parse(readFileSync(join(preparado.dir, "proyecto.json"), "utf8"));
	} catch {
	}
	comprobar("El proyecto nace en la carpeta abierta", ficha.modo === "unico" && existsSync(join(preparado.dir, "0_Memoria", ".git")), JSON.stringify(ficha));
	comprobar("Nada se copia a Monolítico", readdirSync(join(espacio, "Monolítico")).length === 0);
	comprobar("El aviso es el de siempre, sin hablar de la Papelera", e.contiene('"Evento" es tu proyecto', "chat") && !e.contiene("Papelera", "chat"));
}
