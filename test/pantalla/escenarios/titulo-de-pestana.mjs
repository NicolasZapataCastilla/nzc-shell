import { mkdtempSync, readdirSync, readFileSync } from "node:fs";
import { borrarCarpeta } from "../../borrar-carpeta.mjs";
import { tmpdir } from "node:os";
import { join } from "node:path";

export const descripcion = "Una conversación nueva: antes del primer mensaje la pestaña lleva la carpeta; al enviar el primer mensaje, ese mensaje; al nombrarla con un clic en el nombre de la cabecera, el nombre puesto.";

const casa = mkdtempSync(join(tmpdir(), "nzc-titulo-"));
export const entorno = { USERPROFILE: casa, OA_PROYECTOS: "" };

export const limpiar = () => borrarCarpeta(casa, { reintentos: 5, espera: 300 });

export const tuberiaFalsa = { modelo: "falsa-alfa", guion: [{ texto: "Listo, revisé el menú." }] };

export const preparar = ({ repositorio }) => repositorio({ "notas.md": "notas\n" });

function registro() {
	const carpeta = join(casa, ".organizacion-agentica", "sesiones");
	const fichas = readdirSync(carpeta).filter((n) => n.endsWith(".json"));
	return fichas.length ? JSON.parse(readFileSync(join(carpeta, fichas[0]), "utf8")) : {};
}

async function esperar(condicion, ms) {
	const fin = Date.now() + ms;
	while (Date.now() < fin) {
		try {
			if (condicion()) return true;
		} catch {
		}
		await new Promise((r) => setTimeout(r, 250));
	}
	return false;
}

export async function correr(e, { comprobar }) {
	await e.esperarTexto("falsa-alfa", 15000);
	comprobar("Antes del primer mensaje no hay nombre: la pestaña lleva la carpeta", !registro().conversacion, JSON.stringify(registro()));

	await e.escribir("Revisar el menú de ajustes");
	await e.tecla("enter", 2500);
	await e.esperarTexto("revisé el menú", 20000);
	const conPrimero = await esperar(() => registro().conversacion === "Revisar el menú de ajustes", 5000);
	comprobar("Con el primer mensaje, la pestaña lleva ese mensaje", conPrimero, JSON.stringify(registro()));
	e.capturar("primer-mensaje");

	await e.clicEn("Revisar el menú de ajustes", { pausa: 1500 });
	await e.esperarTexto("Nombre de esta conversación", 8000);
	e.capturar("clic-en-el-nombre");
	comprobar("Clic en el nombre de la cabecera abre la ventana para cambiarlo", e.pantalla().includes("Nombre de esta conversación"));
	await e.escribir("Ajustes del menú");
	await e.tecla("enter", 2500);
	const conNombre = await esperar(() => registro().conversacion === "Ajustes del menú", 8000);
	comprobar("Al nombrarla, la pestaña lleva el nombre puesto", conNombre, JSON.stringify(registro()));
	e.capturar("nombrada");
	comprobar("La cabecera del chat muestra el mismo nombre", e.pantalla().includes("Ajustes del menú"));
}
