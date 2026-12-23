import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { borrarCarpeta } from "../../borrar-carpeta.mjs";
import { tmpdir } from "node:os";
import { join } from "node:path";

export const descripcion = "Con un catálogo de perfiles: el alta con partes ofrece los perfiles para la primera parte (la carpeta toma su nombre, sin número); después 👤 → ＋ Agregar parte ofrece solo los perfiles que faltan, pregunta de qué parte recibe el resultado y lo anota en la ficha; la pestaña se queda donde estaba si la persona lo elige, y su título empieza con la parte.";

const casa = mkdtempSync(join(tmpdir(), "nzc-partes-"));
const espacio = join(casa, "Proyectos");
mkdirSync(join(casa, ".organizacion-agentica", "catalogo"), { recursive: true });
writeFileSync(join(casa, ".organizacion-agentica", "espacios.json"), JSON.stringify({ proyectos: [espacio] }));
writeFileSync(join(casa, ".organizacion-agentica", "catalogo", "perfiles.json"), JSON.stringify({ perfiles: [{ nombre: "Análisis" }, { nombre: "Revisión" }] }));

export const entorno = { USERPROFILE: casa, OA_PROYECTOS: "" };

export const limpiar = () => borrarCarpeta(casa, { reintentos: 5, espera: 300 });

export const preparar = ({ repositorio }) => repositorio({ "notas.md": "notas\n" });

async function elegirBajoNinguna(e, parte) {
	const ninguna = e.ubicar("Ninguna: trabaja por su cuenta");
	const enLaVentana = e.lineas()[ninguna.fila].split("│").slice(2).join("│");
	if (!enLaVentana.includes(parte)) throw new Error(`"${parte}" no está debajo de Ninguna: ${enLaVentana}`);
	await e.clic(ninguna.fila + 1, ninguna.columna + 1);
	if (e.contiene("Ninguna: trabaja por su cuenta", "chat")) throw new Error(`El clic en "${parte}" no eligió nada.`);
}

export async function correr(e, { comprobar }) {
	await e.esperarTexto("Sin proyecto", 15000);
	await e.clicEn("Sin proyecto");
	await e.esperarTexto("Crear proyecto", 8000);
	await e.clicEn("Crear proyecto");
	await e.esperarTexto("¿Para qué vas a usar esta carpeta?", 8000);
	await e.clicEn("Modular · con partes que se unen");
	await e.esperarTexto("¿La mueves a Modular?", 8000);
	await e.clicEn("Empezar vacío y dejarla donde está");
	await e.esperarTexto("Proyecto nuevo: nombre", 8000);
	await e.escribir("Con partes");
	await e.tecla("enter", 800);
	await e.esperarTexto("¿Qué perfil trabaja en esta parte?", 8000);
	e.capturar("1-perfil-de-la-primera-parte");
	const p1 = e.pantalla();
	comprobar("Ofrece los perfiles del catálogo y la opción de escribir otro nombre", p1.includes("Análisis") && p1.includes("Revisión") && p1.includes("Otro nombre"));
	await e.clicEn("Análisis");
	await e.esperarTexto("Con partes › ", 20000);
	const modular = join(espacio, "Modular");
	const carpeta = (readdirSync(modular).find((n) => /Con partes$/.test(n)) ?? "");
	const base = join(modular, carpeta);
	comprobar("La primera parte se llama como el perfil, sin número", existsSync(join(base, "Análisis", ".git")) && !readdirSync(base).some((n) => /^1 /.test(n)));
	await e.esperarTexto("Esta pestaña trabaja ahora en", 15000);
	await new Promise((listo) => setTimeout(listo, 1500));
	await e.clicEn("👤 ");
	await e.esperarTexto("＋ Agregar parte", 8000);
	e.capturar("2-menu-con-agregar-parte");
	await e.clicEn("＋ Agregar parte");
	await e.esperarTexto("¿Qué perfil trabaja en esta parte?", 8000);
	e.capturar("3-perfiles-que-faltan");
	const p3 = e.zona("chat");
	comprobar("Solo ofrece los perfiles que el proyecto todavía no tiene", p3.includes("Revisión") && !/│\s*★?\s*Análisis/.test(p3));
	await e.clicEn("Revisión");
	await e.esperarTexto("recibe el resultado", 8000);
	e.capturar("4-de-que-parte-recibe");
	comprobar("Pregunta de qué parte recibe el resultado, con la opción de ninguna", e.pantalla().includes("Ninguna: trabaja por su cuenta"));
	await elegirBajoNinguna(e, "Análisis");
	await e.esperarTexto("¿Pasas esta pestaña", 15000);
	await e.clicEn("Quedarme aquí");
	await new Promise((r) => setTimeout(r, 800));
	let ficha = {};
	try {
		ficha = JSON.parse(readFileSync(join(base, "proyecto.json"), "utf8"));
	} catch {
	}
	comprobar("La parte nueva existe con su Git y su AGENTS.md", existsSync(join(base, "Revisión", ".git")) && existsSync(join(base, "Revisión", "AGENTS.md")));
	comprobar("La ficha anota las dos partes con su perfil y la conexión marcada (y solo esa)", JSON.stringify(ficha.partes) === JSON.stringify({ Análisis: { perfil: "Análisis", recibeDe: [] }, Revisión: { perfil: "Revisión", recibeDe: ["Análisis"] } }), JSON.stringify(ficha.partes));
	comprobar("La pestaña se quedó en la primera parte", e.pantalla().includes("▾ Análisis"));
	comprobar("El título de la pestaña empieza con la parte y no repite el código del proyecto", /^\S+ Análisis · Con partes /u.test(e.titulo()), e.titulo());
	const leerFicha = () => {
		try {
			return JSON.parse(readFileSync(join(base, "proyecto.json"), "utf8"));
		} catch {
			return {};
		}
	};
	await e.clicEn("👤 ");
	await e.esperarTexto("Conexiones de esta parte", 8000);
	await e.clicEn("Conexiones de esta parte");
	await e.esperarTexto("¿De qué parte recibe el resultado", 8000);
	await elegirBajoNinguna(e, "Revisión");
	await new Promise((r) => setTimeout(r, 1200));
	comprobar("Desde Conexiones de esta parte se marca una conexión", JSON.stringify(leerFicha().partes?.Análisis?.recibeDe) === JSON.stringify(["Revisión"]), JSON.stringify(leerFicha().partes));
	await e.clicEn("👤 ");
	await e.esperarTexto("Conexiones de esta parte", 8000);
	await e.clicEn("Conexiones de esta parte");
	await e.esperarTexto("Quitar todas y marcar de nuevo", 8000);
	e.capturar("5-conexiones-de-hoy");
	const p5 = e.zona("chat");
	comprobar("Conexiones muestra las de hoy, con Listo marcado y la opción de empezar de cero", e.contiene('"Análisis" recibe el resultado de Revisión', "chat") && /★\s*Listo/.test(p5));
	await e.tecla("enter", 1200);
	comprobar("Un Enter en Listo deja la conexión como estaba", JSON.stringify(leerFicha().partes?.Análisis?.recibeDe) === JSON.stringify(["Revisión"]), JSON.stringify(leerFicha().partes));
	await e.clicEn("👤 ");
	await e.esperarTexto("Conexiones de esta parte", 8000);
	await e.clicEn("Conexiones de esta parte");
	await e.esperarTexto("Quitar todas y marcar de nuevo", 8000);
	await e.clicEn("Quitar todas y marcar de nuevo");
	await e.esperarTexto("Ninguna: trabaja por su cuenta", 8000);
	await e.clicEn("Ninguna: trabaja por su cuenta");
	await new Promise((r) => setTimeout(r, 1200));
	comprobar("Quitar todas y elegir Ninguna deja la parte sin conexiones", JSON.stringify(leerFicha().partes?.Análisis?.recibeDe) === "[]", JSON.stringify(leerFicha().partes));
	comprobar("La otra parte conserva su conexión", JSON.stringify(leerFicha().partes?.Revisión?.recibeDe) === JSON.stringify(["Análisis"]), JSON.stringify(leerFicha().partes));
	await e.clicEn("👤 ");
	await e.esperarTexto("Ir a otra parte", 8000);
	await e.clicEn("Ir a otra parte");
	await e.esperarTexto("¿Qué parte abres en una pestaña nueva?", 8000);
	e.capturar("6-ir-a-otra-parte");
	const p6 = e.zona("chat");
	comprobar("Ofrece las otras partes, sin la parte donde está, y dice que esta pestaña sigue", p6.includes("Revisión") && !/│\s*★?\s*Análisis/.test(p6) && e.contiene("Esta pestaña sigue aquí", "chat"));
	await e.clicEn("‹ Volver");
	await e.esperarTexto("Ver todo el proyecto", 8000);
	comprobar("‹ Volver regresa al menú del proyecto", e.zona("chat").includes("Ir a otra parte"));
	await e.tecla("esc", 800);
}
