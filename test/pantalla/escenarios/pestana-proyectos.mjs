import { execFileSync, spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { borrarCarpeta } from "../../borrar-carpeta.mjs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

export const descripcion = "La pestaña PROYECTOS, abajo del panel junto a MAIN: arriba TE NECESITAN con la sesión que pregunta; el proyecto propio abierto con sus dos sesiones (también la de su rama); Tesis y Archivo plegados con cuántas sesiones tienen; Tesis se abre con un clic; + Nueva sesión aquí pregunta la parte en un proyecto con partes y abre directo en uno de un solo trabajo (sin Windows Terminal en la prueba, el aviso dice la carpeta); una línea por sesión, una línea en blanco entre proyectos y los detalles de la propia con un clic.";

const casa = mkdtempSync(join(tmpdir(), "nzc-proyectos-"));
mkdirSync(join(casa, ".organizacion-agentica", "sesiones"), { recursive: true });
const clavePath = Object.keys(process.env).find((k) => k.toLowerCase() === "path") ?? "PATH";
const sinTerminal = (process.env[clavePath] ?? "").split(";").filter((d) => d && !/WindowsApps/i.test(d)).join(";");
const firma = { GIT_AUTHOR_NAME: "Prueba", GIT_AUTHOR_EMAIL: "prueba@local", GIT_COMMITTER_NAME: "Prueba", GIT_COMMITTER_EMAIL: "prueba@local" };

export const diseno = { pestanaAbajo: undefined };
export const entorno = { USERPROFILE: casa, HOME: casa, OA_PROYECTOS: "", [clavePath]: sinTerminal, ...firma };

const vivos = [];
export const limpiar = () => {
	for (const p of vivos) p.kill();
	return borrarCarpeta(casa, { reintentos: 5, espera: 300 });
};

const lib = (n) => JSON.stringify(pathToFileURL(join(import.meta.dirname, "..", "..", "..", "lib", n)).href);
const evento = join(casa, "Evento");
const suelto = join(casa, "Suelto");
const espacio = join(casa, "Proyectos");
const archivo = join(espacio, "Monolítico", "Archivo");
const tesis = join(espacio, "26_12_N01 Tesis");

function sesionFalsa(numero, carpeta, datos) {
	const p = spawn(process.execPath, ["-e", "setTimeout(() => {}, 900000)"], { stdio: "ignore", windowsHide: true });
	vivos.push(p);
	const ficha = join(casa, ".organizacion-agentica", "sesiones", `${p.pid}.json`);
	writeFileSync(ficha, JSON.stringify({ pid: p.pid, numero, nombre: datos.proposito ?? "sesión", carpeta, estado: "libre", desde: Date.now(), modelo: "falsa-alfa", ...datos }));
	return ficha;
}

export function preparar() {
	for (const d of [evento, archivo, suelto]) mkdirSync(d, { recursive: true });
	const guion = `
		const E = await import(${lib("alta-en-sitio.ts")});
		await E.darDeAltaEnSitio(${JSON.stringify(evento)});
		await E.darDeAltaEnSitio(${JSON.stringify(archivo)});
		await E.darDeAltaEnSitio(${JSON.stringify(suelto)});
	`;
	execFileSync(process.execPath, ["--input-type=module", "-e", guion], { env: { ...process.env, ...entorno }, encoding: "utf8" });
	for (const parte of ["Análisis", "Redacción"]) {
		mkdirSync(join(tesis, parte), { recursive: true });
		execFileSync("git", ["init", "-q", "-b", "main"], { cwd: join(tesis, parte) });
	}
	writeFileSync(join(tesis, "proyecto.json"), JSON.stringify({ nombre: "26_12_N01 Tesis", creado: 2 }));
	const lista = join(casa, ".organizacion-agentica", "espacios.json");
	writeFileSync(lista, JSON.stringify({ ...JSON.parse(readFileSync(lista, "utf8")), proyectos: [espacio] }));
	sesionFalsa(2, join(evento, "worktrees", "Presupuesto"), { estado: "pregunta", proyecto: "Evento", proposito: "Presupuesto" });
	sesionFalsa(3, join(tesis, "Redacción"), { estado: "trabajando", proyecto: "26_12_N01 Tesis", parte: "Redacción", proposito: "Capítulo 2", actividad: "redactando el capítulo 2" });
	sesionFalsa(4, join(tesis, "Análisis"), { nombre: "Análisis", proyecto: "26_12_N01 Tesis", parte: "Análisis", conversacion: "Revisar las encuestas" });
	return { dir: evento };
}

const chatJunto = (e) => e.zona("chat").replace(/[\s│]/g, "");
const panelDe = (e) => {
	const limite = e.ubicar("│ARCHIVOS│").columna + 48;
	return e.lineas().map((l) => l.slice(0, limite)).join("\n");
};
const clicEnElPanel = async (e, texto, salto = 0) => {
	const limite = e.ubicar("│ARCHIVOS│").columna + 48;
	let vistos = 0;
	for (let i = 0; ; i++) {
		const u = e.ubicar(texto, { indice: i });
		if (!u) throw new Error(`No está "${texto}" en el panel`);
		if (u.columna >= limite) continue;
		if (vistos++ === salto) return e.clic(u.fila, u.columna, 1200);
	}
};

export async function correr(e, { comprobar }) {
	await e.esperarTexto("PROYECTOS", 20000);
	await e.clicEn("PROYECTOS");
	await e.esperarTexto("TE NECESITAN", 20000);
	e.capturar("1-al-abrir");
	const p1 = panelDe(e);
	comprobar("PROYECTOS es la segunda pestaña de abajo, después de MAIN", /│\s*PROYECTOS[^│]*│/.test(p1) && p1.indexOf("MAIN") < p1.indexOf("PROYECTOS"), p1);
	comprobar("TE NECESITAN muestra la ② de Evento, que te pregunta, y no la propia", /②\s+Evento · Presupuesto[^\n]*te pregunta/.test(p1) && !/TE NECESITAN[^▾▸]*①/.test(p1), p1);
	comprobar("El proyecto propio, abierto, con sus dos sesiones: la propia y la de su rama", /▾ Evento[^\n]*2 sesiones/.test(p1) && /①/.test(p1) && /②\s+Presupuesto/.test(p1), p1);
	comprobar("Los otros proyectos, plegados y con cuántas sesiones tienen", /▸ Tesis[^\n]*2 sesiones/.test(p1) && /▸ Archivo[^\n]*sin sesiones/.test(p1) && !p1.includes("redactando"), p1);

	comprobar("Suelto, fuera de la carpeta de proyectos y sin sesiones, no aparece; Evento sí, porque está abierto", !p1.includes("Suelto") && /Elegir qué proyectos ver[^\n]*1 oculto/.test(p1), p1);
	comprobar("La carpeta de proyectos elegida antes ya tiene Monolítico y Modular", existsSync(join(espacio, "Monolítico")) && existsSync(join(espacio, "Modular")));

	await clicEnElPanel(e, "▸ Tesis");
	await e.esperarTexto("▾ Tesis", 8000);
	e.capturar("2-tesis-abierto");
	const p2 = panelDe(e);
	comprobar("Un clic abre Tesis con sus sesiones, una línea cada una con su estado", /③\s+Redacción · Capítulo 2\s+● trabajando/.test(p2) && !p2.includes("redactando") && !p2.includes("› "), p2);
	comprobar("Entre un proyecto y otro hay una línea en blanco", /\n\s*\n[^\n]*▾ Tesis/.test(p2), p2);
	comprobar("Una sesión sin propósito muestra su parte y el nombre de su conversación, no su carpeta", /④\s+Análisis · Revisar las encuestas/.test(panelDe(e)), panelDe(e));

	const recetas = join(casa, "Recetas");
	mkdirSync(recetas);
	await new Promise((r) => setTimeout(r, 6000));
	const ficha = sesionFalsa(5, recetas, { nombre: "Recetas" });
	await e.esperarTexto("Sin proyecto", 8000);
	execFileSync(process.execPath, ["--input-type=module", "-e", `const E = await import(${lib("alta-en-sitio.ts")}); await E.darDeAltaEnSitio(${JSON.stringify(recetas)});`], { env: { ...process.env, ...entorno }, encoding: "utf8" });
	writeFileSync(ficha, JSON.stringify({ ...JSON.parse(readFileSync(ficha, "utf8")), proyecto: "Recetas" }));
	await e.esperarTexto("▸ Recetas", 12000).catch(() => {});
	comprobar("Un proyecto creado después aparece solo, aunque la lista se haya leído hace poco", /▸ Recetas[^\n]*1 sesión/.test(panelDe(e)), panelDe(e));

	let conTerminal = false;
	try {
		execFileSync("where", ["wt.exe"], { env: { ...process.env, ...entorno }, stdio: "ignore" });
		conTerminal = true;
	} catch {
	}
	comprobar("En la prueba no hay Windows Terminal: ningún clic abre una pestaña de verdad", !conTerminal);
	if (conTerminal) return;

	await clicEnElPanel(e, "+ Nueva sesión aquí", 1);
	await e.esperarTexto("¿En qué parte de", 8000);
	e.capturar("3-elegir-parte");
	comprobar("En un proyecto con partes, pregunta en cuál", e.contiene("Análisis", "chat") && e.contiene("Redacción", "chat"));
	let enElSelector = 0;
	while (e.ubicar("Redacción", { indice: enElSelector }) && e.ubicar("Redacción", { indice: enElSelector }).columna < 60) enElSelector++;
	await e.clicEn("Redacción", { indice: enElSelector });
	await e.esperarTexto("No se pudo abrir la pestaña", 8000);
	comprobar("La sesión nueva va a la parte elegida", chatJunto(e).includes("ábrelaen") && chatJunto(e).includes("Tesis\\Redacción."), e.zona("chat"));

	await clicEnElPanel(e, "▸ Archivo");
	await e.esperarTexto("▾ Archivo", 8000);
	await clicEnElPanel(e, "+ Nueva sesión aquí", 2);
	await new Promise((r) => setTimeout(r, 3500));
	e.capturar("4-nueva-en-archivo");
	comprobar("En un proyecto de un solo trabajo abre directo en su carpeta, sin preguntar", !e.contiene("¿En qué parte de", "chat") && chatJunto(e).includes("\\Archivo."), e.zona("chat"));

	await clicEnElPanel(e, "● aquí");
	await e.esperarTexto("DETALLES DE LA SESIÓN ①", 8000);
	e.capturar("5-detalles");
	comprobar("Un clic en la sesión propia abre sus detalles en el visor", e.pantalla().includes("DETALLES DE LA SESIÓN ①"));

	await clicEnElPanel(e, "⚙ Elegir qué proyectos ver");
	await e.esperarTexto("Elegir qué proyectos ver", 8000);
	await e.esperarTexto("👁 Archivo", 8000);
	e.capturar("6-elegir-que-ver");
	comprobar("El menú lista cada proyecto con 👁 y dice que ocultar no toca los archivos", e.pantalla().includes("👁 Tesis") && chatJunto(e).includes("susarchivossiguendondeestán"));
	comprobar("El que está fuera se ve en el menú y dice por qué no aparece", e.pantalla().includes("○ Suelto · fuera de tu carpeta"));
	await e.clicEn("○ Suelto · fuera de tu carpeta");
	await e.esperarTexto("👁 Suelto", 8000);
	await e.clicEn("👁 Archivo");
	await e.esperarTexto("○ Archivo · oculto", 8000);
	await e.clicEn("‹ Volver");
	await e.esperarQueSeVaya("‹ Volver", 8000);
	await new Promise((r) => setTimeout(r, 800));
	e.capturar("7-archivo-oculto");
	const p7 = panelDe(e);
	comprobar("Archivo, sin sesiones, sale de PROYECTOS, Suelto entra y el pie cuenta 1 oculto; su carpeta sigue", !/[▸▾] Archivo/.test(p7) && /[▸▾] Suelto/.test(p7) && /Elegir qué proyectos ver[^\n]*1 oculto/.test(p7) && existsSync(archivo), p7);
	comprobar("Queda anotado en espacios.json", JSON.parse(readFileSync(join(casa, ".organizacion-agentica", "espacios.json"), "utf8")).ocultos?.length === 1);

	await clicEnElPanel(e, "⚙ Elegir qué proyectos ver");
	await e.esperarTexto("○ Archivo · oculto", 8000);
	await e.clicEn("○ Archivo · oculto");
	await e.esperarTexto("👁 Archivo", 8000);
	await e.clicEn("‹ Volver");
	await e.esperarTexto("▾ Archivo", 8000);
	e.capturar("8-archivo-de-vuelta");
	comprobar("Volver a mostrarlo lo trae de vuelta, como estaba", /▾ Archivo/.test(panelDe(e)) && !/1 oculto/.test(panelDe(e)), panelDe(e));

	const p8 = panelDe(e);
	comprobar("Solo los proyectos sin sesiones abiertas se pueden quitar", (p8.match(/✕ Quitar de la lista/g) ?? []).length === 1 && p8.indexOf("▾ Archivo") < p8.indexOf("✕ Quitar de la lista"), p8);
	await clicEnElPanel(e, "✕ Quitar de la lista");
	await e.esperarTexto("1 oculto", 5000).catch(() => {});
	comprobar("Un clic en ✕ Quitar de la lista saca a Archivo, y su carpeta sigue", !/[▸▾] Archivo/.test(panelDe(e)) && existsSync(join(archivo, "proyecto.json")), panelDe(e));

	const antes = e.ubicar("│ MAIN │");
	await e.tecla(`\x1b[<0;${antes.columna + 3};${antes.fila}M`, 50);
	for (const n of [6, 7]) sesionFalsa(n, evento, { proyecto: "Evento", conversacion: `Otra ${n}` });
	await e.esperarTexto("Otra 7", 8000);
	const despues = e.ubicar("│ MAIN │");
	await e.tecla(`\x1b[<0;${antes.columna + 3};${antes.fila}m`, 1200);
	e.capturar("9-clic-con-el-panel-en-movimiento");
	comprobar("Si el panel se mueve entre presionar y soltar, el clic vale para lo que se presionó", despues.fila !== antes.fila && panelDe(e).includes("AGENTES AHORA"), `MAIN pasó de la fila ${antes.fila} a la ${despues.fila}\n${panelDe(e)}`);
}
