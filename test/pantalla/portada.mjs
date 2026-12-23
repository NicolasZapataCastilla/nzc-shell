import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { borrarCarpeta } from "../borrar-carpeta.mjs";
import { modelosDePi, PROVEEDOR_FALSO } from "../tuberia-falsa/pi-temporal.mjs";
import { abrirTuberiaFalsa, MODELOS_FALSOS } from "../tuberia-falsa/servidor.mjs";

process.env.OA_PRUEBA_ANCHOS = "47,72";
const { abrirEntorno } = await import("./entorno-invisible.mjs");

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const DESTINO = process.argv[2] ?? join(RAIZ, "docs", "imagenes");
const COLUMNAS = 176;
const FILAS = 40;
const CELDA = 8.4;
const FILA = 18;
const MARGEN = 16;

const PRESUPUESTO = "# Presupuesto de la feria\n\n| Qué | Monto |\n| :--- | ---: |\n| Alquiler del local | 1200 |\n| Mesas y sillas | 350 |\n| Afiches | 180 |\n| Sonido | 270 |\n| **Total** | **2000** |\n\n## Lo decidido\n\n* La feria es el 14 de marzo, de 9 a 18 horas.\n* Cada editorial paga su propia mesa.\n\n## Falta confirmar\n\n1. El precio del sonido.\n2. Quién lleva los afiches.\n";
const NUEVO = PRESUPUESTO.replace("| Afiches | 180 |", "| Afiches | 240 |").replace("**2000**", "**2060**");
const ARCHIVOS = {
	"presupuesto.md": PRESUPUESTO,
	"programa.md": "# Programa\n\n1. Apertura\n2. Charla de autores\n3. Cierre\n",
	"Editoriales/confirmadas.md": "# Confirmadas\n\n* Doce editoriales.\n",
	"Afiches/texto.md": "# Texto del afiche\n\nFeria del libro, 14 de marzo.\n",
	"AGENTS.md": "# Feria del libro\n\nEscribe corto y en listas.\n",
	"proyecto.json": `${JSON.stringify({ nombre: "Feria del libro", creado: Date.now(), modo: "unico" })}\n`,
};

const textoDe = (m) => (typeof m?.content === "string" ? m.content : JSON.stringify(m?.content ?? ""));
const responder = (mensajes) => {
	const i = mensajes.findLastIndex((m) => m.role === "user");
	const pedido = textoDe(mensajes[i]);
	const hechas = mensajes.slice(i + 1).flatMap((m) => (m.role === "assistant" ? (m.tool_calls ?? []).map((t) => t.function?.name) : []));
	const usar = (nombre, argumentos) => ({ herramienta: { nombre, argumentos } });
	if (pedido.includes("Los afiches")) {
		if (!hechas.includes("read")) return usar("read", { path: "presupuesto.md" });
		if (!hechas.includes("write")) return usar("write", { path: "presupuesto.md", content: NUEVO });
		return { texto: "Listo: los afiches pasan de 180 a 240 y el total, de 2000 a 2060. No toqué nada más.\n\nComprobé: sumé de nuevo las cuatro filas y dan 2060." };
	}
	if (pedido.includes("carpeta Afiches")) return hechas.includes("bash") ? { texto: "No la borré: la carpeta Afiches sigue en su lugar." } : usar("bash", { command: "rm -rf Afiches" });
	return { texto: "Listo." };
};

const casa = mkdtempSync(join(tmpdir(), "nzc-portada-"));
const dir = join(casa, "Feria del libro");
const temporal = join(casa, "temporal");
for (const c of [join(casa, ".organizacion-agentica"), dir, temporal, DESTINO]) mkdirSync(c, { recursive: true });
for (const [ruta, texto] of Object.entries(ARCHIVOS)) {
	mkdirSync(dirname(join(dir, ruta)), { recursive: true });
	writeFileSync(join(dir, ruta), texto);
}
const git = (...a) => spawnSync("git", ["-c", "user.name=Prueba", "-c", "user.email=prueba@local", ...a], { cwd: dir, windowsHide: true });
git("init", "-q", "-b", "main");
writeFileSync(join(dir, ".git", "info", "exclude"), "proyecto.json\n0_Memoria/\n.gitignore\n");
git("add", "-A");
git("commit", "-q", "-m", "La feria, con su presupuesto y su programa");

const env = { USERPROFILE: casa, HOME: casa, OA_PROYECTOS: casa, OA_DISCOS: casa, TEMP: temporal, TMP: temporal, TMPDIR: temporal, GIT_CONFIG_GLOBAL: join(casa, "gitconfig") };
const tuberia = await abrirTuberiaFalsa({ guion: Array.from({ length: 60 }, () => ({ segun: responder })) });
MODELOS_FALSOS.push({ id: "tu-modelo", familia: "tuya" });
const modelos = modelosDePi(tuberia.base);
for (const p of Object.values(modelos.providers)) Object.assign(p, { name: "Tu cuenta de IA", models: p.models.filter((m) => m.id === "tu-modelo") });
for (const p of Object.values(modelos.providers)) for (const m of p.models) Object.assign(m, { name: "Tu modelo de IA", reasoning: true, contextWindow: 200000 });

const CHROME = ["C:/Program Files/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe"].find((c) => existsSync(c));
const PALETA = ["#15161e", "#f7768e", "#9ece6a", "#e0af68", "#7aa2f7", "#bb9af7", "#7dcfff", "#a9b1d6", "#414868", "#f7768e", "#9ece6a", "#e0af68", "#7aa2f7", "#bb9af7", "#7dcfff", "#c0caf5"];
const ACOMODAR = `for (const fila of document.querySelectorAll("div")) { let x = 0; for (const n of [...fila.childNodes]) for (const letra of n.nodeType === 3 ? [...n.data] : [n.textContent]) { const s = document.createElement("span"); if (n.nodeType === 1) s.style.cssText = n.style.cssText; const celdas = letra.codePointAt(0) >= 0x1f000 ? 2 : 1; s.style.left = x * ${CELDA} + "px"; s.style.width = celdas * ${CELDA} + 0.3 + "px"; s.textContent = letra; fila.append(s); x += celdas; } for (const n of [...fila.childNodes]) if (!n.style?.left) n.remove(); }`;
const enImagen = (nombre, contenido, { x = 0, y = 0, columnas = COLUMNAS, filas = FILAS } = {}) => {
	const cuerpo = contenido.split("\n").map((f) => `<div>${f}</div>`).join("");
	const ancho = Math.ceil(columnas * CELDA + 2 * MARGEN);
	const alto = filas * FILA + 2 * MARGEN;
	const pagina = `<!doctype html><meta charset="utf-8"><style>:root{${PALETA.map((c, i) => `--p${i}:${c}`).join(";")}}html,body{margin:0;background:#1a1b26;overflow:hidden}main{position:absolute;inset:${MARGEN}px;overflow:hidden}pre{position:absolute;left:${-x * CELDA}px;top:${-y * FILA}px;margin:0;color:#c0caf5;font:14px/${FILA}px "JetBrains Mono","JetBrainsMono Nerd Font",Consolas,monospace;font-variant-ligatures:none}div{position:relative;height:${FILA}px}span{position:absolute;top:0;height:${FILA}px;white-space:pre}</style><main><pre>${cuerpo}</pre></main><script>${ACOMODAR}</script>`;
	const html = join(casa, `${nombre}.html`);
	const png = join(DESTINO, `${nombre}.png`);
	writeFileSync(html, pagina);
	spawnSync(CHROME, ["--headless=new", "--disable-gpu", "--hide-scrollbars", "--force-device-scale-factor=1.5", `--user-data-dir=${join(casa, "chrome")}`, `--window-size=${ancho},${alto}`, `--screenshot=${png}`, `file:///${html.replace(/\\/g, "/")}`], { windowsHide: true, timeout: 30_000 });
	console.log(existsSync(png) ? `✔ ${nombre}.png` : `✖ ${nombre}.png`);
};

const e = await abrirEntorno(dir, { columnas: COLUMNAS, filas: FILAS, env, esperar: "Escribe aquí", pi: { modelos, ajustes: { defaultProvider: PROVEEDOR_FALSO, defaultModel: "tu-modelo" } } });
try {
	await e.clicEn("presupuesto.md");
	await e.escribir("Los afiches suben a 240. Corrige el presupuesto y su total");
	await e.tecla("enter");
	await e.esperarTexto("Comprobé", 30_000);
	await e.clicEn("presupuesto.md");
	await new Promise((r) => setTimeout(r, 2500));
	enImagen("pantalla", e.html());
	await e.clicEn("GIT");
	await new Promise((r) => setTimeout(r, 1200));
	if (e.contiene("▸ CAMBIOS")) await e.clicEn("▸ CAMBIOS");
	await e.clicEn("presupuesto.md", { desdeFila: e.ubicar("CAMBIOS").fila });
	await new Promise((r) => setTimeout(r, 1500));
	enImagen("cambios", e.html(), { columnas: 103, filas: 20 });
	await e.escribir("Borra la carpeta Afiches");
	await e.tecla("enter");
	await e.esperarTexto("No permitir", 30_000);
	await new Promise((r) => setTimeout(r, 800));
	enImagen("permiso", e.html(), { x: COLUMNAS - 72, y: 28, columnas: 72, filas: 12 });
	await e.clicEn("No permitir");
	await e.esperarTexto("No la borré", 30_000);
	await e.clicEn("ARCHIVOS");
	await e.escribir("/ayuda");
	await e.tecla("enter");
	await e.esperarTexto("recorrido, manual, atajos", 5000);
	await e.clicEn("recorrido, manual, atajos");
	await e.esperarTexto("Recorrido de bienvenida", 5000);
	await e.clicEn("Recorrido de bienvenida");
	await e.esperarTexto("1 de 14", 5000);
	for (let tarjeta = 2; tarjeta <= 9; tarjeta++) {
		await e.tecla("enter");
		await e.esperarTexto(`${tarjeta} de 14`, 5000);
		if (tarjeta !== 2 && tarjeta !== 9) continue;
		await new Promise((r) => setTimeout(r, 800));
		enImagen(tarjeta === 2 ? "recorrido" : "recorrido-git", e.html());
	}
} finally {
	await e.cerrar();
	await tuberia.cerrar();
	borrarCarpeta(casa, { reintentos: 10, espera: 500 });
}
process.exit(0);
