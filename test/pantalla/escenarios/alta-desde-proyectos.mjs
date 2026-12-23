import { existsSync, mkdirSync, mkdtempSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { borrarCarpeta } from "../../borrar-carpeta.mjs";

export const descripcion = "Desde la carpeta de proyectos: el aviso invita a elegir o crear un proyecto (sin ofrecer Git ahí), y ＋ Crear proyecto pregunta si va a ser Monolítico o Modular; Monolítico pide el nombre, avisa si ya existe, crea su carpeta en Proyectos\\Monolítico y la pestaña pasa a ella; Modular pide el nombre y su primera parte, y nace en Proyectos\\Modular.";

const casa = mkdtempSync(join(tmpdir(), "nzc-desde-proyectos-"));
const espacio = join(casa, "Proyectos");
mkdirSync(join(espacio, "Monolítico", "Ocupado"), { recursive: true });
mkdirSync(join(espacio, "Modular"), { recursive: true });
mkdirSync(join(casa, ".organizacion-agentica"), { recursive: true });
writeFileSync(join(casa, ".organizacion-agentica", "espacios.json"), JSON.stringify({ proyectos: [espacio] }));

export const entorno = { USERPROFILE: casa, OA_PROYECTOS: "" };

export const limpiar = () => borrarCarpeta(casa, { reintentos: 5, espera: 300 });

export const preparar = () => ({ dir: espacio });

export async function correr(e, { comprobar, abrirOtra }) {
	await e.esperarTexto("Estás en tu carpeta de proyectos", 20000);
	e.capturar("1-carpeta-de-proyectos");
	comprobar("No manda a activar Git en la carpeta de proyectos", !e.pantalla().includes("actívalo en la pestaña GIT"));
	await e.clicEn("Sin proyecto (clic");
	await e.esperarTexto("Crear proyecto", 8000);
	await e.clicEn("Crear proyecto");
	await e.esperarTexto("¿Cómo va a ser el proyecto?", 8000);
	e.capturar("2-monolitico-o-modular");
	comprobar("Ofrece los dos caminos, con Monolítico marcado", e.contiene("★ Monolítico · un solo trabajo", "chat") && e.contiene("Modular · con partes que se unen", "chat"));
	await e.clicEn("Monolítico · un solo trabajo");
	await e.esperarTexto("Proyecto nuevo: nombre", 8000);
	await e.escribir("Ocupado");
	await e.tecla("enter", 800);
	await e.esperarTexto('Ya hay un proyecto "Ocupado"', 8000);
	await e.escribir("Club de lectura");
	await e.tecla("enter", 800);
	await e.esperarTexto("👤 Club de lectura", 20000);
	e.capturar("3-proyecto-creado");
	const carpeta = join(espacio, "Monolítico", "Club de lectura");
	comprobar("La carpeta nació en Proyectos\\Monolítico, con su Git y su 0_Memoria", existsSync(join(carpeta, ".git")) && existsSync(join(carpeta, "0_Memoria", ".git")));
	comprobar("La pestaña trabaja en el proyecto nuevo", e.contiene("Club de lectura", "panel"));

	const otra = await abrirOtra(espacio);
	await otra.esperarTexto("Estás en tu carpeta de proyectos", 20000);
	await otra.clicEn("Sin proyecto (clic");
	await otra.esperarTexto("Crear proyecto", 8000);
	await otra.clicEn("Crear proyecto");
	await otra.esperarTexto("¿Cómo va a ser el proyecto?", 8000);
	await otra.clicEn("Modular · con partes que se unen");
	await otra.esperarTexto("Proyecto nuevo: nombre", 8000);
	await otra.escribir("Tienda");
	await otra.tecla("enter", 800);
	await otra.esperarTexto("Nombre de la parte", 8000);
	await otra.escribir("Página web");
	await otra.tecla("enter", 800);
	await otra.esperarTexto('La parte se llamará "Página web"', 8000);
	await otra.clicEn("Sí, crearla");
	await otra.esperarTexto("Tienda › Página web", 20000);
	otra.capturar("4-modular-creado");
	const tienda = readdirSync(join(espacio, "Modular")).find((n) => /^\d\d_\d\d_N\d\d Tienda$/.test(n)) ?? "-";
	comprobar("El Modular nació en Proyectos\\Modular con su código, su memoria y su primera parte", existsSync(join(espacio, "Modular", tienda, "0_Memoria", ".git")) && existsSync(join(espacio, "Modular", tienda, "Página web", ".git")));
	await otra.cerrar();
}
