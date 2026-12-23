import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { borrarCarpeta } from "../../borrar-carpeta.mjs";
import { tmpdir } from "node:os";
import { join } from "node:path";

export const descripcion = "Monolítico · un solo trabajo → Moverla, cuando en Proyectos\\Monolítico ya hay una carpeta con ese nombre: pide otro nombre (uno que no sirve o que también está ocupado muestra el aviso), la copia va con el nombre nuevo y la carpeta que ya estaba no se toca.";

const casa = mkdtempSync(join(tmpdir(), "nzc-monolitico-"));
const espacio = join(casa, "Proyectos");
const ocupada = join(espacio, "Monolítico", "Evento");
mkdirSync(ocupada, { recursive: true });
writeFileSync(join(ocupada, "de-otro.md"), "no tocar\n");
mkdirSync(join(casa, ".organizacion-agentica"), { recursive: true });
writeFileSync(join(casa, ".organizacion-agentica", "espacios.json"), JSON.stringify({ proyectos: [espacio] }));

export const entorno = { USERPROFILE: casa, OA_PROYECTOS: "", OA_PAPELERA_DE_PRUEBA: "1" };

export const limpiar = () => borrarCarpeta(casa, { reintentos: 5, espera: 300 });

export const preparar = ({ repositorio }) => repositorio({ "notas.md": "invitados: 30\n" }, "Evento");

export async function correr(e, { comprobar }) {
	await e.esperarTexto("Sin proyecto", 15000);
	await e.clicEn("Sin proyecto");
	await e.esperarTexto("Crear proyecto", 8000);
	await e.clicEn("Crear proyecto");
	await e.esperarTexto("¿Para qué vas a usar esta carpeta?", 8000);
	await e.clicEn("Monolítico · un solo trabajo");
	await e.esperarTexto("¿La mueves a Monolítico?", 8000);
	comprobar("La opción dice la carpeta corta, Proyectos\\Monolítico", e.contiene("★ Moverla a Proyectos\\Monolítico", "chat"));
	await e.clicEn("Moverla a");
	await e.esperarTexto("otro nombre para esta", 8000);
	e.capturar("1-otro-nombre");
	comprobar("Dice que el nombre está ocupado y pide otro", e.contiene('Ya hay una carpeta "Evento" en Monolítico', "chat"));
	await e.escribir("Evento");
	await e.tecla("enter", 800);
	await e.esperarTexto("también está ocupado", 5000).catch(() => {});
	comprobar("Un nombre que también está ocupado muestra el aviso", e.contiene("Ese nombre también está ocupado", "chat"));
	await e.escribir("Evento 2026");
	await e.tecla("enter", 800);
	await e.esperarTexto("Evento 2026 · sin", 20000);
	e.capturar("2-movida-con-otro-nombre");
	const destino = join(espacio, "Monolítico", "Evento 2026");
	comprobar("La copia va con el nombre nuevo y es el proyecto", readFileSync(join(destino, "notas.md"), "utf8") === "invitados: 30\n" && existsSync(join(destino, "proyecto.json")));
	comprobar("La carpeta que ya estaba no se toca", readFileSync(join(ocupada, "de-otro.md"), "utf8") === "no tocar\n" && !existsSync(join(ocupada, "proyecto.json")) && !existsSync(join(ocupada, "notas.md")));
}
