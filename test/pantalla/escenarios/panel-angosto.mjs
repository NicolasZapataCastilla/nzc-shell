import { execFileSync } from "node:child_process";
import { borrarCarpeta } from "../../borrar-carpeta.mjs";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

export const descripcion = "Panel angosto: con el panel arrastrado a 29 columnas, como en la captura de la persona, MEMORIA, GIT, ORQUESTACIÓN, UNIR, PROYECTOS y MAIN siguen el texto en la línea de abajo, como UNIR, sin cortar nada con «…»; el uso de una cuenta que no cabe junto a su nombre baja a su propia línea.";

const ANCHO = 29;
const raiz = mkdtempSync(join(tmpdir(), "nzc-panel-angosto-"));
const carpeta = join(raiz, "tienda-de-barrio");

export const diseno = { anchoExplorador: ANCHO };
export const abrir = { esperar: "ARCH" };
export const tuberiaFalsa = { otros: ["claude-bridge"] };
export const entorno = { OA_USO_SIMULADO: "96,40,30,72", USERPROFILE: join(raiz, "casa"), OA_PROYECTOS: "" };

export function preparar() {
	mkdirSync(carpeta, { recursive: true });
	mkdirSync(join(raiz, "casa", ".organizacion-agentica"), { recursive: true });
	writeFileSync(join(carpeta, "notas.md"), "notas\n");
	execFileSync("git", ["init", "-q", "-b", "main"], { cwd: carpeta });
	return { dir: carpeta, borrar: () => borrarCarpeta(raiz, { reintentos: 5, espera: 300 }) };
}

const panel = (e) => e.lineas().map((l) => [...l].slice(0, ANCHO).join(""));
const cortes = (e) => panel(e).filter((l) => l.includes("…"));

export async function correr(e, { comprobar }) {
	await e.esperarTexto("ARCH", 15000);
	const pestanas = [
		["MEM", "SOBRE TI", "1-memoria"],
		["GIT", "CAMBIOS", "2-git"],
		["ORQ", "PUESTOS", "3-orquestacion"],
		["UNIR", "", "4-unir"],
		["PROY", "", "5-proyectos"],
		["MAIN", "CUENTAS", "6-main"],
	];
	for (const [nombre, espera, captura] of pestanas) {
		await e.clicEn(nombre);
		if (espera) await e.esperarTexto(espera, 10000);
		await new Promise((r) => setTimeout(r, 800));
		e.capturar(captura);
		const cortadas = cortes(e);
		comprobar(`${nombre}: nada se corta con «…» en el panel`, cortadas.length === 0, cortadas.join(" | "));
	}
	const main = panel(e).join(" ").replace(/\s+/g, " ");
	comprobar("MAIN: el uso de Claude se lee entero, aunque no quepa junto a su nombre", main.includes("Claude") && main.includes("5h 96% · 7d 40%") && main.includes("(simulado)"));
	await e.clicEn("MEM");
	await e.esperarTexto("SOBRE TI", 10000);
	const texto = panel(e).join(" ").replace(/\s+/g, " ");
	comprobar("MEMORIA: el título de SOBRE TI se lee entero, en dos líneas", texto.includes("tuyo, igual en") && texto.includes("tus proyectos"));
}
