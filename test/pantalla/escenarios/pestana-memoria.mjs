import { execFileSync } from "node:child_process";
import { borrarCarpeta } from "../../borrar-carpeta.mjs";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

export const descripcion = "Pestaña MEMORIA: tres secciones, SOBRE TI, LO QUE RECUERDA y PÁGINAS DEL PROYECTO (sin DECISIONES, PREGUNTAS ABIERTAS ni TRABAJO ACTUAL, que viven en otro lugar); los dos recuerdos guardados aparecen; clic abre uno en el visor con Corregir y Olvidar para siempre; olvidar avisa que no se recupera y, al aceptar, el recuerdo deja de aparecer; SOBRE TI dice cómo te acompaña y se cambia con un clic.";

const raiz = mkdtempSync(join(tmpdir(), "nzc-pestana-memoria-"));
const carpeta = join(raiz, "tienda-prueba");
const base = join(raiz, "memoria");
const MOTOR = join(import.meta.dirname, "..", "..", "..", "memoriam", "dist", "memoriam.exe");

export const entorno = { MEMORIAM_DATA_DIR: base };

export function preparar() {
	mkdirSync(join(carpeta, ".engram"), { recursive: true });
	writeFileSync(join(carpeta, ".engram", "config.json"), JSON.stringify({ project_name: "tienda-prueba" }));
	writeFileSync(join(carpeta, "notas.md"), "notas\n");
	const env = { ...process.env, ENGRAM_DATA_DIR: base };
	for (const k of ["ENGRAM_URL", "ENGRAM_TOKEN", "ENGRAM_PORT"]) delete env[k];
	execFileSync(MOTOR, ["save", "Precio del arroz", "El arroz se vende a 4.50 el kilo.", "--type", "decision", "--project", "tienda-prueba"], { env, stdio: "ignore" });
	execFileSync(MOTOR, ["save", "Horario de atención", "La tienda abre de 8 a 20.", "--project", "tienda-prueba"], { env, stdio: "ignore" });
	return { dir: carpeta, borrar: () => borrarCarpeta(raiz, { reintentos: 5, espera: 300 }) };
}

export async function correr(e, { comprobar }) {
	await e.esperarTexto("ARCHIVOS", 15000);
	await e.clicEn("MEMORIA");
	await e.esperarTexto("Precio del arroz", 20000);
	e.capturar("1-pestana");
	const p1 = e.pantalla();
	comprobar("Muestra las tres secciones de la memoria", ["SOBRE TI", "LO QUE RECUERDA", "PÁGINAS DEL PROYECTO"].every((s) => p1.includes(s)));
	comprobar("Ya no muestra DECISIONES, PREGUNTAS ABIERTAS ni TRABAJO ACTUAL", !["DECISIONES", "PREGUNTAS ABIERTAS", "TRABAJO ACTUAL"].some((s) => e.zona("panel").includes(s)));
	comprobar("SOBRE TI dice cómo te acompaña nzc-shell", p1.includes("Te acompaño dejándote fluir"));
	comprobar("Aparecen los dos recuerdos guardados y cómo se pide en el chat, sin buscador", p1.includes("Precio del arroz") && p1.includes("Horario de atención") && p1.includes("Pídelo en el chat") && !p1.includes("Buscar en los recuerdos"));

	await e.clicEn("Precio del arroz");
	await e.esperarTexto("Olvidar para siempre", 10000);
	e.capturar("2-recuerdo");
	const p2 = e.pantalla();
	comprobar("El visor muestra el recuerdo completo", p2.includes("El arroz se vende a 4.50 el kilo."));
	comprobar("Ofrece corregir y olvidar", p2.includes("Corregir") && p2.includes("Olvidar para siempre"));

	await e.clicEn("Olvidar para siempre");
	await e.esperarTexto("No, dejarlo", 8000);
	e.capturar("3-aviso");
	comprobar("Avisa que olvidar no se puede deshacer, con No marcado", e.pantalla().includes("NO se puede") && e.pantalla().includes("recuperar") && e.pantalla().includes("★ No, dejarlo"));

	await e.clicEn("Sí, olvidarlo");
	await e.esperarTexto("Recuerdo olvidado.", 10000);
	await e.esperarQueSeVaya("Precio del arroz", 10000).catch(() => {});
	e.capturar("4-olvidado");
	const p4 = e.pantalla();
	comprobar("El recuerdo olvidado ya no aparece y el otro sigue", !p4.includes("Precio del arroz") && p4.includes("Horario de atención"));

	await e.clicEn("Horario de atención");
	await e.esperarTexto("Corregir", 10000);
	await e.clicEn("Corregir");
	await e.esperarTexto("Corregir: Horario de atención", 8000);
	await e.escribir(" Sábados de 9 a 13.");
	await e.tecla("enter", 1500);
	await e.esperarTexto("Recuerdo corregido.", 10000);
	await e.esperarTexto("Versión anterior", 8000);
	e.capturar("5-corregido");
	const p5 = e.pantalla();
	comprobar("El visor muestra el texto corregido y la versión anterior", p5.includes("Sábados de 9 a 13.") && p5.includes("Versión anterior"));

	await e.clicEn("Horario de atención", { desdeFila: 8 });
	await e.esperarTexto("Volver a la versión anterior", 10000);
	await e.clicEn("Volver a la versión anterior");
	await e.esperarTexto("Sí, volver", 8000);
	await e.clicEn("Sí, volver");
	await e.esperarTexto("Volvió la versión anterior.", 10000);
	await e.esperarQueSeVaya("Sábados de 9 a 13.", 8000).catch(() => {});
	e.capturar("6-vuelta");
	const p6 = e.pantalla();
	comprobar("Volver repone el texto anterior", p6.includes("La tienda abre de 8 a 20.") && !p6.includes("Sábados de 9 a 13."));

	await e.clicEn("Te acompaño dejándote fluir");
	await e.esperarTexto("¿Cómo quieres que te acompañe nzc-shell?", 8000);
	e.capturar("7-como-acompanarte");
	comprobar("Ofrece las dos formas de acompañarte", e.pantalla().includes("Soy nuevo en esto") && e.pantalla().includes("Ya tengo experiencia"));
	await e.clicEn("Soy nuevo en esto");
	await e.esperarTexto("Te acompaño como a alguien nuevo", 8000);
	e.capturar("8-acompanado-como-nuevo");
	comprobar("SOBRE TI muestra lo elegido y queda guardado", e.pantalla().includes("Te acompaño como a alguien nuevo") && JSON.parse(readFileSync(join(e.agente, "persona.json"), "utf8")).acompanar === "nuevo");
}
