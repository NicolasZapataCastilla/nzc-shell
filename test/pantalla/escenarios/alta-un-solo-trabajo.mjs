import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { borrarCarpeta } from "../../borrar-carpeta.mjs";
import { tmpdir } from "node:os";
import { join } from "node:path";

export const descripcion = "Clic en 👤 Sin proyecto → ＋ Crear proyecto → Monolítico · un solo trabajo: la carpeta abierta, con su nombre, queda como proyecto (ficha de un solo trabajo, 0_Memoria con su Git y su lugar en la lista \"trabajos\"), sin preguntar discos ni espacios, y la cabecera dice su nombre; como ya tenía trabajo, el pedido de leerlo y dejar su mapa en la wiki queda escrito en el cuadro, sin enviarse.";

const casa = mkdtempSync(join(tmpdir(), "nzc-solo-"));
mkdirSync(join(casa, ".organizacion-agentica"), { recursive: true });
writeFileSync(join(casa, ".organizacion-agentica", "espacios.json"), JSON.stringify({}));

export const entorno = { USERPROFILE: casa, OA_PROYECTOS: "" };

export const limpiar = () => borrarCarpeta(casa, { reintentos: 5, espera: 300 });

export const preparar = ({ repositorio }) => repositorio({ "notas.md": "notas\n", ".memoriam/propositos/avance/nota.md": "# Avance\n" }, "mi-trabajo");

export async function correr(e, { comprobar, preparado }) {
	await e.esperarTexto("Sin proyecto", 15000);
	await e.clicEn("Sin proyecto");
	await e.esperarTexto("Crear proyecto", 8000);
	await e.clicEn("Crear proyecto");
	await e.esperarTexto("¿Para qué vas a usar esta carpeta?", 8000);
	e.capturar("1-para-que");
	comprobar("Dice que la carpeta abierta será el proyecto", e.contiene('"mi-trabajo" es tu proyecto', "chat"));
	comprobar("No pregunta discos ni espacios", !e.pantalla().includes("espacio de proyectos"));
	await e.clicEn("Monolítico · un solo trabajo");
	await e.esperarTexto("mi-trabajo · sin", 20000);
	await e.esperarTexto("Lee este proyecto una vez y deja su mapa", 8000).catch(() => {});
	e.capturar("2-proyecto-creado");
	comprobar("La cabecera dice el proyecto con el nombre de la carpeta, sin propósito", /👤 mi-trabajo · sin/.test(e.pantalla()));
	comprobar("El aviso del alta se ve en el chat, sin que lo tape el de Pi", e.contiene('"mi-trabajo" es tu proyecto', "chat") && !e.contiene("Resumed session", "chat"), e.zona("chat").split("\n").filter((l) => l.trim()).slice(0, 6).join(" | "));
	comprobar("El pedido de leer el proyecto y dejar su mapa en la wiki queda escrito en el cuadro", e.contiene("Lee este proyecto una vez y deja su mapa", "chat"), e.zona("chat").split("\n").filter((l) => l.trim()).slice(-6).join(" | "));
	comprobar("El aviso dice que el pedido quedó en el cuadro para enviarlo con Enter", e.contiene("En el cuadro quedó el pedido", "chat"));
	const dir = preparado.dir;
	let ficha = {};
	try {
		ficha = JSON.parse(readFileSync(join(dir, "proyecto.json"), "utf8"));
	} catch {
	}
	comprobar("La ficha está en la carpeta misma y dice que es de un solo trabajo", ficha.nombre === "mi-trabajo" && ficha.modo === "unico", JSON.stringify(ficha));
	comprobar("0_Memoria está en la raíz, con su propio Git y su wiki", existsSync(join(dir, "0_Memoria", ".git")) && existsSync(join(dir, "0_Memoria", "wiki", "index.md")));
	let lista = {};
	try {
		lista = JSON.parse(readFileSync(join(casa, ".organizacion-agentica", "espacios.json"), "utf8"));
	} catch {
	}
	comprobar("Queda en la lista de trabajos y no se suma ningún espacio", Array.isArray(lista.trabajos) && lista.trabajos.length === 1 && !(lista.proyectos?.length), JSON.stringify(lista));
	comprobar("Sus archivos siguen donde estaban", readFileSync(join(dir, "notas.md"), "utf8") === "notas\n");
	const panel = e.zona("panel");
	comprobar("ARCHIVOS muestra 0_Memoria y AGENTS.md, y esconde la ficha del proyecto", panel.includes("0_Memoria") && panel.includes("AGENTS.md") && !panel.includes("proyecto.json"));
	comprobar("ARCHIVOS esconde .memoriam (la nota de estado se abre desde 👤)", existsSync(join(dir, ".memoriam")) && !panel.includes(".memoriam"), panel.split("\n").filter((l) => l.trim()).slice(3, 9).join(" | "));
	comprobar("Solo AGENTS.md: no nace un CLAUDE.md", !existsSync(join(dir, "CLAUDE.md")) && !existsSync(join(dir, "0_Memoria", "CLAUDE.md")));
	await new Promise((r) => setTimeout(r, 1500));
	comprobar("La pestaña sigue con el título de nzc-shell después del alta, sin el de Pi (π)", e.titulo() !== "" && !e.titulo().includes("π"), `títulos: ${e.titulos().slice(-4).join(" | ")}`);
	await e.clicEn("mi-trabajo · sin");
	await e.esperarTexto("Ver todo el proyecto", 8000);
	e.capturar("3-menu-del-proyecto");
	const menu = e.zona("chat");
	comprobar("El menú del proyecto ofrece elegir propósito y ver todo el proyecto", menu.includes("Elegir propósito") && menu.includes("Ver todo el proyecto"));
	comprobar("El menú ya no tiene Sesión ni Memoria del proyecto (no se cambia de proyecto desde una pestaña)", !menu.includes("Sesión") && !menu.includes("Memoria del proyecto"));
	await e.tecla("esc", 800);
	await e.clicEn("MEMORIA");
	await e.esperarTexto("PÁGINAS DEL PROYECTO", 8000);
	if (e.contiene("▸ PÁGINAS DEL PROYECTO", "panel")) await e.clicEn("▸ PÁGINAS DEL PROYECTO");
	await e.esperarTexto("Pídelo en el chat", 8000).catch(() => {});
	e.capturar("4-pestana-memoria");
	comprobar("PÁGINAS DEL PROYECTO dice cómo se pide en el chat, sin botones técnicos", e.contiene("Pídelo en el chat", "panel") && !e.contiene("Agregar pregunta", "panel") && !e.contiene("bandeja", "panel"));
}
