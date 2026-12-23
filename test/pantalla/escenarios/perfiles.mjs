import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { borrarCarpeta } from "../../borrar-carpeta.mjs";

export const descripcion = "Un perfil propio: se crea con lo que ya tienes, se prende en el proyecto, la IA recibe sus instrucciones y su skill, y al dejar de usarlo no quedan restos.";

const casa = join(mkdtempSync(join(tmpdir(), "nzc-perfiles-")), "José");
mkdirSync(join(casa, ".organizacion-agentica"), { recursive: true });
writeFileSync(join(casa, ".organizacion-agentica", "espacios.json"), JSON.stringify({}));
export const entorno = { USERPROFILE: casa, OA_PROYECTOS: "" };
export const limpiar = () => borrarCarpeta(dirname(casa), { reintentos: 5, espera: 300 });

export const tuberiaFalsa = { modelo: "falsa-alfa", guion: Array.from({ length: 10 }, () => ({ texto: "Listo." })) };
export const preparar = ({ repositorio }) => repositorio({ "proyecto.json": JSON.stringify({ nombre: "Boletín" }), "notas.md": "notas\n" });

const abrir = async (e) => {
	await e.escribir("/skills", 400);
	await e.tecla("enter", 500);
	await e.esperarTexto("tu propio arnés para un oficio", 10000);
	await e.clicEn("tu propio arnés para un oficio");
	await e.esperarTexto("＋ Crear un perfil", 8000);
};
const responder = async (e, pregunta, texto) => {
	await e.esperarTexto(pregunta, 8000);
	await e.escribir(texto, 300);
	await e.tecla("enter", 500);
};

export async function correr(e, { comprobar, preparado, tuberia }) {
	const skill = join(e.agente, "skills", "titulares-cortos");
	mkdirSync(skill, { recursive: true });
	writeFileSync(join(skill, "SKILL.md"), "---\nname: titulares-cortos\ndescription: Writes headlines of six words. Use when the person asks for a headline.\n---\n\n# Headlines\n\nWrite six words.\n");
	await e.esperarTexto("Skills y hooks", 15000);
	await abrir(e);
	await e.clicEn("＋ Crear un perfil");
	await responder(e, "¿Cómo se llama el perfil?", "Redacción");
	await responder(e, "¿Para qué sirve?", "Escribir el boletín");
	await e.esperarTexto("Qué lleva Redacción", 8000);
	await e.clicEn("titulares-cortos");
	await e.esperarTexto("☑ titulares-cortos", 5000);
	e.capturar("1-que-lleva");
	await e.clicEn("Listo, crear el perfil");
	await responder(e, "¿Cómo quieres que trabaje", "Escribe corto y con ejemplos");
	await e.esperarTexto("Usarlo en este proyecto", 8000);
	e.capturar("2-perfil-creado");
	comprobar("El perfil dice lo que lleva", e.contiene("Skills: titulares-cortos") && e.contiene("Cómo trabaja: Escribe corto"));
	await e.clicEn("Usarlo en este proyecto");
	await e.esperarTexto("vale en este proyecto", 8000);
	e.capturar("3-en-uso");
	borrarCarpeta(skill);
	await e.clicEn("Recargar ahora");
	await new Promise((r) => setTimeout(r, 6000));
	comprobar("Queda en el proyecto con una ruta que viaja", readFileSync(join(preparado.dir, ".pi", "settings.json"), "utf8").includes("./perfiles/redaccion"));
	await e.escribir("Hola", 300);
	await e.tecla("enter", 500);
	await e.esperarTexto("Listo.", 30000);
	const pedido = JSON.stringify(tuberia.pedidos.at(-1));
	comprobar("La IA recibe las instrucciones del perfil", pedido.includes("Escribe corto y con ejemplos"));
	comprobar("La IA ve la skill, que ahora solo está en el perfil", pedido.includes("titulares-cortos"));
	await abrir(e);
	e.capturar("4-en-la-lista");
	comprobar("La lista dice dónde está en uso", e.contiene("en uso aquí"));
	await e.clicEn("en uso aquí");
	await e.esperarTexto("Dejar de usarlo aquí", 8000);
	await e.clicEn("Dejar de usarlo aquí");
	await e.esperarTexto("No, seguir", 8000);
	await e.clicEn("Dejar de usarlo");
	await e.esperarTexto("ya no vale en este proyecto", 8000);
	comprobar("No quedan restos en el proyecto", !existsSync(join(preparado.dir, ".pi")));
	comprobar("El perfil sigue guardado", existsSync(join(e.agente, "perfiles", "redaccion", "perfil.json")));
}
