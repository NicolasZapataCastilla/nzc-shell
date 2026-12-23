import { execFileSync, spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { borrarCarpeta } from "../../borrar-carpeta.mjs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

export const descripcion = "Los propósitos dentro de cada proyecto, en PROYECTOS: plegados en «propósitos (N)»; desplegados, el propio muestra los abiertos en orden (en proceso, por unir, por hacer), sin el culminado; el que tiene sesión salta a ella, el de otro equipo no se ofrece, el por unir abre UNIR; en Tesis se ven 5 y «y 2 más», y ▶ abrir deja la herencia del propósito y pide la pestaña en su parte (sin Windows Terminal en la prueba).";

const casa = mkdtempSync(join(tmpdir(), "nzc-propositos-"));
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
const espacio = join(casa, "Proyectos");
const tesis = join(espacio, "26_12_N01 Tesis");
const heredar = join(casa, ".organizacion-agentica", "sesiones", "heredar");

function sesionFalsa(numero, carpeta, datos) {
	const p = spawn(process.execPath, ["-e", "setTimeout(() => {}, 900000)"], { stdio: "ignore", windowsHide: true });
	vivos.push(p);
	writeFileSync(join(casa, ".organizacion-agentica", "sesiones", `${p.pid}.json`), JSON.stringify({ pid: p.pid, numero, nombre: "sesión", carpeta, estado: "libre", desde: Date.now(), modelo: "falsa-alfa", ...datos }));
}

let creado = 1;
function proposito(proyecto, id, nombre, estado, extra = {}) {
	mkdirSync(join(proyecto, ".propositos", id), { recursive: true });
	const hora = creado++;
	writeFileSync(join(proyecto, ".propositos", id, "proposito.json"), JSON.stringify({ nombre, estado, creado: hora, actualizado: hora, historial: [{ estado, hora }], ...extra }));
}

export function preparar() {
	mkdirSync(evento);
	execFileSync("git", ["init", "-q", "-b", "main"], { cwd: evento });
	execFileSync(process.execPath, ["--input-type=module", "-e", `const E = await import(${lib("alta-en-sitio.ts")}); await E.darDeAltaEnSitio(${JSON.stringify(evento)});`], { env: { ...process.env, ...entorno }, encoding: "utf8" });
	for (const parte of ["Análisis", "Redacción"]) {
		mkdirSync(join(tesis, parte), { recursive: true });
		execFileSync("git", ["init", "-q", "-b", "main"], { cwd: join(tesis, parte) });
	}
	writeFileSync(join(tesis, "proyecto.json"), JSON.stringify({ nombre: "26_12_N01 Tesis", creado: 2 }));
	const lista = join(casa, ".organizacion-agentica", "espacios.json");
	writeFileSync(lista, JSON.stringify({ ...JSON.parse(readFileSync(lista, "utf8")), proyectos: [espacio] }));

	proposito(evento, "musica", "Música", "sin_iniciar");
	proposito(evento, "invitaciones", "Invitaciones", "en_proceso");
	proposito(evento, "menu", "Menú", "en_proceso", { union: { rama: "proposito-menu", resumen: "listo", hora: 1, pid: 1 } });
	proposito(evento, "lugar", "Lugar", "culminado");
	proposito(evento, "fotos", "Fotos", "en_proceso", { asignado: { quien: "Ana", equipo: "OTRA-PC", pid: 1, desde: 1 } });
	proposito(tesis, "capitulo-2", "Capítulo 2", "en_proceso", { parte: "Redacción" });
	for (const [i, n] of ["Bibliografía", "Anexos", "Resumen", "Índice", "Portada", "Agradecimientos"].entries()) proposito(tesis, `extra-${i}`, n, "sin_iniciar");
	sesionFalsa(2, evento, { proyecto: "Evento", proposito: "Invitaciones" });
	return { dir: evento };
}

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
const herencias = () => (existsSync(heredar) ? readdirSync(heredar).map((n) => JSON.parse(readFileSync(join(heredar, n), "utf8"))) : []);

export async function correr(e, { comprobar }) {
	await e.esperarTexto("PROYECTOS", 20000);
	await e.clicEn("PROYECTOS");
	await e.esperarTexto("propósitos (4)", 20000);
	e.capturar("1-al-abrir");
	const p0 = panelDe(e);
	comprobar("Los propósitos abren plegados, en una sola línea con cuántos hay abiertos", p0.includes("▸ propósitos (4)") && !p0.includes("◐ Invitaciones"), p0);
	await clicEnElPanel(e, "▸ propósitos (4)");
	await e.esperarTexto("◐ Invitaciones", 8000);
	e.capturar("1b-propositos");
	const p1 = panelDe(e);
	const orden = ["◐ Invitaciones", "◐ Fotos", "⇄ Menú", "○ Música"].map((t) => p1.indexOf(t));
	comprobar("El proyecto propio muestra sus propósitos abiertos en orden: en proceso, por unir y por hacer", orden.every((i, n) => i >= 0 && (n === 0 || i > orden[n - 1])) , p1);
	comprobar("El culminado no aparece", !p1.includes("Lugar"), p1);
	comprobar("El que tiene sesión ofrece ir a ella", /◐ Invitaciones[^\n]*ir a ②/.test(p1), p1);
	comprobar("El que se trabaja en otro equipo lo dice y no ofrece abrirlo", /◐ Fotos[^\n]*en OTRA-PC/.test(p1) && !/◐ Fotos[^\n]*▶/.test(p1), p1);
	comprobar("El por hacer ofrece abrirlo", /○ Música[^\n]*▶ abrir/.test(p1), p1);

	await clicEnElPanel(e, "⇄ Menú");
	await e.esperarTexto("PEDIDOS DE UNIÓN", 8000).catch(() => {});
	e.capturar("2-por-unir");
	comprobar("El por unir del proyecto propio abre la pestaña UNIR", e.pantalla().includes("PEDIDOS DE UNIÓN"), panelDe(e));

	await clicEnElPanel(e, "▾ Evento");
	await clicEnElPanel(e, "▸ Tesis");
	await e.esperarTexto("propósitos (7)", 8000);
	await clicEnElPanel(e, "▸ propósitos (7)");
	await e.esperarTexto("Capítulo 2", 8000);
	e.capturar("3-tesis");
	const p3 = panelDe(e);
	const enTesis = p3.slice(p3.indexOf("▾ Tesis"));
	comprobar("Un proyecto con muchos propósitos muestra 5 y cuántos más hay", (enTesis.match(/^\s+[◐⇄○] /gm) ?? []).length === 5 && enTesis.includes("y 2 más · ver todo el proyecto"), enTesis);

	const antes = herencias().length;
	await clicEnElPanel(e, "◐ Capítulo 2");
	await e.esperarTexto("No se pudo abrir la pestaña", 8000).catch(() => {});
	e.capturar("4-abrir-proposito");
	const chat = e.zona("chat").replace(/[\s│]/g, "");
	comprobar("▶ abrir pide la pestaña en la parte del propósito, sin preguntar la parte", !e.contiene("¿En qué parte de", "chat") && chat.includes("ábrelaen") && chat.includes("Tesis\\Redacción."), e.zona("chat"));
	const h = herencias().slice(antes).pop();
	comprobar("La pestaña nueva hereda el proyecto y el propósito", h?.proyecto === "26_12_N01 Tesis" && h?.proposito === "Capítulo 2" && /Redacción$/.test(h?.carpeta ?? ""), JSON.stringify(herencias()));
}
