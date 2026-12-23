import { execFileSync, spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { borrarCarpeta } from "../../borrar-carpeta.mjs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

export const descripcion = "Un proyecto monolítico con un recuerdo, una página de la wiki y un propósito: 👤 → Pasarlo a Modular. Con otra sesión abierta ahí dice que no se puede; sin ella, explica qué pasa, pide el nombre de la primera parte y la pestaña pasa a Modular\\<código> Evento\\Organización, con la misma memoria a la vista en MEMORIA y la carpeta de antes intacta hasta cerrar la pestaña.";

const casa = mkdtempSync(join(tmpdir(), "nzc-a-modular-"));
const espacio = join(casa, "Proyectos");
const origen = join(espacio, "Monolítico", "Evento");
const sesiones = join(casa, ".organizacion-agentica", "sesiones");
const firma = { GIT_AUTHOR_NAME: "Prueba", GIT_AUTHOR_EMAIL: "prueba@local", GIT_COMMITTER_NAME: "Prueba", GIT_COMMITTER_EMAIL: "prueba@local" };
export const entorno = { USERPROFILE: casa, HOME: casa, OA_PROYECTOS: "", OA_PAPELERA_DE_PRUEBA: "1", ...firma };

let otra;
export const limpiar = () => {
	otra?.kill();
	return borrarCarpeta(casa, { reintentos: 5, espera: 300 });
};

const lib = (n) => JSON.stringify(pathToFileURL(join(import.meta.dirname, "..", "..", "..", "lib", n)).href);
const MOTOR = join(import.meta.dirname, "..", "..", "..", "memoriam", "dist", "memoriam.exe");

export function preparar() {
	mkdirSync(join(origen, "Invitados"), { recursive: true });
	mkdirSync(join(espacio, "Modular"), { recursive: true });
	mkdirSync(sesiones, { recursive: true });
	writeFileSync(join(casa, ".organizacion-agentica", "espacios.json"), JSON.stringify({ proyectos: [espacio] }));
	writeFileSync(join(origen, "notas.md"), "invitados: 30\n");
	const guion = `
		const A = await import(${lib("alta-en-sitio.ts")});
		const P = await import(${lib("proyectos.ts")});
		await A.darDeAltaEnSitio(${JSON.stringify(origen)});
		P.crearProposito(P.buscarProyecto("Evento"), "Presupuesto");
	`;
	execFileSync(process.execPath, ["--input-type=module", "-e", guion], { env: { ...process.env, ...entorno }, encoding: "utf8" });
	writeFileSync(join(origen, "0_Memoria", "wiki", "mapa.md"), "# Mapa del evento\n");
	const env = { ...process.env, ENGRAM_DATA_DIR: join(origen, "0_Memoria", ".memoria") };
	for (const k of ["ENGRAM_URL", "ENGRAM_PORT", "ENGRAM_TOKEN"]) delete env[k];
	execFileSync(MOTOR, ["save", "Proveedor de sillas", "Las trae Rosa el viernes", "--type", "decision"], { env, cwd: origen, stdio: "ignore", windowsHide: true });
	otra = spawn(process.execPath, ["-e", "setTimeout(() => {}, 900000)"], { stdio: "ignore", windowsHide: true });
	writeFileSync(join(sesiones, `${otra.pid}.json`), JSON.stringify({ pid: otra.pid, numero: 7, nombre: "Evento", carpeta: join(origen, "Invitados"), estado: "libre", desde: Date.now(), proyecto: "Evento" }));
	return { dir: origen };
}

const abrirMenu = async (e) => {
	await e.clicEn("👤 Evento");
	await e.esperarTexto("Ver todo el proyecto", 8000);
	await e.clicEn("Pasarlo a Modular");
};

export async function correr(e, { comprobar }) {
	await e.esperarTexto("Evento · sin", 20000);
	await e.clicEn("MEMORIA");
	await e.esperarTexto("Proveedor de sillas", 20000);
	await abrirMenu(e);
	await e.esperarTexto("todavía no puede pasar", 8000);
	e.capturar("1-otra-sesion");
	comprobar("Con otra sesión abierta en el proyecto no lo pasa y dice por qué", e.contiene("otra sesión abierta", "chat"), e.zona("chat"));
	otra.kill();
	rmSync(join(sesiones, `${otra.pid}.json`), { force: true });
	await new Promise((r) => setTimeout(r, 1000));
	await abrirMenu(e);
	await e.esperarTexto('¿Pasas "Evento" a Modular?', 8000);
	e.capturar("2-que-pasa");
	comprobar("Explica qué queda en la parte, qué sube al proyecto y qué pasa con la carpeta de ahora", e.contiene("queda en su primera parte", "chat") && e.contiene("Papelera de reciclaje", "chat"), e.zona("chat"));
	comprobar("Todavía no cambió nada", readdirSync(join(espacio, "Modular")).length === 0);
	await e.clicEn("Sí, elegir el nombre de su primera parte");
	await e.esperarTexto("¿Cómo se llama lo que ya tienes?", 8000);
	await e.escribir("Organización");
	await e.tecla("enter", 800);
	await e.esperarTexto("no se cambia después", 8000);
	await e.clicEn("Sí, crearla");
	await e.esperarTexto("ya es Modular, en", 40000);
	e.capturar("3-ya-es-modular");
	const nombres = readdirSync(join(espacio, "Modular"));
	comprobar("Queda en Modular con su código", nombres.length === 1 && /^\d\d_\d\d_N01 Evento$/.test(nombres[0]), nombres.join(", "));
	const proyecto = join(espacio, "Modular", nombres[0] ?? "");
	comprobar("Sus archivos y su Git están en la parte; la memoria, en el proyecto", readFileSync(join(proyecto, "Organización", "notas.md"), "utf8") === "invitados: 30\n" && existsSync(join(proyecto, "Organización", ".git")) && existsSync(join(proyecto, "0_Memoria", "wiki", "mapa.md")) && !existsSync(join(proyecto, "Organización", "0_Memoria")));
	comprobar("La cabecera sigue diciendo Evento y ARCHIVOS muestra la parte", /👤 Evento › Organización · sin/.test(e.pantalla()) && e.zona("panel").includes("Organización"), e.pantalla().split("\n").slice(0, 8).join("\n"));
	comprobar("La carpeta de antes sigue entera mientras la pestaña está abierta", readFileSync(join(origen, "notas.md"), "utf8") === "invitados: 30\n" && existsSync(join(origen, "proyecto.json")));
	const lista = JSON.parse(readFileSync(join(casa, ".organizacion-agentica", "espacios.json"), "utf8"));
	comprobar("La de antes ya no está en la lista de proyectos", (lista.trabajos ?? []).length === 0, JSON.stringify(lista));
	await e.clicEn("MEMORIA");
	await e.esperarTexto("Proveedor de sillas", 20000).catch(() => {});
	e.capturar("4-misma-memoria");
	comprobar("MEMORIA muestra el mismo recuerdo, ya en el proyecto Modular", e.pantalla().includes("Proveedor de sillas"), e.zona("panel"));
	await e.clicEn("👤 Evento");
	await e.esperarTexto("Ver todo el proyecto", 8000);
	e.capturar("5-menu-con-partes");
	comprobar("El menú ahora ofrece agregar otra parte y ya no pasarlo a Modular", e.contiene("Agregar parte", "chat") && !e.contiene("Pasarlo a Modular", "chat"));
	await e.clicEn("Elegir propósito");
	await e.esperarTexto("¿qué se busca en esta sesión?", 8000);
	comprobar("El propósito de antes sigue ahí", e.contiene("Presupuesto", "chat"), e.zona("chat"));
}
