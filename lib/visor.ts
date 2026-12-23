import { copyToClipboard, getMarkdownTheme, highlightCode } from "@earendil-works/pi-coding-agent";
import { CURSOR_MARKER, Markdown, matchesKey, truncateToWidth, visibleWidth, wrapTextWithAnsi, type Component, type TUI, type TuiMouseEvent } from "@earendil-works/pi-tui";
import { readFileSync, statSync, writeFileSync } from "node:fs";
import { basename, extname, relative } from "node:path";
import { CIERRE, estilosDeLinea, lineasQueSiguen, type Estilos } from "./colores-de-codigo.ts";
import { diferencias, type Cambio } from "./git.ts";

type Tema = { fg(rol: string, texto: string): string; bg(rol: string, texto: string): string; bold(texto: string): string };
type Pos = { linea: number; col: number };
type Visual = { linea: number; desde: number; largo: number };

const TAMANO_MAXIMO = 512 * 1024;
const LENGUAJES: Record<string, string> = {
	".ts": "typescript", ".tsx": "tsx", ".js": "javascript", ".mjs": "javascript", ".cjs": "javascript", ".jsx": "jsx",
	".json": "json", ".html": "html", ".htm": "html", ".css": "css", ".scss": "scss", ".py": "python",
	".sh": "bash", ".ps1": "powershell", ".cmd": "batch", ".bat": "batch", ".yml": "yaml", ".yaml": "yaml",
	".toml": "toml", ".go": "go", ".rs": "rust", ".java": "java", ".sql": "sql", ".xml": "xml", ".svg": "xml",
	".php": "php", ".rb": "ruby", ".c": "c", ".cpp": "cpp", ".cs": "csharp", ".vue": "vue", ".txt": "",
};
const ENCABEZADO = 4;
const BOTON_EDITAR = "[ Editar ]";
const BOTON_COMPLETO = "[ Ver completo ]";
const PAUSA_COLOR = 300;
const SELECCIONADO = "\u0000sel";
const TEXTO_NORMAL = "\u0000texto";
const ANSI = /\u001b\[[0-9;:]*m|\u001b\]8;[^\u0007]*\u0007|\u001b_pi:c\u0007/g;
const sinFormato = (s: string) => s.replace(ANSI, "");

export type Visor = Component & {
	focused: boolean;
	abrir(ruta: string): void;
	abrirCambios(cambio: Cambio, otra?: { titulo: string; obtener: () => Promise<string | undefined> }): void;
	abrirTexto(t: { id: string; titulo: string; subtitulo: string; markdown: string }): void;
	textoAbierto(): string | undefined;
	recargarSiCambio(): boolean;
	editando(): boolean;
	hayCambios(): boolean;
	copiarSeleccionDeVista(): boolean;
};

const huellaDe = (ruta: string) => {
	try {
		const s = statSync(ruta);
		return `${s.mtimeMs}:${s.size}`;
	} catch {
		return "no-existe";
	}
};

export function crearVisor(tema: Tema, tui: TUI, raiz: string): Visor {
	let ruta: string | undefined;
	let aviso = "Elige un archivo en el explorador para verlo aquí.";
	let markdown: Markdown | undefined;
	let desde = 0;
	let cache: { ancho: number; lineas: string[] } | undefined;
	let lineasDiff: string[] | undefined;
	let cambioActual: Cambio | undefined;
	let tituloCambios = "CAMBIOS DESDE EL ÚLTIMO COMMIT";
	let textoPropio: { id: string; titulo: string; subtitulo: string } | undefined;
	let huellaAbierta: string | undefined;

	let selVista: { a: Pos; b: Pos } | undefined;

	let modoEdicion = false;
	let lineas: string[] = [];
	let textoOriginal = "";
	let conCRLF = false;
	let cursor: Pos = { linea: 0, col: 0 };
	let ancla: Pos | undefined;
	let arrastrando = false;
	let mapa: Visual[] = [];
	let anchoTexto = 40;
	let focoAnterior: Component | null = null;
	let confirmarSalida = false;
	let mensaje = "";
	let pegando: string | undefined;
	let historial: { lineas: string[]; cursor: Pos }[] = [];
	let ultimaFueEscritura = false;
	let seguirCursor = false;
	let colores: { lineas: string[]; estilos: (Estilos | undefined)[] } | undefined;
	let temporizadorColor: ReturnType<typeof setTimeout> | undefined;

	let altoCabecera = ENCABEZADO;
	const alto = () => Math.max(1, (tui.terminal?.rows ?? 40) - 2 - altoCabecera);
	const textoActual = () => lineas.join("\n");
	const hayCambios = () => modoEdicion && textoActual() !== textoOriginal;
	const comparar = (p: Pos, q: Pos) => p.linea - q.linea || p.col - q.col;
	const ordenar = (p: Pos, q: Pos): [Pos, Pos] => (comparar(p, q) <= 0 ? [p, q] : [q, p]);
	const seleccion = (): [Pos, Pos] | undefined => (ancla && comparar(ancla, cursor) !== 0 ? ordenar(ancla, cursor) : undefined);

	const pintarFila = (texto: string, ancho: number) => {
		const corto = truncateToWidth(texto, ancho, "…");
		return corto + " ".repeat(Math.max(0, ancho - visibleWidth(corto)));
	};

	const renderVista = (ancho: number): string[] => {
		if (lineasDiff) {
			if (!cache || cache.ancho !== ancho) cache = { ancho, lineas: lineasDiff };
		} else {
			if (!markdown) return [" " + tema.fg("dim", aviso)];
			if (!cache || cache.ancho !== ancho) cache = { ancho, lineas: markdown.render(Math.max(10, ancho - 1)) };
		}
		desde = Math.min(desde, Math.max(0, cache.lineas.length - 1));
		const visibles = cache.lineas.slice(desde, desde + alto());
		if (!selVista) return visibles;
		const [a, b] = ordenar(selVista.a, selVista.b);
		return visibles.map((linea, i) => {
			const fila = desde + i;
			if (fila < a.linea || fila > b.linea) return linea;
			const plano = sinFormato(linea);
			const ini = fila === a.linea ? a.col : 0;
			const fin = fila === b.linea ? b.col : plano.length;
			return plano.slice(0, ini) + tema.bg("selectedBg", plano.slice(ini, Math.max(ini, fin))) + plano.slice(Math.max(ini, fin));
		});
	};
	const textoSeleccionVista = (): string => {
		if (!selVista || !cache) return "";
		const [a, b] = ordenar(selVista.a, selVista.b);
		const out: string[] = [];
		for (let f = a.linea; f <= b.linea; f++) {
			const plano = sinFormato(cache.lineas[f] ?? "");
			const ini = f === a.linea ? a.col : 0;
			const fin = f === b.linea ? b.col : plano.length;
			out.push(plano.slice(ini, fin).replace(/\s+$/, ""));
		}
		return out.join("\n");
	};

	const gutter = () => String(Math.max(1, lineas.length)).length + 2;
	const construirMapa = (ancho: number) => {
		anchoTexto = Math.max(10, ancho - gutter() - 1);
		mapa = [];
		lineas.forEach((l, i) => {
			if (l.length === 0) mapa.push({ linea: i, desde: 0, largo: 0 });
			for (let c = 0; c < l.length; c += anchoTexto) mapa.push({ linea: i, desde: c, largo: Math.min(anchoTexto, l.length - c) });
		});
	};
	const filaDeCursor = () => {
		for (let v = 0; v < mapa.length; v++) {
			const m = mapa[v]!;
			if (m.linea !== cursor.linea) continue;
			const ultimo = !mapa[v + 1] || mapa[v + 1]!.linea !== m.linea;
			if (cursor.col < m.desde + m.largo || ultimo) return v;
		}
		return 0;
	};
	const asegurarVisible = () => {
		const v = filaDeCursor();
		if (v < desde) desde = v;
		if (v >= desde + alto()) desde = v - alto() + 1;
	};
	const posDesdePantalla = (x: number, fila: number): Pos => {
		const v = Math.max(0, Math.min(mapa.length - 1, desde + fila));
		const m = mapa[v] ?? { linea: 0, desde: 0, largo: 0 };
		const col = Math.max(0, Math.min(m.largo, x - gutter()));
		return { linea: m.linea, col: m.desde + col };
	};
	const borrarSeleccion = () => {
		const sel = seleccion();
		if (!sel) return false;
		const [a, b] = sel;
		lineas.splice(a.linea, b.linea - a.linea + 1, lineas[a.linea]!.slice(0, a.col) + lineas[b.linea]!.slice(b.col));
		cursor = { ...a };
		ancla = undefined;
		return true;
	};
	const textoSeleccion = () => {
		const sel = seleccion();
		if (!sel) return "";
		const [a, b] = sel;
		if (a.linea === b.linea) return lineas[a.linea]!.slice(a.col, b.col);
		return [lineas[a.linea]!.slice(a.col), ...lineas.slice(a.linea + 1, b.linea), lineas[b.linea]!.slice(0, b.col)].join("\n");
	};
	const recordar = () => {
		historial.push({ lineas: [...lineas], cursor: { ...cursor } });
		if (historial.length > 200) historial.shift();
	};
	const insertar = (texto: string) => {
		borrarSeleccion();
		const partes = texto.replace(/\r\n?/g, "\n").replace(/\t/g, "    ").split("\n");
		const actual = lineas[cursor.linea]!;
		const antes = actual.slice(0, cursor.col);
		const despues = actual.slice(cursor.col);
		if (partes.length === 1) {
			lineas[cursor.linea] = antes + partes[0] + despues;
			cursor = { linea: cursor.linea, col: cursor.col + partes[0]!.length };
		} else {
			const nuevas = [antes + partes[0], ...partes.slice(1, -1), partes[partes.length - 1]! + despues];
			lineas.splice(cursor.linea, 1, ...nuevas);
			cursor = { linea: cursor.linea + partes.length - 1, col: partes[partes.length - 1]!.length };
		}
	};
	const mover = (nueva: Pos, extender: boolean) => {
		if (extender) ancla ??= { ...cursor };
		else ancla = undefined;
		cursor = nueva;
	};
	const limitar = (p: Pos): Pos => {
		const linea = Math.max(0, Math.min(lineas.length - 1, p.linea));
		return { linea, col: Math.max(0, Math.min(lineas[linea]!.length, p.col)) };
	};
	const palabra = (p: Pos, dir: 1 | -1): Pos => {
		const l = lineas[p.linea]!;
		let c = p.col;
		if (dir < 0) {
			if (c === 0) return p.linea > 0 ? { linea: p.linea - 1, col: lineas[p.linea - 1]!.length } : p;
			while (c > 0 && /\s/.test(l[c - 1]!)) c--;
			while (c > 0 && /\S/.test(l[c - 1]!)) c--;
		} else {
			if (c >= l.length) return p.linea < lineas.length - 1 ? { linea: p.linea + 1, col: 0 } : p;
			while (c < l.length && /\S/.test(l[c]!)) c++;
			while (c < l.length && /\s/.test(l[c]!)) c++;
		}
		return { linea: p.linea, col: c };
	};
	const guardar = () => {
		if (!ruta) return;
		const texto = textoActual();
		writeFileSync(ruta, conCRLF ? texto.replace(/\n/g, "\r\n") : texto, "utf8");
		salirDeEdicion();
		visor.abrir(ruta);
	};
	const colorear = () => {
		colores = undefined;
		const lenguaje = ruta ? LENGUAJES[extname(ruta).toLowerCase()] : undefined;
		if (!lenguaje) return;
		const texto = textoActual();
		const resaltado = highlightCode(texto, lenguaje);
		if (resaltado.join("\n") === highlightCode(texto).join("\n")) return;
		colores = { lineas: [...lineas], estilos: lineas.map((l, i) => estilosDeLinea(resaltado[i] ?? "", l)) };
	};
	const cancelarColor = () => {
		if (temporizadorColor) clearTimeout(temporizadorColor);
		temporizadorColor = undefined;
	};
	const programarColor = () => {
		const c = colores;
		if (!c || (c.lineas.length === lineas.length && lineas.every((l, i) => l === c.lineas[i]))) return;
		cancelarColor();
		temporizadorColor = setTimeout(() => {
			temporizadorColor = undefined;
			if (!modoEdicion) return;
			colorear();
			tui.requestRender();
		}, PAUSA_COLOR);
		temporizadorColor.unref?.();
	};
	const pintarTramo = (clave: string, texto: string) =>
		clave === SELECCIONADO ? tema.bg("selectedBg", texto) : clave === TEXTO_NORMAL ? tema.fg("text", texto) : clave + texto + CIERRE;

	const salirDeEdicion = () => {
		cancelarColor();
		colores = undefined;
		modoEdicion = false;
		ancla = undefined;
		mensaje = "";
		confirmarSalida = false;
		desde = 0;
		tui.setFocus(focoAnterior);
	};
	const entrarEnEdicion = () => {
		if (!ruta) return;
		try {
			const original = readFileSync(ruta, "utf8");
			conCRLF = original.includes("\r\n");
			textoOriginal = conCRLF ? original.replace(/\r\n/g, "\n") : original;
			lineas = textoOriginal.split("\n");
			cursor = { linea: 0, col: 0 };
			ancla = undefined;
			desde = 0;
			modoEdicion = true;
			historial = [];
			colorear();
			selVista = undefined;
			focoAnterior = (tui as TUI & { getFocusedComponent?: () => Component | null }).getFocusedComponent?.() ?? null;
			tui.setFocus(visor);
		} catch {
			mensaje = "No se pudo abrir el archivo para editar.";
		}
	};

	const renderEdicion = (ancho: number): string[] => {
		construirMapa(ancho);
		if (seguirCursor) asegurarVisible();
		seguirCursor = false;
		const sel = seleccion();
		const g = gutter();
		const filas: string[] = [];
		const c = colores;
		const siguen = c ? lineasQueSiguen(c.lineas, lineas) : undefined;
		for (const m of mapa.slice(desde, desde + alto())) {
			const numero = m.desde === 0 ? String(m.linea + 1).padStart(g - 2, " ") : " ".repeat(g - 2);
			const trozo = lineas[m.linea]!.slice(m.desde, m.desde + m.largo);
			const origen = siguen?.[m.linea] ?? -1;
			const estilos = c && origen >= 0 ? c.estilos[origen] : undefined;
			let cuerpo = "";
			let clave = "";
			let tramo = "";
			const cerrar = () => {
				if (tramo) cuerpo += pintarTramo(clave, tramo);
				tramo = "";
			};
			for (let i = 0; i <= trozo.length; i++) {
				const pos = { linea: m.linea, col: m.desde + i };
				if (visor.focused && comparar(pos, cursor) === 0) {
					const esUltimoTrozo = !mapa.some((o) => o.linea === m.linea && o.desde > m.desde);
					if (i < trozo.length || esUltimoTrozo) {
						cerrar();
						cuerpo += CURSOR_MARKER;
					}
				}
				if (i === trozo.length) break;
				const dentro = sel && comparar(pos, sel[0]) >= 0 && comparar(pos, sel[1]) < 0;
				const k = dentro ? SELECCIONADO : (estilos?.[m.desde + i] ?? TEXTO_NORMAL);
				if (k !== clave) {
					cerrar();
					clave = k;
				}
				tramo += trozo[i]!;
			}
			cerrar();
			filas.push(tema.fg("dim", " " + numero + " ") + cuerpo);
		}
		return filas;
	};

	const conteo = (c: Cambio) =>
		c.mas === undefined ? "" : "  " + tema.fg("toolDiffAdded", `+${c.mas}`) + " " + tema.fg("toolDiffRemoved", `−${c.menos ?? 0}`);

	const formatearDiff = (texto: string): string[] => {
		const filas: string[] = [];
		let dentro = false;
		for (const crudo of texto.replace(/\r/g, "").split("\n")) {
			const l = crudo.replace(/\t/g, "    ");
			if (l.startsWith("@@")) {
				dentro = true;
				const linea = /\+(\d+)/.exec(l)?.[1] ?? "1";
				if (filas.length) filas.push("");
				filas.push(" " + tema.fg("accent", `··· desde la línea ${linea} ···`));
				continue;
			}
			if (!dentro || l.startsWith("\\")) continue;
			if (l.startsWith("+")) filas.push(" " + tema.fg("toolDiffAdded", "+ " + l.slice(1)));
			else if (l.startsWith("-")) filas.push(" " + tema.fg("toolDiffRemoved", "− " + l.slice(1)));
			else filas.push(" " + tema.fg("muted", "  " + l.slice(1)));
		}
		return filas;
	};

	const visor: Visor = {
		focused: false,
		abrir(nueva: string) {
			if (hayCambios()) {
				mensaje = "Tienes cambios sin guardar: Ctrl+S para guardar o Esc para salir.";
				return;
			}
			if (modoEdicion) salirDeEdicion();
			ruta = nueva;
			desde = 0;
			cache = undefined;
			markdown = undefined;
			lineasDiff = undefined;
			cambioActual = undefined;
			textoPropio = undefined;
			selVista = undefined;
			mensaje = "";
			huellaAbierta = huellaDe(nueva);
			try {
				if (statSync(nueva).size > TAMANO_MAXIMO) {
					aviso = "El archivo es muy grande para mostrarlo aquí. Ábrelo desde la carpeta.";
					return;
				}
				const texto = readFileSync(nueva, "utf8");
				if (texto.includes("\u0000")) {
					aviso = "Este archivo no es de texto (por ejemplo, un PDF o una imagen). Ábrelo desde la carpeta.";
					return;
				}
				const ext = extname(nueva).toLowerCase();
				const contenido = ext === ".md" || ext === ".markdown"
					? texto
					: "```" + (LENGUAJES[ext] ?? "") + "\n" + texto.replace(/```/g, "ʼʼʼ") + "\n```";
				markdown = new Markdown(contenido, 1, 0, getMarkdownTheme());
			} catch {
				aviso = "No se pudo leer el archivo.";
			}
		},
		abrirTexto(t) {
			if (hayCambios()) {
				mensaje = "Tienes cambios sin guardar: Ctrl+S para guardar o Esc para salir.";
				return;
			}
			if (modoEdicion) salirDeEdicion();
			const mismo = textoPropio?.id === t.id;
			ruta = undefined;
			if (!mismo) {
				desde = 0;
				selVista = undefined;
				mensaje = "";
			}
			cache = undefined;
			lineasDiff = undefined;
			cambioActual = undefined;
			textoPropio = { id: t.id, titulo: t.titulo, subtitulo: t.subtitulo };
			markdown = new Markdown(t.markdown, 1, 0, getMarkdownTheme());
			tui.requestRender();
		},
		textoAbierto: () => textoPropio?.id,
		recargarSiCambio() {
			if (!ruta || textoPropio || lineasDiff || modoEdicion) return false;
			const ahora = huellaDe(ruta);
			if (ahora === huellaAbierta) return false;
			const posicion = desde;
			visor.abrir(ruta);
			desde = posicion;
			tui.requestRender();
			return true;
		},
		abrirCambios(cambio: Cambio, otra?: { titulo: string; obtener: () => Promise<string | undefined> }) {
			if (hayCambios()) {
				mensaje = "Tienes cambios sin guardar: Ctrl+S para guardar o Esc para salir.";
				return;
			}
			if (modoEdicion) salirDeEdicion();
			ruta = cambio.ruta;
			desde = 0;
			cache = undefined;
			markdown = undefined;
			lineasDiff = undefined;
			selVista = undefined;
			mensaje = "";
			textoPropio = undefined;
			cambioActual = cambio;
			tituloCambios = otra?.titulo ?? "CAMBIOS DESDE EL ÚLTIMO COMMIT";
			aviso = "Cargando los cambios…";
			void (otra ? otra.obtener() : diferencias(raiz, cambio)).then((texto) => {
				if (cambioActual !== cambio) return;
				if (texto === undefined) aviso = "Los cambios son muy grandes o no se pudieron leer. Usa " + BOTON_COMPLETO + ".";
				else {
					const filas = formatearDiff(texto);
					if (filas.length) lineasDiff = filas;
					else aviso = "Sin diferencias de texto (puede ser un archivo binario o solo un cambio de permisos).";
				}
				cache = undefined;
				tui.requestRender();
			});
		},
		editando: () => modoEdicion,
		hayCambios,
		copiarSeleccionDeVista() {
			const texto = textoSeleccionVista();
			if (!texto) return false;
			void copyToClipboard(texto);
			selVista = undefined;
			mensaje = "Copiado.";
			tui.requestRender();
			return true;
		},
		render(ancho: number): string[] {
			const nombre = ruta ? tema.bold(tema.fg("text", basename(ruta))) : "";
			const lugar = ruta ? "  " + tema.fg("dim", relative(raiz, ruta)) : "";
			const cabecera = modoEdicion
				? [
						"",
						" " + tema.fg("warning", "EDITANDO") + (hayCambios() ? tema.fg("warning", "  ●") : ""),
						" " + nombre + lugar,
						" " + tema.fg("dim", mensaje || "Ctrl+S guardar · Esc salir · Ctrl+Z deshacer · Ctrl+C copiar · Ctrl+X cortar · Ctrl+V pegar · Ctrl+A todo"),
					]
				: textoPropio
					? ["", " " + tema.fg("muted", textoPropio.titulo), " " + tema.bold(tema.fg("text", textoPropio.subtitulo)), mensaje ? " " + tema.fg("dim", mensaje) : ""]
				: cambioActual
					? [
							"",
							" " + tema.fg("muted", tituloCambios) + conteo(cambioActual),
							" " + nombre + "  " + tema.bold(tema.fg("accent", BOTON_COMPLETO)) + lugar,
							mensaje ? " " + tema.fg("dim", mensaje) : "",
						]
					: [
							"",
							" " + tema.fg("muted", "ARCHIVO"),
							ruta ? " " + nombre + (markdown ? "  " + tema.bold(tema.fg("accent", BOTON_EDITAR)) : "") + lugar : "",
							mensaje ? " " + tema.fg("dim", mensaje) : "",
						];
			const partida = cabecera.flatMap((l) => (l.startsWith(" ") && visibleWidth(l) > ancho ? wrapTextWithAnsi(l.slice(1), Math.max(10, ancho - 2)).map((p) => " " + p) : [l]));
			altoCabecera = partida.length;
			const cuerpo = modoEdicion ? renderEdicion(ancho) : renderVista(ancho);
			return [...partida, ...cuerpo].map((l) => pintarFila(l, ancho));
		},
		invalidate() {
			cache = undefined;
		},
		handleInput(data: string) {
			if (!modoEdicion) return;
			if (data.includes("\u001b[200~") || pegando !== undefined) {
				pegando = (pegando ?? "") + data.replace("\u001b[200~", "");
				const fin = pegando.indexOf("\u001b[201~");
				if (fin === -1) return;
				const texto = pegando.slice(0, fin);
				pegando = undefined;
				recordar();
				insertar(texto);
				seguirCursor = true;
				programarColor();
				tui.requestRender();
				return;
			}
			const shift = matchesKey(data, "shift+left") || matchesKey(data, "shift+right") || matchesKey(data, "shift+up") || matchesKey(data, "shift+down") ||
				matchesKey(data, "shift+home") || matchesKey(data, "shift+end") || matchesKey(data, "ctrl+shift+left") || matchesKey(data, "ctrl+shift+right");
			const vMover = (dv: number) => {
				const v = filaDeCursor() + dv;
				const actual = mapa[filaDeCursor()]!;
				const destino = mapa[Math.max(0, Math.min(mapa.length - 1, v))]!;
				return { linea: destino.linea, col: destino.desde + Math.min(destino.largo, cursor.col - actual.desde) };
			};
			const esEscritura = data.length > 0 && !data.startsWith("") && data >= " ";
			const modifica = matchesKey(data, "enter") || matchesKey(data, "tab") || matchesKey(data, "backspace") || matchesKey(data, "delete") ||
				(matchesKey(data, "ctrl+x") && !!seleccion()) || esEscritura;
			if (modifica && !(esEscritura && ultimaFueEscritura && data !== " ")) recordar();
			ultimaFueEscritura = esEscritura && data !== " ";
			seguirCursor = true;
			if (matchesKey(data, "ctrl+z")) {
				const previo = historial.pop();
				if (previo) { lineas = previo.lineas; cursor = previo.cursor; ancla = undefined; mensaje = "Deshecho."; }
			} else if (matchesKey(data, "escape")) {
				if (hayCambios() && !confirmarSalida) {
					confirmarSalida = true;
					mensaje = "Hay cambios sin guardar. Esc otra vez para salir sin guardar, Ctrl+S para guardar.";
				} else salirDeEdicion();
			} else if (matchesKey(data, "ctrl+s")) guardar();
			else if (matchesKey(data, "ctrl+c")) {
				const t = textoSeleccion();
				if (t) { void copyToClipboard(t); mensaje = "Copiado."; }
			} else if (matchesKey(data, "ctrl+x")) {
				const t = textoSeleccion();
				if (t) { void copyToClipboard(t); borrarSeleccion(); mensaje = "Cortado."; }
			} else if (matchesKey(data, "ctrl+a")) {
				ancla = { linea: 0, col: 0 };
				cursor = { linea: lineas.length - 1, col: lineas[lineas.length - 1]!.length };
			} else if (matchesKey(data, "enter")) insertar("\n");
			else if (matchesKey(data, "tab")) insertar("    ");
			else if (matchesKey(data, "backspace")) {
				if (!borrarSeleccion()) {
					if (cursor.col > 0) {
						const l = lineas[cursor.linea]!;
						lineas[cursor.linea] = l.slice(0, cursor.col - 1) + l.slice(cursor.col);
						cursor = { linea: cursor.linea, col: cursor.col - 1 };
					} else if (cursor.linea > 0) {
						const col = lineas[cursor.linea - 1]!.length;
						lineas[cursor.linea - 1] += lineas[cursor.linea]!;
						lineas.splice(cursor.linea, 1);
						cursor = { linea: cursor.linea - 1, col };
					}
				}
			} else if (matchesKey(data, "delete")) {
				if (!borrarSeleccion()) {
					const l = lineas[cursor.linea]!;
					if (cursor.col < l.length) lineas[cursor.linea] = l.slice(0, cursor.col) + l.slice(cursor.col + 1);
					else if (cursor.linea < lineas.length - 1) {
						lineas[cursor.linea] = l + lineas[cursor.linea + 1]!;
						lineas.splice(cursor.linea + 1, 1);
					}
				}
			} else if (matchesKey(data, "ctrl+left") || matchesKey(data, "ctrl+shift+left")) mover(palabra(cursor, -1), shift);
			else if (matchesKey(data, "ctrl+right") || matchesKey(data, "ctrl+shift+right")) mover(palabra(cursor, 1), shift);
			else if (matchesKey(data, "left") || matchesKey(data, "shift+left")) {
				const sel = seleccion();
				if (sel && !shift) mover(sel[0], false);
				else mover(cursor.col > 0 ? { linea: cursor.linea, col: cursor.col - 1 } : limitar({ linea: cursor.linea - 1, col: Infinity }), shift);
			} else if (matchesKey(data, "right") || matchesKey(data, "shift+right")) {
				const sel = seleccion();
				if (sel && !shift) mover(sel[1], false);
				else mover(cursor.col < lineas[cursor.linea]!.length ? { linea: cursor.linea, col: cursor.col + 1 } : limitar({ linea: cursor.linea + 1, col: 0 }), shift);
			} else if (matchesKey(data, "up") || matchesKey(data, "shift+up")) mover(vMover(-1), shift);
			else if (matchesKey(data, "down") || matchesKey(data, "shift+down")) mover(vMover(1), shift);
			else if (matchesKey(data, "home") || matchesKey(data, "shift+home")) mover({ linea: cursor.linea, col: 0 }, shift);
			else if (matchesKey(data, "end") || matchesKey(data, "shift+end")) mover({ linea: cursor.linea, col: lineas[cursor.linea]!.length }, shift);
			else if (matchesKey(data, "pageUp")) mover(vMover(-alto()), false);
			else if (matchesKey(data, "pageDown")) mover(vMover(alto()), false);
			else if (data.length > 0 && !data.startsWith("\u001b") && data >= " ") insertar(data);
			else return;
			if (!matchesKey(data, "escape")) confirmarSalida = false;
			if (!matchesKey(data, "ctrl+c") && !matchesKey(data, "ctrl+x") && !matchesKey(data, "escape") && !matchesKey(data, "ctrl+z")) mensaje = "";
			if (modoEdicion) programarColor();
			tui.requestRender();
		},
		handleMouse(evento: TuiMouseEvent) {
			const fila = evento.y - altoCabecera;
			if (evento.type === "wheel" && evento.wheelDelta) {
				const total = modoEdicion ? mapa.length : cache?.lineas.length ?? 0;
				desde = Math.max(0, Math.min(Math.max(0, total - 5), desde + evento.wheelDelta * 3));
				return { handled: true, render: true };
			}
			if (evento.button !== "left" && evento.type !== "drag" && evento.type !== "release") return undefined;
			if (!modoEdicion && evento.type === "click" && evento.y === 2 && ruta && cambioActual) {
				const inicio = 1 + visibleWidth(basename(ruta)) + 2;
				if (evento.x >= inicio && evento.x < inicio + BOTON_COMPLETO.length) {
					visor.abrir(ruta);
					return { handled: true, render: true };
				}
			}
			if (!modoEdicion && evento.type === "click" && evento.y === 2 && ruta && markdown) {
				const inicio = 1 + visibleWidth(basename(ruta)) + 2;
				if (evento.x >= inicio && evento.x < inicio + BOTON_EDITAR.length) {
					entrarEnEdicion();
					return { handled: true, render: true };
				}
			}
			if (modoEdicion) {
				if (fila < 0) return { handled: true };
				const pos = posDesdePantalla(evento.x, fila);
				if (evento.type !== "release") { seguirCursor = true; ultimaFueEscritura = false; }
				if (evento.type === "press") { cursor = pos; ancla = { ...pos }; arrastrando = true; tui.setFocus(visor); }
				else if (evento.type === "drag" && arrastrando) cursor = pos;
				else if (evento.type === "release") { arrastrando = false; if (ancla && comparar(ancla, cursor) === 0) ancla = undefined; }
				else if (evento.type === "click") { cursor = pos; ancla = undefined; }
				return { handled: true, render: true };
			}
			if (!cache || fila < 0) return { handled: true };
			const f = Math.max(0, Math.min(cache.lineas.length - 1, desde + fila));
			const col = Math.max(0, Math.min(sinFormato(cache.lineas[f] ?? "").length, evento.x));
			if (evento.type === "press") { selVista = { a: { linea: f, col }, b: { linea: f, col } }; arrastrando = true; mensaje = ""; }
			else if (evento.type === "drag" && arrastrando && selVista) selVista.b = { linea: f, col };
			else if (evento.type === "release") { arrastrando = false; if (selVista && comparar(selVista.a, selVista.b) === 0) selVista = undefined; else if (selVista) mensaje = "Ctrl+C para copiar la selección."; }
			else if (evento.type === "click") selVista = undefined;
			return { handled: true, render: true };
		},
	};
	return visor;
}
