import { existsSync, mkdirSync, mkdtempSync, readdirSync, writeFileSync } from "node:fs";
import { borrarCarpeta } from "../../borrar-carpeta.mjs";
import { tmpdir } from "node:os";
import { join } from "node:path";

export const descripcion = "Clic en 👤 Sin proyecto → ＋ Crear proyecto → Modular · con partes que se unen → Empezar vacío: con dos espacios de proyectos se elige uno, se escribe el nombre, sin catálogo de perfiles el nombre de la primera parte se escribe (un nombre que no sirve muestra el aviso) y se confirma. Se crean en la carpeta Modular del espacio la carpeta con su código, 0_Memoria y la primera parte con su Git, y la pestaña pasa a esa parte.";

const casa = mkdtempSync(join(tmpdir(), "nzc-alta-"));
const espacioA = join(casa, "Proyectos");
const espacioB = join(casa, "Otros proyectos");
mkdirSync(join(casa, ".organizacion-agentica"), { recursive: true });
writeFileSync(join(casa, ".organizacion-agentica", "espacios.json"), JSON.stringify({ proyectos: [espacioA, espacioB] }));

export const entorno = { USERPROFILE: casa, OA_PROYECTOS: "" };

export const limpiar = () => borrarCarpeta(casa, { reintentos: 5, espera: 300 });

export const preparar = ({ repositorio }) => repositorio({ "notas.md": "notas\n" });

export async function correr(e, { comprobar }) {
	await e.esperarTexto("Sin proyecto", 15000);
	await e.clicEn("Sin proyecto");
	await e.esperarTexto("Crear proyecto", 8000);
	e.capturar("1-sin-proyectos");
	comprobar("Sin proyectos, el menú ofrece crear el primero", e.pantalla().includes("Todavía no hay proyectos"));
	await e.clicEn("Crear proyecto");
	await e.esperarTexto("¿Para qué vas a usar esta carpeta?", 8000);
	e.capturar("2-para-que");
	const p1 = e.pantalla();
	comprobar("Primero pregunta para qué es la carpeta, con los dos caminos", p1.includes("Monolítico · un solo trabajo") && p1.includes("Modular · con partes que se unen"));
	await e.clicEn("Modular · con partes que se unen");
	await e.esperarTexto("¿La mueves a Modular?", 8000);
	comprobar("Como la carpeta tiene archivos, ofrece moverla a Modular o empezar vacío", e.contiene("★ Moverla a Modular", "chat") && e.contiene("Empezar vacío y dejarla donde está", "chat"));
	await e.clicEn("Empezar vacío y dejarla donde está");
	await e.esperarTexto("¿En qué espacio va el proyecto?", 8000);
	e.capturar("2-elegir-espacio");
	const p2 = e.pantalla();
	comprobar("Con dos espacios pregunta en cuál va y ofrece sumar otro", p2.includes("Otros proyectos") && p2.includes("Agregar otro espacio de proyectos"));
	await e.clicEn("Otros proyectos");
	await e.esperarTexto("Proyecto nuevo: nombre", 8000);
	await e.escribir("Ejemplo de prueba");
	await e.tecla("enter", 800);
	await e.esperarTexto("Nombre de la parte", 8000);
	e.capturar("3-nombre-de-la-parte");
	comprobar("Pide el nombre de la parte, sin un nombre por defecto", e.contiene("Nombre de la parte (lo que se trabaja en ella)", "chat") && !e.pantalla().includes("1 Principal"));
	await e.escribir("a/b");
	await e.tecla("enter", 800);
	await e.esperarTexto("no sirve para una carpeta", 5000);
	e.capturar("4-parte-que-no-sirve");
	comprobar("Un nombre de parte con / muestra el aviso y vuelve a preguntar", e.pantalla().includes("no sirve para una carpeta"));
	await e.esperarTexto("Nombre de la parte", 8000);
	await e.escribir("Análisis");
	await e.tecla("enter", 800);
	await e.esperarTexto("no se cambia después", 8000);
	comprobar("Antes de crearla confirma el nombre, que no se cambia después", e.pantalla().includes("La parte se llamará"));
	await e.clicEn("Sí, crearla");
	await e.esperarTexto("Ejemplo de prueba › ", 20000);
	await e.esperarTexto("Análisis", 8000);
	await e.esperarTexto("Esta pestaña trabaja ahora en", 8000).catch(() => {});
	e.capturar("5-proyecto-creado");
	comprobar("La cabecera dice el proyecto nuevo con su código, sin propósito", /👤 \d\d_\d\d_N\d\d Ejemplo de prueba › .+ · sin/.test(e.pantalla()));
	const modular = join(espacioB, "Modular");
	const proyectos = existsSync(modular) ? readdirSync(modular) : [];
	const carpeta = proyectos.find((n) => /^\d\d_\d\d_N\d\d Ejemplo de prueba$/.test(n));
	comprobar("La carpeta va en Modular del espacio elegido, con su código AA_MM_Nxx", Boolean(carpeta), proyectos.join(", ") || "(vacío)");
	comprobar("Nada queda suelto en la raíz del espacio", !existsSync(espacioB) || readdirSync(espacioB).every((n) => n === "Modular" || n === "Monolítico"), existsSync(espacioB) ? readdirSync(espacioB).join(", ") : "");
	comprobar("El otro espacio queda sin proyectos", !existsSync(espacioA) || readdirSync(espacioA).every((n) => n === "Modular" || n === "Monolítico") && (!existsSync(join(espacioA, "Modular")) || readdirSync(join(espacioA, "Modular")).length === 0));
	const base = carpeta ? join(modular, carpeta) : "";
	comprobar("Su ficha es proyecto.json", Boolean(base) && existsSync(join(base, "proyecto.json")));
	comprobar("Tiene 0_Memoria y la parte Análisis (sin número), cada una con su Git", Boolean(base) && existsSync(join(base, "0_Memoria", ".git")) && existsSync(join(base, "Análisis", ".git")));
	comprobar("La pestaña pasa a trabajar en la primera parte", e.pantalla().includes("Análisis"));
	comprobar("El aviso del alta se ve en el chat, sin que lo tape el de Pi", e.contiene("creado. Esta pestaña trabaja ahora en", "chat") && !e.contiene("Resumed session", "chat"), e.zona("chat").split("\n").filter((l) => l.trim()).slice(0, 6).join(" | "));
	const panel = e.zona("panel").split("\n");
	const filaProyecto = panel.findIndex((l) => /\d\d_\d\d_N\d\d Ejemplo de prueba/.test(l));
	const filaParte = panel.findIndex((l) => l.includes("▾ Análisis"));
	const libre = (i) => (panel[i] ?? "x").trim() === "";
	comprobar("ARCHIVOS dice el proyecto arriba de la parte, con una fila libre antes y otra después", filaProyecto >= 0 && filaParte === filaProyecto + 2 && libre(filaProyecto - 1) && libre(filaProyecto + 1), `proyecto en ${filaProyecto}, parte en ${filaParte}`);
	await e.clicEn("AGENTS.md");
	await e.esperarTexto("[ Editar ]", 8000);
	comprobar("Un clic en AGENTS.md lo abre en el visor", e.zona("visor").includes("AGENTS.md"));
}
