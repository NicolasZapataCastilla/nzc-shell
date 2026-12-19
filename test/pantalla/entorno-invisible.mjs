import { spawnSync } from "node:child_process";
import { borrarCarpeta } from "../borrar-carpeta.mjs";
import { createRequire } from "node:module";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, symlinkSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const requerir = createRequire(join(RAIZ, "config", "revision", "package.json"));
const AGENTE_REAL = process.env.PI_CODING_AGENT_DIR ?? join(homedir(), ".organizacion-agentica", "agent");
const ANCHO_EXPLORADOR = 46;
const ANCHO_CHAT = 75;
const COLUMNAS = 220;
const RECORRIDO_VISTO = 1000;
const anchosDePrueba = () => (process.env.OA_PRUEBA_ANCHOS ?? `${ANCHO_EXPLORADOR},${ANCHO_CHAT}`).split(",").map(Number);
const SIN_FORMA = /[\s\u2500-\u257F]/gu;
const COPIAR = ["keybindings.json", "themes", "bin", "agents"];

export const TECLAS = { enter: "\x1b[13u", esc: "\x1b", tab: "\t", arriba: "\x1b[A", abajo: "\x1b[B", derecha: "\x1b[C", izquierda: "\x1b[D", retroceso: "\x7f", "ctrl+s": "\x13", "ctrl+z": "\x1a" };

const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const leerJson = (ruta, si) => { try { return JSON.parse(readFileSync(ruta, "utf8")); } catch { return si; } };

export function paquetesDelRepositorio(paquetes = [], raiz = RAIZ) {
	const propio = (p) => (typeof p === "string" ? /(^|[\\/])(nzc-shell|organizacion-agentica)([\\/]memoriam[\\/]pi)?[\\/]?$/i.exec(p) : null);
	const memoria = join(raiz, "memoriam", "pi");
	const lista = paquetes.map((p) => (propio(p) ? (propio(p)[3] ? memoria : raiz) : p));
	for (const falta of [memoria, raiz]) if (!lista.includes(falta)) lista.push(falta);
	return lista;
}

export function carpetaDePiDePrueba(carpetaDeTrabajo, pi = {}) {
	const dir = mkdtempSync(join(tmpdir(), "nzc-pantalla-pi-"));
	for (const n of COPIAR) if (existsSync(join(AGENTE_REAL, n))) cpSync(join(AGENTE_REAL, n), join(dir, n), { recursive: true });
	const ajustes = leerJson(join(AGENTE_REAL, "settings.json"), {});
	if (pi.real) {
		if (existsSync(join(AGENTE_REAL, "npm"))) symlinkSync(join(AGENTE_REAL, "npm"), join(dir, "npm"), "junction");
		if (existsSync(join(AGENTE_REAL, "claude-bridge.json"))) cpSync(join(AGENTE_REAL, "claude-bridge.json"), join(dir, "claude-bridge.json"));
	}
	else ajustes.packages = (ajustes.packages ?? []).filter((p) => typeof p === "string" && !p.startsWith("npm:") && !/[\\/]node_modules[\\/]/.test(p));
	ajustes.packages = paquetesDelRepositorio(ajustes.packages);
	delete ajustes.extensionChangelogVersions;
	writeFileSync(join(dir, "settings.json"), JSON.stringify({ ...ajustes, ...(pi.ajustes ?? {}) }, null, 2));
	if (pi.modelos) writeFileSync(join(dir, "models.json"), JSON.stringify(pi.modelos, null, 2));
	const avisos = leerJson(join(AGENTE_REAL, "avisos.json"), { sonidos: {} });
	writeFileSync(join(dir, "avisos.json"), JSON.stringify({ ...avisos, activos: false, escritorio: false }, null, 2));
	const [anchoExplorador, anchoChat] = anchosDePrueba();
	writeFileSync(join(dir, "diseno-pantalla.json"), JSON.stringify({ anchoExplorador, anchoChat, recorridoVisto: [carpetaDeTrabajo], recorridoVersion: RECORRIDO_VISTO, configuracionHecha: true, plegadas: [], panelOculto: false, ...(pi.diseno ?? {}) }, null, 2));
	writeFileSync(join(dir, "modo.json"), JSON.stringify({ modo: "normal" }));
	if (!pi.sinPersona) writeFileSync(join(dir, "persona.json"), JSON.stringify(pi.persona ?? { acompanar: "fluir", conocerOfrecido: true }));
	if (pi.extensiones) {
		mkdirSync(join(dir, "extensions"), { recursive: true });
		for (const [nombre, codigo] of Object.entries(pi.extensiones)) writeFileSync(join(dir, "extensions", nombre), codigo);
	}
	return dir;
}

export function ambienteDePi({ agente, puerto, extra = {}, base = process.env }) {
	revisarAmbienteDeMemoria(extra);
	const heredado = Object.fromEntries(Object.entries(base).filter(([k]) => !/^(ENGRAM_|MEMORIAM_(AMBIENTE|DATA_DIR|PORT|URL|SOCKET|HTTP_TOKEN|SERVER_MODE)$)/i.test(k)));
	return Object.fromEntries(Object.entries({ ...heredado, PI_CODING_AGENT_DIR: agente, MEMORIAM_DATA_DIR: join(agente, "memoria"), MEMORIAM_PORT: String(puerto), COLORTERM: "truecolor", ...extra }).filter(([, v]) => v !== null && v !== undefined));
}

export function revisarAmbienteDeMemoria(extra = {}) {
	for (const clave of Object.keys(extra ?? {})) {
		const m = /^ENGRAM_(DATA_DIR|PORT|URL|SOCKET|HTTP_TOKEN|SERVER_MODE)$/i.exec(clave);
		if (m) throw new Error(`La prueba usa ${clave}: Memoriam la deja de lado al abrir. Usa MEMORIAM_${m[1].toUpperCase()}.`);
	}
}

export async function abrirEntorno(carpeta, { columnas = Number(process.env.OA_PRUEBA_COLUMNAS ?? COLUMNAS), filas = 50, arranque = 20000, capturas, env: extra = {}, pi, agente: agenteDado, lanzador = false, esperar = "ARCHIVOS", extensiones } = {}) {
	revisarAmbienteDeMemoria(extra);
	const pty = requerir("node-pty");
	const { Terminal } = requerir("@xterm/headless");
	const agente = agenteDado ?? carpetaDePiDePrueba(carpeta, extensiones ? { ...pi, extensiones } : pi);
	const puerto = 7600 + Math.floor(Math.random() * 300);
	const term = new Terminal({ cols: columnas, rows: filas, allowProposedApi: true });
	const titulos = [];
	term.onTitleChange((t) => titulos.push(t));
	const titulo = () => titulos[titulos.length - 1] ?? "";
	const casa = lanzador ? mkdtempSync(join(tmpdir(), "nzc-pantalla-casa-")) : undefined;
	if (casa) {
		mkdirSync(join(casa, ".organizacion-agentica"));
		symlinkSync(agente, join(casa, ".organizacion-agentica", "agent"), "junction");
	}
	const deLanzador = casa ? { USERPROFILE: casa, WT_SESSION: null, WT_PROFILE_ID: null } : {};
	const proc = pty.spawn("cmd.exe", casa ? ["/c", "node", join(RAIZ, "config", "lanzador", "nzc.mjs")] : ["/c", "pi"], {
		useConptyDll: true, name: "xterm-256color", cols: columnas, rows: filas, cwd: carpeta,
		env: ambienteDePi({ agente, puerto, extra: { ...deLanzador, ...extra } }),
	});
	let vivo = true;
	proc.onData((d) => term.write(d));
	proc.onExit(() => { vivo = false; });
	let numero = 0;

	const lineas = () => {
		const b = term.buffer.active;
		const salida = [];
		for (let y = 0; y < filas; y++) salida.push(b.getLine(b.viewportY + y)?.translateToString(true) ?? "");
		return salida;
	};
	const pantalla = () => lineas().join("\n");

	const ubicar = (texto, { indice = 0, desdeFila = 1 } = {}) => {
		let vistas = 0;
		const ls = lineas();
		for (let f = desdeFila - 1; f < ls.length; f++) {
			let desde = 0;
			for (;;) {
				const c = ls[f].indexOf(texto, desde);
				if (c < 0) break;
				if (vistas++ === indice) return { fila: f + 1, columna: columnaReal(f, c) + 1 };
				desde = c + 1;
			}
		}
		return undefined;
	};
	const columnaReal = (f, indiceTexto) => {
		const linea = term.buffer.active.getLine(term.buffer.active.viewportY + f);
		let letras = 0;
		for (let x = 0; x < columnas; x++) {
			const celda = linea?.getCell(x);
			if (!celda || celda.getWidth() === 0) continue;
			if (letras >= indiceTexto) return x;
			letras += celda.getChars().length || 1;
		}
		return indiceTexto;
	};

	const rayaDelChat = () => {
		const b = term.buffer.active;
		const cuenta = new Map();
		for (let y = 0; y < filas; y++) {
			const linea = b.getLine(b.viewportY + y);
			for (let x = 0; x < columnas; x++) if (linea?.getCell(x)?.getChars() === "│") cuenta.set(x, (cuenta.get(x) ?? 0) + 1);
		}
		let raya = -1;
		for (const [x, n] of cuenta) if (raya < 0 || n > cuenta.get(raya)) raya = x;
		return raya;
	};
	const entreColumnas = (desde, hasta) => {
		const b = term.buffer.active;
		const salida = [];
		for (let y = 0; y < filas; y++) {
			const linea = b.getLine(b.viewportY + y);
			let texto = "";
			for (let x = desde; x < hasta; x++) texto += linea?.getCell(x)?.getChars() ?? "";
			salida.push(texto.trimEnd());
		}
		return salida.join("\n");
	};
	const chat = () => entreColumnas(rayaDelChat() + 1, columnas);

	const zona = (cual = "pantalla") => {
		const [panel] = anchosDePrueba();
		if (cual === "panel") return entreColumnas(0, panel);
		if (cual === "visor") return entreColumnas(panel + 1, rayaDelChat());
		if (cual === "chat") return chat();
		return pantalla();
	};
	const contiene = (frase, cual = "pantalla") => zona(cual).replace(SIN_FORMA, "").includes(String(frase).replace(SIN_FORMA, ""));

	const esperarTexto = async (texto, ms = 10000) => {
		const fin = Date.now() + ms;
		while (Date.now() < fin) {
			if (pantalla().includes(texto)) return true;
			await espera(150);
		}
		throw new Error(`No apareció "${texto}" en ${ms / 1000} s.\n${pantalla()}`);
	};
	const esperarQueSeVaya = async (texto, ms = 10000) => {
		const fin = Date.now() + ms;
		while (Date.now() < fin) {
			if (!pantalla().includes(texto)) return true;
			await espera(150);
		}
		throw new Error(`Sigue "${texto}" después de ${ms / 1000} s.\n${pantalla()}`);
	};

	const clic = async (fila, columna, pausa = 700) => {
		proc.write(`\x1b[<0;${columna};${fila}M`);
		await espera(80);
		proc.write(`\x1b[<0;${columna};${fila}m`);
		await espera(pausa);
	};
	const clicEn = async (texto, opciones = {}) => {
		const u = ubicar(texto, opciones);
		if (!u) throw new Error(`No encontré "${texto}" para hacer clic.\n${pantalla()}`);
		await clic(u.fila, u.columna + Math.min(1, texto.length - 1), opciones.pausa);
		return u;
	};
	const escribir = async (texto, pausa = 400) => { proc.write(texto); await espera(pausa); };
	const tecla = async (nombre, pausa = 500) => { proc.write(TECLAS[nombre] ?? nombre); await espera(pausa); };

	const colorDe = (texto, opciones) => {
		const u = ubicar(texto, opciones);
		if (!u) return undefined;
		const celda = term.buffer.active.getLine(term.buffer.active.viewportY + u.fila - 1)?.getCell(u.columna - 1);
		if (!celda || celda.isFgDefault()) return "normal";
		if (celda.isFgRGB()) return "#" + celda.getFgColor().toString(16).padStart(6, "0");
		return `paleta ${celda.getFgColor()}`;
	};

	const html = () => {
		const b = term.buffer.active;
		const color = (celda, fondo) => {
			const rgb = fondo ? celda.isBgRGB() : celda.isFgRGB();
			const defecto = fondo ? celda.isBgDefault() : celda.isFgDefault();
			if (defecto) return undefined;
			const v = fondo ? celda.getBgColor() : celda.getFgColor();
			return rgb ? "#" + v.toString(16).padStart(6, "0") : `var(--p${v})`;
		};
		const filasHtml = [];
		for (let y = 0; y < filas; y++) {
			const linea = b.getLine(b.viewportY + y);
			let fila = "";
			for (let x = 0; x < columnas; x++) {
				const c = linea?.getCell(x);
				if (!c || c.getWidth() === 0) continue;
				const ch = (c.getChars() || " ").replace(/&/g, "&amp;").replace(/</g, "&lt;");
				const fg = color(c, false);
				const bg = color(c, true);
				const estilo = [fg && `color:${fg}`, bg && `background:${bg}`, c.isBold() && "font-weight:bold"].filter(Boolean).join(";");
				fila += estilo ? `<span style="${estilo}">${ch}</span>` : ch;
			}
			filasHtml.push(fila);
		}
		return filasHtml.join("\n");
	};

	const capturar = (nombre) => {
		const texto = pantalla();
		if (capturas) {
			mkdirSync(capturas, { recursive: true });
			numero++;
			const base = join(capturas, `${String(numero).padStart(2, "0")}-${nombre}`);
			writeFileSync(`${base}.txt`, texto);
			writeFileSync(`${base}.html`, html());
		}
		return texto;
	};

	const cerrar = async () => {
		if (vivo) spawnSync("taskkill", ["/pid", String(proc.pid), "/T", "/F"], { windowsHide: true });
		const red = spawnSync("netstat", ["-ano", "-p", "TCP"], { encoding: "utf8", windowsHide: true }).stdout ?? "";
		for (const fila of red.split(/\r?\n/)) {
			const m = new RegExp(`:${puerto}\\s+\\S+\\s+LISTENING\\s+(\\d+)`).exec(fila);
			if (m) spawnSync("taskkill", ["/pid", m[1], "/T", "/F"], { windowsHide: true });
		}
		try { proc.kill(); } catch {  }
		const hasta = Date.now() + 10_000;
		while (vivo && Date.now() < hasta) await espera(100);
		await espera(300);
		try { term.dispose(); } catch {  }
		if (casa) try { borrarCarpeta(casa, { reintentos: 5, espera: 300 }); } catch {  }
		if (!agenteDado) try { borrarCarpeta(agente, { reintentos: 5, espera: 300 }); } catch {  }
	};

	try {
		await esperarTexto(esperar, arranque);
	} catch (error) {
		await cerrar();
		throw error;
	}
	await espera(1500);
	return { pantalla, lineas, chat, zona, contiene, ubicar, esperarTexto, esperarQueSeVaya, clic, clicEn, escribir, tecla, colorDe, html, capturar, cerrar, agente, casa, titulo, titulos: () => [...titulos], vive: () => vivo };
}
