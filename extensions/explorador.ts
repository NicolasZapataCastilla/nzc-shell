import { conUnaVez, reservar } from "../lib/una-vez.ts";
import { CustomEditor, type ExtensionAPI, type ExtensionContext, type ReadonlyFooterDataProvider } from "@earendil-works/pi-coding-agent";
import { ALTO_BARRA, crearBarra, type DatosBarra } from "../lib/barra.ts";
import { ALTO_CABECERA, crearCabecera, type AccionCabecera } from "../lib/cabecera.ts";
import { claveDeVentana, consumoDe, consumos, ventanasParaLaBarra, vigilarConsumos } from "../lib/cuentas/consumo.ts";
import { anotarCabeceras, esSuscripcion, nombreDeLaCuenta, vigilarLectores } from "../lib/cuentas/lectores.ts";
import { cuentaDelModelo, cuentasDeModelos, nombresDeModelos } from "../lib/modelos-por-cuenta.ts";
import { modelosRecientes } from "../lib/modelos-recientes.ts";
import { filasDeCuentas } from "../lib/cuentas/resumen.ts";
import { archivosDeCommit, diferenciaDeCommit, hace, vigilarGit, type ArchivoDeCommit, type Cambio, type EstadoGit, type Letra } from "../lib/git.ts";
import { guardarDiseno, leerDiseno } from "../lib/diseno.ts";
import { elegir as elegirConDetalle, elegirConMouse } from "../lib/selector.ts";
import { acciones } from "../lib/acciones.ts";
import { dictadoDisponible } from "../lib/dictado.ts";
import { nombreVisible, renglonMemoria, sinCodigo } from "../lib/integraciones.ts";
import { alCambiarPruebas, CARPETA_REPORTE, configuracionDe, corriendo, correrRecetas, grabando, lineaResultado, raizProyecto, resultadoEnMarkdown, ultimoResultado, type Resultado } from "../lib/pruebas.ts";
import { pathToFileURL } from "node:url";
import { abrirEnNavegador, completarPuertos, duracionCorta, leerProcesos, vigilarProcesos, vistaDeSalida, type Proceso } from "../lib/procesos.ts";
import { Container, CURSOR_MARKER, decodeKittyPrintable, matchesKey, sliceByColumn, truncateToWidth, visibleWidth, wrapTextWithAnsi, type Component, type TUI, type TuiMouseEvent } from "@earendil-works/pi-tui";
import { spawn } from "node:child_process";
import { existsSync, readdirSync } from "node:fs";
import { hostname } from "node:os";
import { basename, join } from "node:path";
import { destinoMemoria, esCarpetaDeProyecto, FICHA_DE_PROYECTO } from "../memoriam/pi/capa/memoria.ts";
import { leerAccesos, ultimoAcceso } from "../lib/accesos.ts";
import { estaOculto, etiquetaDelProyecto, ocultarProyecto, vistaDeProyectos } from "../lib/espacios-lista.ts";

const sinCodigoSesion = <T extends { proyecto?: string }>(s: T): T => (s.proyecto ? { ...s, proyecto: sinCodigo(s.proyecto) } : s);
import { crearVisor } from "../lib/visor.ts";
import { ocultarHerramientas } from "../lib/proceso.ts";
import { ventanasDeTextoEnEspanol } from "../lib/ventanas-de-texto.ts";
import { anotarSesion, circulo, dejarHerencia, detallesEnMarkdown, etiquetaDe, leerDetalles, leerSesiones, saltarA, tituloDe, vigilarSesiones, type EstadoSesion } from "../lib/sesiones.ts";
import { borrarSeleccionDelCuadro } from "../lib/borrar-seleccion.ts";
import { leerGithub, leerPedidos, type DatosPR } from "../lib/pr.ts";
import { armarPanel, leerCadaTanto, leerPropositos, nombreEnProyecto, propositosDelProyecto, SIN_PROYECTO, type ColumnaPanel, type PropositoVisto } from "../lib/panel-proyectos.ts";
import { listarProyectos, type Proyecto } from "../lib/proyectos.ts";
import { diferenciaDeArchivo, motivoNoApto, repoAjeno } from "../lib/puntos.ts";
import { redactSecrets } from "../memoriam/pi/private-redaction.js";
import { alCambiarModo, elegirModo, modo } from "../lib/modo.ts";
import { registradosDe, renglonesMcp, servidoresMcp } from "../lib/mcp.ts";
import { ESFUERZO_EN_PALABRAS } from "../lib/configuracion.ts";
import { PUESTOS_DEL_NIVEL } from "../lib/niveles.ts";
import { type FilaVista, modeloCorto as modeloDelPuesto, saltoCorto, topeCorto } from "../lib/orquestacion.ts";
import type { Recuerdo } from "../lib/memoria-vista.ts";
import { textoConsumo, VIA_CORTA } from "../lib/postulantes.ts";
import { textoDelAcompanamiento, textoDeSobreTi } from "../lib/persona.ts";
import { esLocal, MAX_RESPALDO } from "../lib/reparto.ts";
import { type TableroVigente, tableroAunALaVista, vistaDelTablero } from "../lib/tablero-de-tareas.ts";

import { partirConDerecha } from "../lib/partir-con-derecha.ts";
import { ALTO_MINIMO_ABAJO, ALTO_MINIMO_ARRIBA, altoDeAbajo, ventanaDeFilas } from "../lib/alto-del-recuadro.ts";
import { ANCHO_MINIMO, ANCHO_MINIMO_VISOR, anchosDelPanel, CHAT_MINIMO, EXPLORADOR_MAXIMO, EXPLORADOR_MINIMO, VISOR_MINIMO } from "../lib/anchos-del-panel.ts";

const NODE = Symbol.for("@earendil-works/pi-tui/layout-node");
const ANCHO = 46;
const SEPARACION = 1;
const ANCHO_CHAT = Number(process.env.OA_ANCHO_CHAT ?? 64);
const TITULO_VIGENTE = Symbol.for("nzc.titulo-vigente");
const IGNORAR = new Set([".git", "node_modules", ".engram", ".propositos", ".memoriam", ".memoria"]);
const PLEGADAS_DE_FABRICA = ["cambios", "historia", "puntos", "mem-sobre-ti", "mem-wiki", "orq-postulantes"];
const MAX_RENGLONES = 8;
const COLOR_LETRA: Record<Letra, string> = { M: "warning", U: "success", A: "success", D: "error", R: "accent" };

function tableroVigente(): TableroVigente | undefined {
	const t = (globalThis as { [k: symbol]: { tablero?: TableroVigente } | undefined })[Symbol.for("organizacion-agentica.subagentes")]?.tablero;
	return tableroAunALaVista(t) ? t : undefined;
}

type Nodo = { [NODE]?: () => unknown; handleMouse?: Component["handleMouse"] } & Component;
type Pantalla = TUI & { mode?: string; layoutRoot?: Nodo };
type Fila = { nombre: string; ruta: string; esCarpeta: boolean; nivel: number };
type Tema = { fg(rol: string, texto: string): string; bg(rol: string, texto: string): string; bold(texto: string): string };

function leerCarpeta(ruta: string): { nombre: string; esCarpeta: boolean }[] {
	try {
		return readdirSync(ruta, { withFileTypes: true })
			.filter((e) => !IGNORAR.has(e.name) && !(e.name === FICHA_DE_PROYECTO && esCarpetaDeProyecto(ruta)))
			.map((e) => ({ nombre: e.name, esCarpeta: e.isDirectory() }))
			.sort((a, b) => (a.esCarpeta === b.esCarpeta ? a.nombre.localeCompare(b.nombre, "es") : a.esCarpeta ? -1 : 1));
	} catch {
		return [];
	}
}

export type Renglon = { texto: string; derecha?: string; alClic?: () => void };
export type Seccion = { id: string; titulo: string; ayuda?: string; contador?: string; renglones: () => Renglon[] };

export const PESTANAS = [
	{ id: "archivos", nombre: "ARCHIVOS", corto: "ARCH" },
	{ id: "memoria", nombre: "MEMORIA", corto: "MEM" },
	{ id: "git", nombre: "GIT", corto: "GIT" },
	{ id: "pr", nombre: "UNIR", corto: "UNIR" },
	{ id: "orquestacion", nombre: "ORQUESTACIÓN", corto: "ORQ" },
] as const;
export type IdPestana = (typeof PESTANAS)[number]["id"];
export const PESTANAS_ABAJO = [
	{ id: "main", nombre: "MAIN", corto: "MAIN" },
	{ id: "proyectos", nombre: "PROYECTOS", corto: "PROY" },
] as const;
export type IdAbajo = (typeof PESTANAS_ABAJO)[number]["id"];
export type Cuerpo = { subtitulo: string; boton?: Renglon; secciones?: Seccion[]; renglones?: Renglon[] };

function crearExplorador(
	raiz: string,
	tui: TUI,
	tema: Tema,
	alAbrir: (ruta: string) => void,
	estadoGit: () => EstadoGit | undefined,
	abajoDe: (id: IdAbajo) => Cuerpo,
	plegadas: Set<string>,
	alPlegar: () => void,
	pestanaInicial: IdPestana,
	alCambiarPestana: (id: IdPestana) => void,
	cuerpoDe: (id: IdPestana) => Cuerpo,
	altoAbajoElegido: () => number | undefined,
	abajoInicial: IdAbajo,
	alCambiarAbajo: (id: IdAbajo) => void,
	marcaDe: (id: IdAbajo) => string | undefined,
): Component & { recargar(): void; elegir(ruta: string): void; pestana(id: IdPestana): void; abajo(id: IdAbajo): void; divisoria(): number; apuntar(x: number, y: number): void; esBoton(x: number, y: number): boolean } {
	let divisoria = 0;
	let pestanaAbajo: IdAbajo = abajoInicial;
	let zonasAbajo: { desde: number; hasta: number; id: IdAbajo }[] = [];
	let desdeAbajo = 0;
	let filasAbajo = 0;
	const abiertas = new Set<string>([raiz]);
	const proyecto = etiquetaDelProyecto(raiz, destinoMemoria(raiz));
	let pestana: IdPestana = pestanaInicial;
	const desdePorPestana = new Map<IdPestana, number>();
	let zonasPestanas: { desde: number; hasta: number; id: IdPestana }[] = [];
	let clicsCuerpo = new Map<number, () => void>();
	let botonesCuerpo = new Set<number>();
	let botonesAbajo = new Set<number>();
	let filasCuerpo = 0;
	let elegido: string | undefined;
	let desde = 0;
	let filas: Fila[] = [];

	const recorrer = (ruta: string, nivel: number) => {
		for (const e of leerCarpeta(ruta)) {
			const r = join(ruta, e.nombre);
			filas.push({ nombre: e.nombre, ruta: r, esCarpeta: e.esCarpeta, nivel });
			if (e.esCarpeta && abiertas.has(r)) recorrer(r, nivel + 1);
		}
	};
	const actualizar = () => {
		filas = [];
		recorrer(raiz, 0);
	};
	actualizar();

	const ENCABEZADO = 6;
	let altoSubtitulo = 1;
	const filaDelSubtitulo = () => ENCABEZADO - 1 + (pestana === "archivos" && proyecto ? 2 : 0);
	const encabezado = () => filaDelSubtitulo() + altoSubtitulo;
	const pintar = (texto: string, ancho: number) => {
		const corto = truncateToWidth(texto, ancho, "…");
		return tema.bg("customMessageBg", corto + " ".repeat(Math.max(0, ancho - visibleWidth(corto))));
	};
	const pintarConDerecha = (texto: string, derecha: string, ancho: number) => {
		if (!derecha) return pintar(texto, ancho);
		const w = visibleWidth(derecha);
		const corto = truncateToWidth(texto, Math.max(1, ancho - w - 2), "…");
		return tema.bg("customMessageBg", corto + " ".repeat(Math.max(1, ancho - 1 - w - visibleWidth(corto))) + derecha + " ");
	};
	const envolver = (sangria: string, texto: string, derecha: string, ancho: number): string[] => partirConDerecha(sangria, texto, derecha, ancho).map((p) => pintarConDerecha(p.izquierda, p.derecha, ancho));
	const colorDe = (l: Letra) => COLOR_LETRA[l];

	let clics = new Map<number, () => void>();
	let altoListaActual = 0;

	type FilaPanel = { linea: string; clic?: () => void; boton?: boolean };
	const filasDeSecciones = (lista: Seccion[], ancho: number, tope: boolean): FilaPanel[] => {
		const filas: FilaPanel[] = [];
		for (const s of lista) {
			const plegada = plegadas.has(s.id);
			filas.push({ linea: pintar(" " + tema.fg("border", "─".repeat(Math.max(0, ancho - 2))), ancho) });
			const titulo = tema.fg("accent", plegada ? "▸ " : "▾ ") + tema.fg("muted", s.titulo) + (s.ayuda ? tema.fg("dim", " · " + s.ayuda) : "");
			const plegar = () => {
				if (plegadas.has(s.id)) plegadas.delete(s.id);
				else plegadas.add(s.id);
				alPlegar();
			};
			for (const linea of envolver(" ", titulo, s.contador ? tema.fg("muted", s.contador) : "", ancho)) filas.push({ linea, boton: true, clic: plegar });
			if (plegada) continue;
			const renglones = s.renglones();
			const visibles = tope && renglones.length > MAX_RENGLONES ? MAX_RENGLONES - 1 : renglones.length;
			for (const x of renglones.slice(0, visibles)) {
				if (!x.derecha && !x.alClic && visibleWidth(x.texto) > ancho - 4) {
					for (const parte of wrapTextWithAnsi(x.texto, Math.max(10, ancho - 4))) filas.push({ linea: pintar("   " + parte, ancho) });
				} else for (const linea of envolver("   ", x.texto, x.derecha ?? "", ancho)) filas.push({ linea, clic: x.alClic });
			}
			if (renglones.length > visibles) filas.push({ linea: pintar("   " + tema.fg("dim", `… y ${renglones.length - visibles} más`), ancho) });
		}
		return filas;
	};

	type Pestana<T> = { id: T; nombre: string; corto: string; marca?: string };
	const ALTO_PESTANAS = 3;
	const filaDePestanas = <T,>(lista: readonly Pestana<T>[], activa: T, ancho: number): { lineas: string[]; zonas: { desde: number; hasta: number; id: T }[] } => {
		const largoDe = (p: Pestana<T>, corto: boolean, relleno: number) => (corto ? p.corto : p.nombre).length + (p.marca ? 2 : 0) + 2 * relleno + 2;
		const largo = (corto: boolean, relleno: number) => 1 + lista.reduce((s, p) => s + largoDe(p, corto, relleno), 0);
		const opciones: [boolean, number][] = [[false, 1], [false, 0], [true, 1], [true, 0]];
		const [cortos, relleno] = opciones.find(([c, r]) => largo(c, r) <= ancho) ?? [true, 0];
		const espacio = " ".repeat(relleno);
		let arriba = " ";
		let medio = " ";
		let abajo = " ";
		let columna = 1;
		const zonas: { desde: number; hasta: number; id: T }[] = [];
		for (const p of lista) {
			const nombre = cortos ? p.corto : p.nombre;
			const w = largoDe(p, cortos, relleno);
			zonas.push({ desde: columna, hasta: columna + w, id: p.id });
			const activaEsta = p.id === activa;
			const borde = (t: string) => tema.fg(activaEsta ? "accent" : "border", t);
			const etiqueta = activaEsta ? tema.bold(tema.fg("accent", nombre)) : tema.fg("muted", nombre);
			arriba += borde("╭" + "─".repeat(w - 2) + "╮");
			medio += borde("│") + espacio + etiqueta + (p.marca ? " " + p.marca : "") + espacio + borde("│");
			abajo += borde("╰" + "─".repeat(w - 2) + "╯");
			columna += w;
		}
		return { lineas: [pintar(arriba, ancho), pintar(medio, ancho), pintar(abajo, ancho)], zonas };
	};

	const avisoDictado = (ancho: number): string[] => {
		if (!dictadoDisponible() || ancho < 12) return [];
		const interior = ancho - 3;
		const borde = (t: string) => tema.fg("border", t);
		const medio = wrapTextWithAnsi("Dictar por voz: Ctrl+Espacio", interior - 2).map((texto) => {
			const relleno = " ".repeat(Math.max(0, interior - 2 - visibleWidth(texto)));
			return pintar(" " + borde("│") + " " + tema.fg("muted", texto) + relleno + " " + borde("│"), ancho);
		});
		return [pintar(" " + borde("╭" + "─".repeat(interior) + "╮"), ancho), ...medio, pintar(" " + borde("╰" + "─".repeat(interior) + "╯"), ancho)];
	};

	const filasDeAbajo = (ancho: number): FilaPanel[] => {
		const cuerpo = abajoDe(pestanaAbajo);
		const todas: FilaPanel[] = cuerpo.secciones ? filasDeSecciones(cuerpo.secciones, ancho, false) : [{ linea: pintar("", ancho) }];
		for (const x of cuerpo.renglones ?? []) for (const linea of envolver(" ", x.texto, x.derecha ?? "", ancho)) todas.push({ linea, clic: x.alClic });
		return todas;
	};

	const dibujarAbajo = (ancho: number, maximo: number, todas: FilaPanel[]): string[] => {
		const r: string[] = [];
		const aviso = avisoDictado(ancho);
		clics = new Map();
		botonesAbajo = new Set();
		const fila = filaDePestanas(PESTANAS_ABAJO.map((p) => ({ ...p, marca: marcaDe(p.id) })), pestanaAbajo, ancho);
		zonasAbajo = fila.zonas;
		r.push(pintar("", ancho), ...fila.lineas);
		filasAbajo = todas.length;
		const lugar = Math.max(0, maximo - 1 - ALTO_PESTANAS - aviso.length);
		const ventana = ventanaDeFilas(todas.length, lugar, desdeAbajo, ancho);
		desdeAbajo = ventana.desde;
		for (const f of todas.slice(ventana.desde, ventana.hasta)) {
			if (f.clic) clics.set(r.length, f.clic);
			if (f.boton) botonesAbajo.add(r.length);
			r.push(f.linea);
		}
		if (ventana.aviso) {
			const paso = Math.max(1, ventana.hasta - ventana.desde);
			const bajar = ventana.hasta < todas.length;
			clics.set(r.length, () => {
				desdeAbajo = bajar ? desdeAbajo + paso : 0;
			});
			r.push(pintar(" " + tema.fg("dim", ventana.aviso), ancho));
		}
		if (aviso.length) {
			while (r.length < maximo - aviso.length) r.push(pintar("", ancho));
			r.push(...aviso);
		}
		return r;
	};

	const dibujarPestanas = (ancho: number): string[] => {
		const fila = filaDePestanas(PESTANAS, pestana, ancho);
		zonasPestanas = fila.zonas;
		return fila.lineas;
	};

	let botonSubtitulo: { desde: number; alClic: () => void } | undefined;
	const filaSubtitulo = (texto: string, boton: Renglon | undefined, ancho: number): string[] => {
		botonSubtitulo = undefined;
		const izquierda = tema.bold(tema.fg("text", texto));
		if (boton?.alClic) botonSubtitulo = { desde: ancho - 1 - visibleWidth(boton.texto), alClic: boton.alClic };
		return envolver(" ", izquierda, boton?.texto ?? "", ancho);
	};

	const filasDelCuerpo = (cuerpo: Cuerpo, ancho: number): FilaPanel[] => {
		const filas: FilaPanel[] = [];
		filas.push(...(cuerpo.secciones ? filasDeSecciones(cuerpo.secciones, ancho, false) : [{ linea: pintar("", ancho) }]));
		for (const x of cuerpo.renglones ?? []) {
			if (!x.derecha && !x.alClic) for (const parte of wrapTextWithAnsi(x.texto, Math.max(10, ancho - 2))) filas.push({ linea: pintar(" " + parte, ancho) });
			else for (const linea of envolver(" ", x.texto, x.derecha ?? "", ancho)) filas.push({ linea, clic: x.alClic });
		}
		return filas;
	};

	const dibujarCuerpo = (filas: FilaPanel[], ancho: number, alto: number, primeraFila: number): string[] => {
		filasCuerpo = filas.length;
		const ventana = ventanaDeFilas(filas.length, alto, desdePorPestana.get(pestana) ?? 0, ancho);
		desdePorPestana.set(pestana, ventana.desde);
		clicsCuerpo = new Map();
		botonesCuerpo = new Set();
		const r = filas.slice(ventana.desde, ventana.hasta).map((f, i) => {
			if (f.clic) clicsCuerpo.set(primeraFila + i, f.clic);
			if (f.boton) botonesCuerpo.add(primeraFila + i);
			return f.linea;
		});
		if (ventana.aviso) {
			const paso = Math.max(1, ventana.hasta - ventana.desde);
			const bajar = ventana.hasta < filas.length;
			const actual = pestana;
			clicsCuerpo.set(primeraFila + r.length, () => {
				desdePorPestana.set(actual, bajar ? (desdePorPestana.get(actual) ?? 0) + paso : 0);
			});
			r.push(pintar(" " + tema.fg("dim", ventana.aviso), ancho));
		}
		return r;
	};

	let apuntado: { x: number; y: number; hacer: () => boolean } | undefined;
	const accionEn = (x: number, y: number): (() => boolean) => {
		if (y >= 1 && y <= ALTO_PESTANAS) {
			const zona = zonasPestanas.find((z) => x >= z.desde && x < z.hasta);
			return () => {
				if (zona && zona.id !== pestana) {
					pestana = zona.id;
					alCambiarPestana(pestana);
				}
				return true;
			};
		}
		if (y >= divisoria + 2 && y <= divisoria + 1 + ALTO_PESTANAS) {
			const zona = zonasAbajo.find((z) => x >= z.desde && x < z.hasta);
			return () => {
				if (zona && zona.id !== pestanaAbajo) {
					pestanaAbajo = zona.id;
					desdeAbajo = 0;
					alCambiarAbajo(pestanaAbajo);
				}
				return true;
			};
		}
		const accion = y === filaDelSubtitulo() && botonSubtitulo && x >= botonSubtitulo.desde ? botonSubtitulo.alClic : (clics.get(y) ?? (pestana !== "archivos" ? clicsCuerpo.get(y) : undefined));
		if (accion)
			return () => {
				accion();
				return true;
			};
		if (pestana !== "archivos") return () => false;
		const fila = y >= encabezado() && y - encabezado() < altoListaActual ? filas[desde + y - encabezado()] : undefined;
		return () => {
			if (fila?.esCarpeta) {
				if (abiertas.has(fila.ruta)) abiertas.delete(fila.ruta);
				else abiertas.add(fila.ruta);
				actualizar();
			} else if (fila) {
				elegido = fila.ruta;
				alAbrir(fila.ruta);
			}
			return true;
		};
	};

	return {
		render(ancho: number): string[] {
			const alto = Math.max(1, (tui.terminal?.rows ?? 40) - 1);
			const altoElegido = altoAbajoElegido();
			const todasAbajo = filasDeAbajo(ancho);
			const cuerpo = pestana === "archivos" ? undefined : cuerpoDe(pestana);
			const filasArriba = cuerpo ? filasDelCuerpo(cuerpo, ancho) : undefined;
			const subtitulo = filaSubtitulo(cuerpo ? cuerpo.subtitulo : "▾ " + basename(raiz), cuerpo?.boton, ancho);
			altoSubtitulo = subtitulo.length;
			const necesarioArriba = encabezado() + (filasArriba ? filasArriba.length : filas.length);
			const tope = altoDeAbajo(alto, 1 + ALTO_PESTANAS + avisoDictado(ancho).length + todasAbajo.length, necesarioArriba, altoElegido);
			const recuadroAbajo = dibujarAbajo(ancho, tope, todasAbajo);
			if (altoElegido !== undefined) while (recuadroAbajo.length < tope) recuadroAbajo.push(pintar("", ancho));
			const marca = "━━━━";
			const margen = Math.max(0, Math.floor((ancho - marca.length) / 2));
			const separadora = " ".repeat(margen) + tema.fg("dim", marca) + " ".repeat(Math.max(0, ancho - margen - marca.length));
			const abajo = [separadora, ...recuadroAbajo];
			const estado = estadoGit();
			const lineas = [
				pintar("", ancho),
				...dibujarPestanas(ancho),
				pintar("", ancho),
				...(pestana === "archivos" && proyecto ? [pintar(" " + tema.fg("dim", proyecto ?? ""), ancho), pintar("", ancho)] : []),
				...subtitulo,
			];
			const altoLista = Math.max(1, alto - encabezado() - abajo.length);
			altoListaActual = altoLista;
			if (cuerpo && filasArriba) {
				lineas.push(...dibujarCuerpo(filasArriba, ancho, altoLista, encabezado()));
				while (lineas.length < alto - abajo.length) lineas.push(pintar("", ancho));
				divisoria = lineas.length;
				clics = new Map([...clics].map(([k, v]) => [k + divisoria + 1, v]));
				botonesAbajo = new Set([...botonesAbajo].map((k) => k + divisoria + 1));
				lineas.push(...abajo);
				return lineas;
			}
			for (const f of filas.slice(desde, desde + altoLista)) {
				const sangria = "  ".repeat(f.nivel + 1);
				const icono = f.esCarpeta ? (abiertas.has(f.ruta) ? "▾ " : "▸ ") : "  ";
				const letra = f.esCarpeta ? estado?.carpetas.get(f.ruta) : estado?.porRuta.get(f.ruta);
				const color = letra ? colorDe(letra) : f.esCarpeta ? "accent" : f.nombre.toLowerCase().endsWith(".md") ? "text" : "muted";
				const nombre = f.ruta === elegido ? tema.bold(tema.fg("accent", f.nombre)) : tema.fg(color, f.nombre);
				const marca = f.ruta === elegido ? tema.fg("accent", "▎") : " ";
				const derecha = letra ? tema.fg(colorDe(letra), f.esCarpeta ? "•" : letra) : "";
				lineas.push(pintarConDerecha(marca + sangria + tema.fg(f.esCarpeta ? "accent" : "dim", icono) + nombre, derecha, ancho));
			}
			while (lineas.length < alto - abajo.length) lineas.push(pintar("", ancho));
			divisoria = lineas.length;
			clics = new Map([...clics].map(([k, v]) => [k + divisoria + 1, v]));
			botonesAbajo = new Set([...botonesAbajo].map((k) => k + divisoria + 1));
			lineas.push(...abajo);
			return lineas;
		},
		divisoria: () => divisoria,
		esBoton(x: number, y: number): boolean {
			if (y >= 1 && y <= ALTO_PESTANAS) return true;
			if (y >= divisoria + 2 && y <= divisoria + 1 + ALTO_PESTANAS) return true;
			if (y === filaDelSubtitulo() && botonSubtitulo && x >= botonSubtitulo.desde) return true;
			if (botonesAbajo.has(y)) return true;
			return pestana !== "archivos" && botonesCuerpo.has(y);
		},
		invalidate() {},
		handleMouse(evento: TuiMouseEvent) {
			if (evento.type === "wheel" && evento.wheelDelta) {
				if (evento.y > divisoria) {
					desdeAbajo = Math.max(0, Math.min(Math.max(0, filasAbajo - 3), desdeAbajo + evento.wheelDelta));
					return { handled: true, render: true };
				}
				if (pestana !== "archivos") {
					const actual = desdePorPestana.get(pestana) ?? 0;
					desdePorPestana.set(pestana, Math.max(0, Math.min(Math.max(0, filasCuerpo - 5), actual + evento.wheelDelta)));
					return { handled: true, render: true };
				}
				desde = Math.max(0, Math.min(Math.max(0, filas.length - 5), desde + evento.wheelDelta));
				return { handled: true, render: true };
			}
			if (evento.type !== "click" || evento.button !== "left") return undefined;
			const hacer = apuntado?.x === evento.x && apuntado.y === evento.y ? apuntado.hacer : accionEn(evento.x, evento.y);
			apuntado = undefined;
			return { handled: true, render: hacer() };
		},
		apuntar(x: number, y: number) {
			apuntado = { x, y, hacer: accionEn(x, y) };
		},
		recargar: actualizar,
		elegir(ruta: string) {
			elegido = ruta;
		},
		pestana(id: IdPestana) {
			pestana = id;
			alCambiarPestana(id);
		},
		abajo(id: IdAbajo) {
			pestanaAbajo = id;
			desdeAbajo = 0;
			alCambiarAbajo(id);
		},
	};
}

type Entrada = { component: Nodo; basis?: unknown; grow?: number };
type Distribucion = { type?: string; entries?: Entrada[] };
function filasDebajo(root: Nodo, objetivo: Component, columnas: number): number {
	const alto = (e: Entrada) => (typeof e.basis === "number" ? e.basis : e.grow ? 0 : e.component.render(columnas).length);
	const contiene = (nodo: Distribucion): boolean =>
		!!nodo?.entries?.some((e) => e.component === objetivo || (typeof e.component[NODE] === "function" && contiene(e.component[NODE]!() as Distribucion)));
	const buscar = (nodo: Distribucion): number => {
		if (!nodo?.entries) return 0;
		for (let i = 0; i < nodo.entries.length; i++) {
			const e = nodo.entries[i]!;
			const dentro = e.component === objetivo || (typeof e.component[NODE] === "function" && contiene(e.component[NODE]!() as Distribucion));
			if (!dentro) continue;
			const debajo = nodo.type === "vstack" ? nodo.entries.slice(i + 1).reduce((s, x) => s + alto(x), 0) : 0;
			const sub = typeof e.component[NODE] === "function" ? buscar(e.component[NODE]!() as Distribucion) : 0;
			return debajo + sub;
		}
		return 0;
	};
	try {
		return buscar(root[NODE]!() as Distribucion);
	} catch {
		return 0;
	}
}

function filaSuperior(root: Nodo, objetivo: Component, columnas: number): number | undefined {
	const buscar = (nodo: Distribucion, y: number): number | undefined => {
		if (!nodo?.entries) return undefined;
		let fila = y;
		for (const e of nodo.entries) {
			if (e.component === objetivo) return fila;
			const sub = typeof e.component[NODE] === "function" ? buscar(e.component[NODE]!() as Distribucion, fila) : undefined;
			if (sub !== undefined) return sub;
			if (nodo.type === "vstack") {
				if (typeof e.basis === "number") fila += e.basis;
				else if (!e.grow) fila += e.component.render(columnas).length;
				else return undefined;
			}
		}
		return undefined;
	};
	try {
		return buscar(root[NODE]!() as Distribucion, 0);
	} catch {
		return undefined;
	}
}

type DatosPanel = { agentes: Renglon[]; cuentas: Renglon[]; integraciones: Renglon[][] };

function instalar(tui: TUI, tema: Tema, raiz: string, barra: Component, cabecera: Component, panel: () => DatosPanel): () => void {
	const pantalla = tui as Pantalla;
	const visor = crearVisor(tema, tui, raiz);
	let estado: EstadoGit | undefined;
	let gitLeido = false;

	const diseno = leerDiseno();
	let elegidoIzq = diseno.anchoExplorador ?? ANCHO;
	let elegidoDer = diseno.anchoChat ?? ANCHO_CHAT;
	let anchoIzq = elegidoIzq;
	let anchoDer = elegidoDer;
	const plegadas = new Set(diseno.plegadas ?? PLEGADAS_DE_FABRICA);
	plegadas.add("orq-postulantes");
	let panelOculto = diseno.panelOculto === true;
	let altoAbajo: number | undefined = diseno.altoAbajo;
	const guardar = () => guardarDiseno({ anchoExplorador: elegidoIzq, anchoChat: elegidoDer, plegadas: [...plegadas], panelOculto, altoAbajo });
	acciones().panel = (oculto) => {
		panelOculto = oculto;
		guardar();
		tui.requestRender();
	};
	acciones().panelOculto = () => panelOculto;
	const inicioDerecha = () => (panelOculto ? 0 : anchoIzq + SEPARACION);
	acciones().anchoPanel = () => inicioDerecha();
	acciones().anchoChat = () => {
		const columnas = tui.terminal?.columns ?? 120;
		return columnas >= ANCHO_MINIMO_VISOR ? anchoDer : columnas - inicioDerecha();
	};
	const ajustar = (columnas: number) => {
		const a = anchosDelPanel(columnas, { izq: elegidoIzq, der: elegidoDer });
		anchoIzq = a.izq;
		anchoDer = a.der;
	};

	const abrirDesdeCambios = (c: Cambio) => {
		explorador.elegir(c.ruta);
		visor.abrirCambios(c);
	};
	acciones().redibujarPanel = () => {
		acciones().primerosPasos?.releer();
		explorador.recargar();
		const tablero = visor.textoAbierto() === "tablero" ? tableroVigente() : undefined;
		if (tablero) visor.abrirTexto(vistaDelTablero(tablero));
		tui.requestRender();
	};
	acciones().abrirDiferencia = (d) => {
		if (tui.terminal.columns < ANCHO_MINIMO_VISOR) return false;
		const c: Cambio = { letra: d.letra, ruta: join(raiz, d.relativa), relativa: d.relativa, mas: d.mas, menos: d.menos };
		if (existsSync(c.ruta)) explorador.elegir(c.ruta);
		visor.abrirCambios(c, { titulo: d.titulo, obtener: d.obtener });
		return true;
	};
	acciones().textoAbierto = () => visor.textoAbierto();
	acciones().abrirTexto = (t) => {
		if (tui.terminal.columns < ANCHO_MINIMO_VISOR) return false;
		visor.abrirTexto(t);
		return true;
	};
	acciones().abrirCambio = (relativa) => {
		const c = estado?.cambios.find((x) => x.relativa.replace(/\\/g, "/") === relativa.replace(/\\/g, "/"));
		if (!c || tui.terminal.columns < ANCHO_MINIMO_VISOR) return false;
		abrirDesdeCambios(c);
		return true;
	};
	const masMenos = (mas?: number, menos?: number) =>
		mas === undefined ? "" : tema.fg("toolDiffAdded", `+${mas}`) + " " + tema.fg("toolDiffRemoved", `−${menos ?? 0}`);

	const archivosCommit = new Map<string, ArchivoDeCommit[] | "cargando" | "error">();
	const desplegarCommit = (hash: string) => {
		if (archivosCommit.has(hash)) {
			archivosCommit.delete(hash);
			return;
		}
		archivosCommit.set(hash, "cargando");
		void archivosDeCommit(raiz, hash).then((lista) => {
			if (!archivosCommit.has(hash)) return;
			archivosCommit.set(hash, lista ?? "error");
			tui.requestRender();
		});
	};
	const PASO = 10;
	const mostrados = new Map<string, number>();
	const cuantos = (id: string) => mostrados.get(id) ?? PASO;
	const verMas = (id: string, total: number): Renglon[] => {
		const n = cuantos(id);
		if (total <= n) return [];
		return [{ texto: tema.fg("accent", "··· ver más"), alClic: () => mostrados.set(id, n + PASO) }];
	};
	let motivoSinGit: string | undefined | null = null;
	let ajeno: string | undefined;
	const cuerpoSinGit = (): Cuerpo => {
		if (!gitLeido) return { subtitulo: "Leyendo…", renglones: [] };
		if (ajeno) {
			const boton: Renglon = { texto: tema.fg("accent", "▶ Confiar en esta carpeta"), alClic: () => acciones().comando?.("/confiar-git") };
			return { subtitulo: "De otro usuario", boton, renglones: [{ texto: tema.fg("dim", "Tiene Git, pero la creó otro usuario de Windows y Git no la abre hasta que confíes en ella. Al confiar, sigues con su historia.") }] };
		}
		if (motivoSinGit === null) motivoSinGit = motivoNoApto(raiz);
		if (motivoSinGit) return { subtitulo: "Sin historial", renglones: [{ texto: tema.fg("dim", `Aquí no se activa Git: ${motivoSinGit}.`) }] };
		const boton: Renglon = { texto: tema.fg("accent", "▶ Activar Git"), alClic: () => acciones().comando?.("/activar-git") };
		return { subtitulo: "Sin historial", boton, renglones: [{ texto: tema.fg("dim", "Sin Git no hay puntos ni deshacer.") }] };
	};
	const cuerpoGit = (): Cuerpo => {
		if (!estado) return cuerpoSinGit();
		const { cambios, commits, puntos } = estado;
		const secciones: Seccion[] = [
			{
				id: "cambios",
				titulo: "CAMBIOS",
				ayuda: "sin guardar aún",
				contador: cambios.length ? String(cambios.length) : "",
				renglones: () =>
					cambios.length
						? [...cambios.slice(0, cuantos("cambios")).map((c) => ({
								texto: c.letra === "D" ? tema.fg("dim", c.relativa) : tema.fg(COLOR_LETRA[c.letra], c.relativa),
								derecha: (c.mas === undefined ? "" : masMenos(c.mas, c.menos) + " ") + tema.fg(COLOR_LETRA[c.letra], c.letra),
								alClic: c.letra === "D" ? undefined : () => abrirDesdeCambios(c),
							})), ...verMas("cambios", cambios.length)]
						: [{ texto: tema.fg("dim", "todo está guardado") }],
			},
			{
				id: "historia",
				titulo: "HISTORIAL",
				ayuda: "lo que quedó guardado",
				renglones: () => {
					if (!commits.length) return [{ texto: tema.fg("dim", "todavía no guardaste cambios") }];
					const filas: Renglon[] = [];
					for (const c of commits.slice(0, cuantos("historia"))) {
						const abierto = archivosCommit.get(c.hash);
						filas.push({
							texto: tema.fg("accent", abierto ? "▾ " : "▸ ") + tema.fg("text", c.mensaje),
							derecha: tema.fg("dim", hace(c.fecha)),
							alClic: () => desplegarCommit(c.hash),
						});
						if (!abierto) continue;
						if (abierto === "cargando") filas.push({ texto: "  " + tema.fg("dim", "cargando…") });
						else if (abierto === "error") filas.push({ texto: "  " + tema.fg("dim", "no se pudo leer este commit") });
						else {
							filas.push({ texto: "  " + tema.fg("dim", `${c.hash} · ${c.autor}`) });
							for (const a of abierto) {
								filas.push({
									texto: "  " + tema.fg(COLOR_LETRA[a.letra], a.relativa),
									derecha: (a.mas === undefined ? "" : masMenos(a.mas, a.menos) + " ") + tema.fg(COLOR_LETRA[a.letra], a.letra),
									alClic: () =>
										void acciones().abrirDiferencia?.({
											relativa: a.relativa,
											letra: a.letra,
											mas: a.mas,
											menos: a.menos,
											titulo: `COMMIT ${c.hash} · ${c.mensaje}`,
											obtener: () => diferenciaDeCommit(raiz, c.hash, a.relativa),
										}),
								});
							}
						}
					}
					filas.push(...verMas("historia", commits.length));
					return filas;
				},
			},
			{
				id: "puntos",
				titulo: "PUNTOS",
				ayuda: "automáticos",
				contador: puntos.some((p) => !p.deshecho) ? String(puntos.filter((p) => !p.deshecho).length) : "",
				renglones: () => [
					{ texto: tema.fg("accent", "↶ Deshacer el último pedido"), alClic: () => acciones().comando?.("/deshacer") },
					{ texto: "" },
					...(puntos.length
						? puntos.slice(0, cuantos("puntos")).map((p) =>
								p.deshecho
									? { texto: tema.fg("dim", `↶ ${p.pedido.replace(/\s+/g, " ").trim() || "(pedido sin texto)"}`), derecha: tema.fg("dim", "deshecho") }
									: {
											texto: tema.fg("dim", "▸ ") + tema.fg("text", p.pedido.replace(/\s+/g, " ").trim() || "(pedido sin texto)"),
											derecha: tema.fg("dim", hace(p.fecha)),
											alClic: () => acciones().comando?.(`/punto-acciones ${p.ref}`),
										},
							)
						: [{ texto: tema.fg("dim", "todavía no hay pedidos a la IA en esta carpeta") }]),
					...verMas("puntos", puntos.length),
				],
			},
		];
		const boton: Renglon = { texto: tema.fg("accent", "💾 Guardar cambios"), alClic: () => acciones().comando?.("/guardar") };
		return { subtitulo: "Rama: " + (estado.rama || "ninguna (commit suelto)"), boton, secciones };
	};
	let datosPR: DatosPR | undefined;
	let leyendoPR = false;
	let releerPR = false;
	let githubPR: DatosPR["github"];
	let leyendoGithub = false;
	const leerPedidosDeGithub = () => {
		if (leyendoGithub) return;
		leyendoGithub = true;
		void leerGithub(raiz).then((g) => {
			githubPR = g;
			leyendoGithub = false;
			tui.requestRender();
		});
	};
	const prAbiertos = new Set<string>();
	const leerPR = () => {
		if (leyendoPR) {
			releerPR = true;
			return;
		}
		leyendoPR = true;
		leerPedidosDeGithub();
		void leerPedidos(raiz).then((d) => {
			datosPR = d;
			leyendoPR = false;
			tui.requestRender();
			if (releerPR) {
				releerPR = false;
				leerPR();
			}
		});
	};
	const letraDeEstado = (e: string): Letra => (e.startsWith("A") ? "A" : e.startsWith("D") ? "D" : "M");
	const cuerpoPR = (): Cuerpo => {
		if (!estado) return cuerpoSinGit();
		if (!datosPR) return { subtitulo: "Pedidos de unión", renglones: [{ texto: tema.fg("dim", "leyendo…") }] };
		const d = datosPR;
		const { ramas } = estado;
		const secciones: Seccion[] = [
			{
				id: "ramas",
				titulo: "RAMAS",
				ayuda: "versiones paralelas de este proyecto",
				contador: String(ramas.length),
				renglones: () => [
					...ramas.slice(0, cuantos("ramas")).map((r) => {
						const nombre = r.carpeta ? basename(r.carpeta) : r.nombre;
						const estadoRama = r.principal ? "principal" : r.sinUnir ? `${r.sinUnir} sin unir` : "sin trabajo nuevo";
						return {
							texto: r.actual ? tema.fg("accent", "● ") + tema.bold(tema.fg("text", nombre)) : tema.fg("dim", "○ ") + tema.fg("text", nombre),
							derecha: tema.fg(r.sinUnir && !r.principal ? "warning" : "dim", estadoRama) + tema.fg("dim", " · " + hace(r.fecha)),
							alClic: () => acciones().comando?.(`/rama-acciones ${r.nombre}`),
						};
					}),
					...verMas("ramas", ramas.length),
				],
			},
			{
				id: "pr-locales",
				titulo: "PEDIDOS DE UNIÓN",
				contador: d.pedidos.length ? String(d.pedidos.length) : "",
				renglones: () => {
					if (!d.pedidos.length) return [{ texto: tema.fg("dim", `ninguna rama tiene trabajo nuevo frente a ${d.principal}`) }];
					const filas: Renglon[] = [];
					for (const p of d.pedidos) {
						const abierto = prAbiertos.has(p.rama);
						filas.push({
							texto: tema.fg("accent", abierto ? "▾ " : "▸ ") + (p.carpeta ? tema.fg("accent", "⧉ ") : "") + tema.fg("text", p.rama),
							derecha: tema.fg("dim", `↑${p.adelante} · `) + masMenos(p.mas, p.menos),
							alClic: () => {
								if (prAbiertos.has(p.rama)) prAbiertos.delete(p.rama);
								else prAbiertos.add(p.rama);
							},
						});
						if (!abierto) continue;
						if (p.carpeta) filas.push({ texto: "  " + tema.fg("dim", "trabaja en otra carpeta: " + basename(p.carpeta)) });
						filas.push({ texto: "  " + tema.bold(tema.fg("accent", `[ Unir a ${d.principal} ]`)), alClic: () => void acciones().unirRama?.(p.rama).then(() => leerPR()) });
						filas.push({ texto: "  " + tema.fg("muted", "Qué se hizo:") });
						for (const c of p.commits.slice(0, 8)) filas.push({ texto: "   " + tema.fg("dim", "· ") + tema.fg("text", c) });
						if (p.commits.length > 8) filas.push({ texto: "   " + tema.fg("dim", `… y ${p.commits.length - 8} más`) });
						filas.push({ texto: "  " + tema.fg("muted", `Archivos (${p.archivos.length}):`) });
						for (const a of p.archivos) {
							const letra = letraDeEstado(a.estado);
							filas.push({
								texto: "   " + tema.fg(COLOR_LETRA[letra], a.ruta),
								derecha: masMenos(a.mas, a.menos) + " " + tema.fg(COLOR_LETRA[letra], letra),
								alClic: () =>
									void acciones().abrirDiferencia?.({
										relativa: a.ruta,
										letra,
										mas: a.mas,
										menos: a.menos,
										titulo: `PEDIDO DE UNIÓN · ${p.rama} FRENTE A ${d.principal}`,
										obtener: () => diferenciaDeArchivo(raiz, p.base, p.rama, a.ruta),
									}),
							});
						}
					}
					return filas;
				},
			},
		];
		const github = githubPR;
		if (github)
			secciones.push({
				id: "pr-github",
				titulo: "GITHUB",
				contador: github.abiertos?.length ? String(github.abiertos.length) : "",
				renglones: () =>
					github.abiertos?.length
						? github.abiertos.map((x) => ({ texto: tema.fg("dim", `#${x.numero} `) + tema.fg("text", x.titulo), derecha: tema.fg("dim", x.rama + (x.url ? " ↗" : "")), alClic: x.url ? () => abrirEnNavegador(x.url!) : undefined }))
						: [{ texto: tema.fg("dim", github.aviso ?? "no hay pedidos de unión abiertos en GitHub") }],
			});
		return { subtitulo: `Rama principal: ${d.principal}`, secciones };
	};
	const orqAbiertos = new Set<string>();
	let avisoFicha = false;
	const conClic = (fn: () => Promise<void> | undefined) => () => void conUnaVez(() => fn());
	const cuerpoOrquestacion = (): Cuerpo => {
		const r = acciones().reparto;
		const v = r?.vista(raiz);
		if (!r || !v) return { subtitulo: "Orquestación", renglones: [{ texto: tema.fg("dim", "La orquestación todavía no se cargó en esta sesión.") }] };
		const boton: Renglon = { texto: tema.fg("accent", "⚙ Asignaciones"), alClic: conClic(() => r.menu()) };
		const subtitulo = v.nombre ? `Asignación: ${v.nombre}${v.fijadoAqui ? " · fijada" : ""}` : "Sin asignación";
		const verFicha = (id: string) => {
			const f = v.fichas.find((x) => x.ficha.id === id);
			if (!f) return;
			avisoFicha = !acciones().abrirTexto?.({ id: `puesto:${id}`, titulo: `PUESTO · ${f.ficha.nombre.toUpperCase()}`, subtitulo: "Iguales para todos: viajan con nzc-shell", markdown: f.markdown });
		};
		const lista = v.postulantes ?? [];
		const postulantes: Seccion = {
			id: "orq-postulantes",
			titulo: "POSTULANTES",
			ayuda: "modelos que puedes poner en un puesto",
			contador: String(lista.length),
			renglones: () => {
				if (!lista.length) return [{ texto: tema.fg("dim", "Ningún modelo conectado: /ayuda → Modelos → Conectar una cuenta.") }];
				const filas: Renglon[] = [];
				const familias = [...new Set(lista.map((p) => p.familia))];
				for (const familia of familias) {
					const clave = `familia:${familia}`;
					const abierta = orqAbiertos.has(clave);
					const suyos = lista.filter((p) => p.familia === familia);
					filas.push({
						texto: tema.fg("accent", abierta ? "▾ " : "▸ ") + tema.fg("text", familia),
						derecha: tema.fg("dim", String(suyos.length)),
						alClic: () => {
							if (orqAbiertos.has(clave)) orqAbiertos.delete(clave);
							else orqAbiertos.add(clave);
						},
					});
					if (!abierta) continue;
					for (const p of suyos) {
						const marcas = (p.pausa ? tema.fg("warning", " ⏸") : "") + (p.nuevo ? tema.fg("accent", " nuevo") : "");
						filas.push({ texto: "   " + tema.fg("text", modeloDelPuesto(p.modelo)), derecha: tema.fg("dim", VIA_CORTA[p.via]) + marcas, alClic: conClic(() => r.postulante(p.modelo)) });
					}
				}
				return filas;
			},
		};
		const derechaDe = (f: FilaVista): string => {
			if (f.modo === "apagado") return tema.fg("dim", "apagado");
			if (f.modo === "barra") return tema.fg("dim", f.hereda ? `= ${f.hereda}` : "barra");
			if (!f.pasos.length) return tema.fg("dim", f.modo === "hereda" ? `= ${f.hereda}` : f.sinFila ? "por defecto" : "conversación");
			const usado = f.pasos.find((p) => p.usado);
			const mas = f.pasos.length > 1 ? tema.fg("dim", ` +${f.pasos.length - 1}`) : "";
			const prefijo = f.modo === "hereda" ? tema.fg("dim", "= ") : "";
			if (!usado) return prefijo + tema.fg("warning", `⏸ ${saltoCorto(f.pasos[0]!.salto!)}`);
			if (usado === f.pasos[0]) return prefijo + tema.fg("text", truncateToWidth(modeloDelPuesto(usado.ocupa), 16, "…")) + mas;
			return prefijo + tema.fg("warning", "↪ " + truncateToWidth(modeloDelPuesto(usado.ocupa), 14, "…")) + mas;
		};
		const reparto: Seccion = {
			id: "orq-reparto",
			titulo: "PUESTOS",
			ayuda: "quién trabaja en cada nivel",
			renglones: () => {
				const filas: Renglon[] = avisoFicha ? [{ texto: tema.fg("warning", "La ficha se ve en el visor del medio: agranda la ventana.") }] : [];
				if (v.sensible) filas.push({ texto: tema.fg("warning", "🔒 Carpeta sensible: solo modelos locales.") });
				for (const n of v.niveles ?? []) {
					const elegirEste = conClic(() => r.nivel(n.id));
					const esfuerzo = n.esfuerzo && n.esfuerzo !== "off" ? tema.fg("dim", ` · esfuerzo ${ESFUERZO_EN_PALABRAS[n.esfuerzo] ?? n.esfuerzo}`) : "";
					const estado = n.enPausa ? tema.fg("warning", "⏸ sin cupo") : n.usando ? tema.fg("warning", `↪ ${n.usando}`) : n.varia ? tema.fg("dim", "varía") : "";
					filas.push({ texto: tema.bold(tema.fg("text", n.titulo)) + tema.fg("dim", ` · ${n.hace}`), alClic: elegirEste });
					filas.push({ texto: "   " + (n.nombre ? tema.fg("accent", n.nombre) + esfuerzo : tema.fg("dim", "el de la conversación")), derecha: estado, alClic: elegirEste });
					const puestos = PUESTOS_DEL_NIVEL[n.id].map((id) => v.filas.find((f) => f.id === id && f.modo !== "apagado")?.nombre).filter((x): x is string => !!x);
					if (puestos.length) filas.push({ texto: "   " + tema.fg("dim", puestos.length > 1 ? `${puestos.slice(0, -1).join(", ")} y ${puestos.at(-1)}` : puestos[0]!), alClic: elegirEste });
				}
				const fino = orqAbiertos.has("ajuste-fino");
				filas.push({
					texto: tema.fg("accent", fino ? "▾ " : "▸ ") + tema.fg("dim", "Ajuste fino por puesto"),
					alClic: () => {
						if (orqAbiertos.has("ajuste-fino")) orqAbiertos.delete("ajuste-fino");
						else orqAbiertos.add("ajuste-fino");
					},
				});
				if (!fino) return filas;
				for (const a of v.avisos) filas.push({ texto: tema.fg("warning", `⚠ ${a}`) });
				for (const f of v.filas) {
					if (f.modo === "apagado") continue;
					if (f.modo === "barra") {
						const alto = !f.hereda ? v.niveles?.find((n) => n.id === "alto")?.ocupa : undefined;
						const derecha = alto ? tema.fg("text", truncateToWidth(modeloDelPuesto(alto), 16, "…")) : derechaDe(f);
						filas.push({ texto: "  " + tema.fg("text", f.nombre), derecha, alClic: conClic(() => r.principal()) });
						continue;
					}
					const abierto = orqAbiertos.has(f.id);
					filas.push({
						texto: tema.fg("accent", abierto ? "▾ " : "▸ ") + tema.fg("text", f.nombre),
						derecha: derechaDe(f),
						alClic: () => {
							if (orqAbiertos.has(f.id)) orqAbiertos.delete(f.id);
							else orqAbiertos.add(f.id);
						},
					});
					if (!abierto) continue;
					filas.push({ texto: "   " + tema.fg("accent", "ⓘ qué hace este puesto"), alClic: () => verFicha(f.id) });
					if (f.modo !== "propia") {
						filas.push({ texto: "   " + tema.fg("dim", f.modo === "hereda" ? `usa lo del ${f.hereda}` : `usa ${f.sinFila ?? "el modelo de la conversación"}`) });
						filas.push({ texto: "   " + tema.fg("accent", "+ asignar un modelo"), alClic: conClic(() => r.paso(f.id, 0)) });
						continue;
					}
					f.pasos.forEach((p, i) => {
						const marca = p.usado ? tema.fg("success", "● ") : tema.fg("dim", i === 0 ? "○ " : `${i} `);
						filas.push({
							texto: "   " + marca + tema.fg(p.salto ? "dim" : "text", modeloDelPuesto(p.ocupa)) + (f.soloModelo || !p.esfuerzo ? "" : tema.fg("dim", ` · ${p.esfuerzo}`)),
							derecha: p.salto ? tema.fg("warning", saltoCorto(p.salto)) : "",
							alClic: conClic(() => r.paso(f.id, i)),
						});
					});
					if (f.pasos.length <= MAX_RESPALDO) filas.push({ texto: "   " + tema.fg("accent", "+ agregar respaldo"), alClic: conClic(() => r.agregar(f.id)) });
					if (f.soloModelo) filas.push({ texto: "   " + tema.fg("dim", "el respaldo se usa si el anterior está en pausa o sin cupo") });
					else filas.push({ texto: "   " + tema.fg("muted", "tope: ") + tema.fg("text", `${topeCorto(f.tope)} tokens`) + tema.fg("dim", f.topePropio ? "" : " (su nivel)"), alClic: conClic(() => r.tope(f.id)) });
					filas.push({ texto: "   " + tema.fg("accent", "↺ dejarlo sin fila"), alClic: conClic(() => r.sinFila(f.id)) });
				}
				return filas;
			},
		};
		return { subtitulo, boton, secciones: [reparto, postulantes] };
	};
	const fechaCorta = (t: string) => {
		const d = new Date(t.includes("T") || t.endsWith("Z") ? t : `${t.replace(" ", "T")}Z`);
		return Number.isNaN(d.getTime()) ? "" : `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}`;
	};
	const cuerpoMemoria = (): Cuerpo => {
		const m = acciones().memoria;
		const v = m?.vista();
		if (!m || !v) return { subtitulo: "Memoria", renglones: [{ texto: tema.fg("dim", "La memoria todavía no se cargó en esta sesión.") }] };
		const subtitulo = v.general ? "Memoria general (fuera de un proyecto)" : `Proyecto: ${v.proyecto ? sinCodigo(nombreVisible(v.proyecto, raiz)) : "…"}`;
		const sobreTi: Seccion = {
			id: "mem-sobre-ti",
			titulo: "SOBRE TI",
			ayuda: "tuyo, igual en todos tus proyectos",
			renglones: () => {
				const sabido = textoDeSobreTi();
				return [
					{ texto: " " + tema.fg("text", textoDelAcompanamiento()), derecha: tema.fg("dim", "cambiar"), alClic: () => m.acompanar() },
					sabido
						? { texto: " " + tema.fg("text", sabido), derecha: tema.fg("dim", "ver"), alClic: () => m.sobreTi() }
						: { texto: " " + tema.fg("accent", "＋ Que nzc-shell te conozca"), derecha: tema.fg("warning", "pendiente"), alClic: () => acciones().conocerte?.() },
				];
			},
		};
		const fila = (r: Recuerdo): Renglon => ({ texto: " " + tema.fg("text", r.titulo), derecha: tema.fg("dim", fechaCorta(r.creado)), alClic: () => m.ver(r.id) });
		const recuerdos: Seccion = {
			id: "mem-recuerdos",
			titulo: "LO QUE RECUERDA",
			ayuda: "decisiones y datos que le pediste guardar",
			contador: v.estado === "lista" ? String(v.recuerdos.length) : undefined,
			renglones: () => {
				if (v.estado === "cargando") return [{ texto: tema.fg("dim", "Leyendo la memoria…") }];
				if (v.estado === "sin-memoria") return [{ texto: tema.fg("dim", "Memoriam no está cargada en esta sesión.") }];
				if (v.estado === "error") return [{ texto: tema.fg("warning", "No se pudo leer la memoria. Tus recuerdos siguen guardados.") }, { texto: tema.fg("accent", "↻ Reintentar"), alClic: () => m.recargar() }, { texto: tema.fg("dim", "ver qué pasó"), alClic: () => m.detalle() }];
				const filas: Renglon[] = [];
				if (!v.recuerdos.length) filas.push({ texto: tema.fg("dim", " Todavía no hay recuerdos guardados.") });
				for (const r of v.recuerdos) filas.push(fila(r));
				filas.push({ texto: tema.fg("dim", "Pídelo en el chat, escrito o por voz: «recuerda que…», «corrige…», «olvida…» o «¿qué sabes de…?». Si algo vale la pena, te pregunta con un clic.") });
				return filas;
			},
		};
		const wiki: Seccion = {
			id: "mem-wiki",
			titulo: "PÁGINAS DEL PROYECTO",
			ayuda: "lo confirmado, ordenado por tema",
			contador: String(v.wiki.length + v.preguntas.length),
			renglones: () => [
				...v.preguntas.map((h) => ({ texto: " " + tema.fg("accent", "❔ ") + tema.fg("text", h.pregunta), derecha: tema.fg("dim", "falta averiguar"), alClic: () => m.pregunta(h) })),
				...(v.wiki.length ? v.wiki.map((p) => ({ texto: " " + tema.fg("text", p.titulo || p.relativa), alClic: () => m.wiki(p) })) : [{ texto: tema.fg("dim", v.general ? "Las páginas son de cada proyecto." : "Todavía no hay páginas.") }]),
				...(v.general ? [] : [{ texto: tema.fg("dim", "Pídelo en el chat: «guarda en las páginas del proyecto cómo llegar al salón».") }]),
			],
		};
		const errores = acciones().aprendido?.lista().filter((a) => a.estado === "abierto") ?? [];
		const aprendidos: Seccion[] = !errores.length ? [] : [{
			id: "mem-aprendido",
			titulo: "ERRORES APRENDIDOS",
			ayuda: "para no repetirlos",
			contador: String(errores.length),
			renglones: () => [
				...errores.map((a) => ({ texto: " " + tema.fg("text", a.tema), derecha: a.veces.length > 1 ? tema.fg("warning", `${a.veces.length} veces`) : tema.fg("dim", fechaCorta(a.veces[0]?.fecha ?? "")), alClic: () => void acciones().aprendido?.ver(a.id) })),
				{ texto: tema.fg("dim", "La IA los tiene en cuenta. El que se repite se vuelve una skill o un hook, con tu clic.") },
			],
		}];
		return { subtitulo, boton: { texto: tema.fg("accent", "↻ Actualizar"), alClic: () => m.recargar() }, secciones: [sobreTi, recuerdos, ...aprendidos, wiki] };
	};
	const cuerpoDe = (id: IdPestana): Cuerpo => {
		if (id === "git") return cuerpoGit();
		if (id === "pr") return cuerpoPR();
		if (id === "orquestacion") return cuerpoOrquestacion();
		if (id === "memoria") return cuerpoMemoria();
		const p = PESTANAS.find((x) => x.id === id);
		return { subtitulo: p?.nombre ?? id, renglones: [] };
	};
	const pestanaGuardada: IdPestana = "archivos";

	const proyectoPruebas = raizProyecto(raiz);
	const verResultadoPruebas = (r: Resultado) =>
		visor.abrirTexto({
			id: "pruebas",
			titulo: "PRUEBAS",
			subtitulo: `${lineaResultado(r).texto}${r.resumen ? ` · ${r.resumen.segundos} s` : ""} · ${basename(r.proyecto)}`,
			markdown: resultadoEnMarkdown(r),
		});
	const correrDesdePanel = async () => {
		if (corriendo(proyectoPruebas)) return;
		verResultadoPruebas(await correrRecetas(proyectoPruebas));
	};
	let ultimaCorrida = ultimoResultado(proyectoPruebas);
	const dejarPruebas = alCambiarPruebas(() => {
		ultimaCorrida = ultimoResultado(proyectoPruebas);
		const abierto = visor.textoAbierto();
		if ((abierto === "pruebas" || (abierto === "pruebas-grabada" && !corriendo(proyectoPruebas))) && ultimaCorrida) verResultadoPruebas(ultimaCorrida);
		tui.requestRender();
	});

	let verListos = false;
	const alternarListos = () => {
		verListos = !verListos;
	};
	const secciones = (): Seccion[] => {
		const lista: Seccion[] = [];
		const datos = panel();
		const tareas = acciones().tareas?.();
		const GLIFO: Record<string, string> = { pending: "○", in_progress: "◐", blocked: "⊘", done: "✓", dropped: "✕" };
		const ROL: Record<string, string> = { pending: "muted", in_progress: "accent", blocked: "warning", done: "success", dropped: "dim" };
		const hayTareas = !!tareas && tareas.lista.length > 0;
		lista.push({
			id: "tareas",
			titulo: "TAREAS",
			contador: hayTareas ? `${tareas!.hechas}/${tareas!.lista.length}` : "",
			renglones: () => {
				if (!hayTareas) return [{ texto: tema.fg("dim", "sin tareas por ahora") }];
				const r: Renglon[] = [];
				const corrida = acciones().planSolo?.estado();
				if (corrida?.activa && !corrida.pausada) r.push({ texto: tema.fg("accent", "▶ el plan corre solo"), derecha: tema.fg("muted", `⏸ Pausar · ${corrida.vueltas}/${corrida.tope}`), alClic: () => acciones().planSolo?.pausar() });
				else if (corrida?.activa) r.push({ texto: tema.fg("warning", "⏸ plan en pausa"), derecha: tema.fg("accent", "▶ Seguir"), alClic: () => acciones().planSolo?.seguir() });
				for (const t of tareas!.lista) {
					const abierta = t.estado !== "done" && t.estado !== "dropped";
					r.push({
						texto: `${tema.fg(ROL[t.estado] ?? "muted", GLIFO[t.estado] ?? "○")} ${!abierta ? tema.fg("dim", t.titulo) : t.estado === "in_progress" ? tema.bold(tema.fg("text", t.titulo)) : tema.fg("text", t.titulo)}`,
						derecha: t.estado === "blocked" ? tema.fg("warning", "espera") : t.estado === "in_progress" ? tema.fg("accent", "ahora") : undefined,
						alClic: abierta ? () => void acciones().menuTarea?.(t.id) : undefined,
					});
				}
				return r;
			},
		});
		lista.push({ id: "agentes", titulo: "AGENTES AHORA", renglones: () => datos.agentes });
		const vivos = procesosAbiertos.filter((p) => p.fin === undefined).length;
		if (vivos) lista.push({ id: "procesos", titulo: "PROCESOS", ayuda: "lo que quedó corriendo aparte", contador: String(vivos), renglones: renglonesProcesos });
		const iniciales = acciones().primerosPasos?.lista() ?? [];
		const hechos = iniciales.filter((p) => p.hecho).length;
		if (hechos < iniciales.length) {
			const sinModelos = iniciales.some((p) => p.id === "modelos" && !p.hecho);
			lista.push({
				id: "primeros-pasos",
				titulo: "PRIMEROS PASOS",
				contador: `${hechos}/${iniciales.length}`,
				renglones: () => [
					...(hechos
						? [{ texto: tema.fg("success", "✓ ") + tema.fg("dim", `${hechos} ${hechos === 1 ? "listo" : "listos"}`), derecha: tema.fg("dim", verListos ? "ocultar" : "cuáles"), alClic: alternarListos }]
						: []),
					...(verListos ? iniciales.filter((p) => p.hecho).map((p) => ({ texto: "  " + tema.fg("dim", p.titulo) })) : []),
					...iniciales
						.filter((p) => !p.hecho)
						.map((p): Renglon => {
							if (p.id === "conocerte" && sinModelos) return { texto: tema.fg("muted", "○ ") + tema.fg("text", p.titulo), derecha: tema.fg("dim", "después") };
							return { texto: tema.fg("accent", "○ ") + tema.fg("text", p.titulo), derecha: tema.fg("accent", "hacer"), alClic: () => acciones().primerosPasos?.hacer(p.id) };
						}),
				],
			});
		}
		lista.push({
			id: "cuentas",
			titulo: "CUENTAS",
			contador: datos.cuentas.length ? String(datos.cuentas.length) : "",
			renglones: () => (datos.cuentas.length ? datos.cuentas : [{ texto: tema.fg("dim", "sin cuentas conectadas") }]),
		});
		if (configuracionDe(proyectoPruebas)) {
			const ultimo = ultimaCorrida;
			const enCurso = corriendo(proyectoPruebas);
			lista.push({
				id: "pruebas",
				titulo: "PRUEBAS",
				ayuda: "recetas sin IA",
				renglones: () => {
					const r: Renglon[] = [
						enCurso
							? { texto: tema.fg("warning", "⏳ corriendo las pruebas…") }
							: { texto: tema.fg("accent", "▶ Correr pruebas"), alClic: () => void correrDesdePanel() },
					];
					r.push(
						grabando(proyectoPruebas)
							? { texto: tema.fg("error", "● grabando… cierra Chrome para terminar") }
							: { texto: tema.fg("error", "●") + " " + tema.fg("accent", "Grabar una receta"), alClic: () => void acciones().grabarReceta?.(proyectoPruebas) },
					);
					if (ultimo) {
						const l = lineaResultado(ultimo);
						r.push({ texto: tema.fg(l.bien ? "success" : "error", l.texto), derecha: tema.fg("dim", `hace ${duracionCorta(Date.now() - ultimo.hora).replace("<1 min", "un momento")}`), alClic: () => verResultadoPruebas(ultimo) });
					} else r.push({ texto: tema.fg("dim", "todavía no se corrieron") });
					if (existsSync(join(proyectoPruebas, CARPETA_REPORTE, "index.html"))) {
						r.push({ texto: tema.fg("muted", "Abrir reporte completo en Chrome"), alClic: () => abrirEnNavegador(pathToFileURL(join(proyectoPruebas, CARPETA_REPORTE, "index.html")).href) });
					}
					return r;
				},
			});
		}
		const grupos = datos.integraciones.filter((g) => g.length);
		const total = grupos.reduce((n, g) => n + g.length, 0);
		lista.push({
			id: "integraciones",
			titulo: "INTEGRACIONES",
			contador: total ? String(total) : "",
			renglones: () =>
				grupos.length
					? grupos.flatMap((g, i) => [...(i ? [{ texto: "" }] : []), ...g])
					: [{ texto: tema.fg("dim", "sin integraciones") }],
		});
		return lista;
	};
	const ESTADO_SESION: Record<EstadoSesion, { rol: string; texto: string }> = {
		trabajando: { rol: "success", texto: "trabajando" },
		pregunta: { rol: "warning", texto: "te pregunta" },
		termino: { rol: "warning", texto: "terminó" },
		error: { rol: "error", texto: "error" },
		libre: { rol: "dim", texto: "libre" },
	};
	let avisoSalto = "";
	let sesionesAbiertas = leerSesiones();
	const modeloCorto = (m?: string) => (m ? m.replace(/^claude-/, "") : "");
	const abrirDetalles = (pid: number) => {
		const s = sesionesAbiertas.find((x) => x.pid === pid);
		if (!s) return;
		if (tui.terminal.columns < ANCHO_MINIMO_VISOR) {
			avisoSalto = "Los detalles se ven en el visor del medio: agranda la ventana.";
			return;
		}
		const e = ESTADO_SESION[s.estado];
		visor.abrirTexto({
			id: `detalles:${pid}`,
			titulo: `DETALLES DE LA SESIÓN ${circulo(s.numero)}`,
			subtitulo: `${etiquetaDe(sinCodigoSesion(s))} · ${e.texto}${s.modelo ? " · " + modeloCorto(s.modelo) : ""}`,
			markdown: detallesEnMarkdown(s, leerDetalles(pid)),
		});
	};
	let proyectosConocidos: Proyecto[] = [];
	let propositosConocidos = new Map<string, PropositoVisto[]>();
	let vistaConocida = vistaDeProyectos();
	let accesosConocidos = leerAccesos();
	const leerProyectosConocidos = leerCadaTanto(
		() => {
			try {
				proyectosConocidos = listarProyectos();
			} catch {
				proyectosConocidos = [];
			}
			propositosConocidos = new Map(proyectosConocidos.map((c) => [c.carpeta, leerPropositos(c.carpeta)]));
			vistaConocida = vistaDeProyectos();
			accesosConocidos = leerAccesos();
		},
		5000,
		() => tui.requestRender(),
	);
	leerProyectosConocidos(true);
	acciones().releerProyectos = () => {
		leerProyectosConocidos(true);
		tui.requestRender();
	};
	const proyectosCambiados = new Set<string>();
	const irASesion = (numero: number) => () => {
		avisoSalto = "";
		void saltarA(numero).then((ok) => {
			if (!ok) {
				avisoSalto = `No se encontró la pestaña ${circulo(numero)}.`;
				tui.requestRender();
			}
		});
	};
	const filasDeSesion = (s: (typeof sesionesAbiertas)[number], sangria: string, nombre: string): Renglon[] => {
		const aqui = s.pid === process.pid;
		const e = ESTADO_SESION[s.estado];
		return [
			{
				texto: sangria + tema.fg(aqui ? "accent" : "muted", circulo(s.numero)) + " " + (aqui ? tema.bold(tema.fg("text", nombre)) : tema.fg("text", nombre)),
				derecha: tema.fg(e.rol, "● " + (aqui ? "aquí" : e.texto)),
				alClic: aqui ? () => abrirDetalles(s.pid) : irASesion(s.numero),
			},
		];
	};
	const decisionesPendientes = () => (acciones().decisiones?.lista() ?? []).filter((x) => x.decision.respuesta === undefined);
	const cuantas = (n: number) => (n === 0 ? "sin sesiones" : n === 1 ? "1 sesión" : `${n} sesiones`);
	const GLIFO_COLUMNA: Record<ColumnaPanel, string> = { en_proceso: "◐", por_unir: "⇄", por_hacer: "○" };
	const propositosAbiertos = new Set<string>();
	const filasDePropositos = (proyecto: Proyecto, propio: boolean): Renglon[] => {
		const r = propositosDelProyecto(propositosConocidos.get(proyecto.carpeta) ?? [], sesionesAbiertas, proyecto.nombre, hostname());
		const abiertos = r.cuenta.en_proceso + r.cuenta.por_unir + r.cuenta.por_hacer;
		if (!abiertos) return [];
		const abierto = propositosAbiertos.has(proyecto.carpeta);
		const filas: Renglon[] = [
			{
				texto: "      " + tema.fg("accent", (abierto ? "▾ " : "▸ ") + `propósitos (${abiertos})`),
				derecha: tema.fg("dim", "metas con final"),
				alClic: () => {
					if (propositosAbiertos.has(proyecto.carpeta)) propositosAbiertos.delete(proyecto.carpeta);
					else propositosAbiertos.add(proyecto.carpeta);
				},
			},
		];
		if (!abierto) return filas;
		for (const f of r.filas) {
			const texto = "        " + tema.fg(f.columna === "por_hacer" ? "muted" : "accent", GLIFO_COLUMNA[f.columna]) + " " + tema.fg("text", f.nombre);
			if (f.sesion) filas.push({ texto, derecha: tema.fg("muted", `ir a ${circulo(f.sesion)}`), alClic: irASesion(f.sesion) });
			else if (f.otroEquipo) filas.push({ texto, derecha: tema.fg("dim", `en ${f.otroEquipo}`) });
			else if (f.columna === "por_unir") filas.push({ texto, derecha: tema.fg("warning", "por unir"), alClic: propio ? () => acciones().verPestana?.("pr") : () => void acciones().nuevaSesionEn?.(proyecto) });
			else filas.push({ texto, derecha: tema.fg("accent", "▶ abrir"), alClic: () => void acciones().trabajarEnProposito?.(proyecto, f.nombre) });
		}
		filas.push({ texto: "        " + tema.fg("accent", r.resto ? `y ${r.resto} más · ver todo el proyecto` : "ver todo el proyecto"), alClic: () => acciones().verProyecto?.(proyecto) });
		return filas;
	};
	const cuerpoProyectos = (): Cuerpo => {
		const renglones: Renglon[] = [];
		const panel = armarPanel(proyectosConocidos, sesionesAbiertas, { pid: process.pid, carpeta: raiz }, (c) => estaOculto(c, vistaConocida), (p) => ultimoAcceso(accesosConocidos, p));
		const decisiones = decisionesPendientes();
		if (panel.teNecesitan.length || decisiones.length) {
			renglones.push({ texto: tema.bold(tema.fg("warning", "● TE NECESITAN")) });
			for (const { decision: d, deEsta } of decisiones)
				renglones.push({ texto: "  " + tema.fg("accent", "❔ ") + tema.fg("text", d.pregunta), derecha: tema.fg("dim", deEsta ? "responder" : "otra conversación"), alClic: () => acciones().decisiones?.responder(d) });
			for (const s of panel.teNecesitan) {
				const e = ESTADO_SESION[s.estado];
				renglones.push({ texto: "  " + tema.fg("muted", circulo(s.numero)) + " " + tema.fg("text", etiquetaDe(sinCodigoSesion(s))), derecha: tema.fg(e.rol, "● " + e.texto), alClic: irASesion(s.numero) });
			}
		}
		for (const g of panel.grupos) {
			if (renglones.length) renglones.push({ texto: "" });
			const abierto = g.propio !== proyectosCambiados.has(g.clave);
			const nombre = g.clave === SIN_PROYECTO ? g.nombre : sinCodigo(g.nombre);
			renglones.push({
				texto: tema.fg("accent", abierto ? "▾ " : "▸ ") + (g.propio ? tema.bold(tema.fg("text", nombre)) : tema.fg("text", nombre)),
				derecha: tema.fg("dim", cuantas(g.sesiones.length)),
				alClic: () => {
					if (proyectosCambiados.has(g.clave)) proyectosCambiados.delete(g.clave);
					else proyectosCambiados.add(g.clave);
				},
			});
			if (!abierto) continue;
			for (const s of g.sesiones) renglones.push(...filasDeSesion(s, "    ", g.proyecto ? nombreEnProyecto(s) : etiquetaDe(sinCodigoSesion(s))));
			const proyecto = g.proyecto;
			if (!proyecto) continue;
			renglones.push(...filasDePropositos(proyecto, g.propio));
			renglones.push({ texto: "      " + tema.fg("accent", "+ Nueva sesión aquí"), alClic: () => void acciones().nuevaSesionEn?.(proyecto) });
			if (!g.propio && !g.sesiones.length)
				renglones.push({
					texto: "      " + tema.fg("muted", "✕ Quitar de la lista"),
					alClic: () => {
						ocultarProyecto(proyecto.carpeta, true);
						leerProyectosConocidos(true);
					},
				});
		}
		if (!sesionesAbiertas.length) renglones.push({ texto: tema.fg("dim", "sin sesiones anotadas") });
		else renglones.push({ texto: "" }, { texto: tema.fg("dim", "clic en una sesión: ir a ella") });
		renglones.push({
			texto: tema.fg("accent", "⚙ Elegir qué proyectos ver"),
			derecha: panel.ocultos ? tema.fg("dim", `${panel.ocultos} ${panel.ocultos === 1 ? "oculto" : "ocultos"}`) : undefined,
			alClic: () => void acciones().proyectosAlaVista?.(),
		});
		if (avisoSalto) renglones.push({ texto: tema.fg("warning", avisoSalto) });
		return { subtitulo: "", renglones };
	};
	const marcaSesiones = (): string | undefined => {
		const otras = sesionesAbiertas.filter((s) => s.pid !== process.pid);
		if (otras.some((s) => s.estado === "error")) return tema.fg("error", "●");
		if (otras.some((s) => s.estado === "pregunta" || s.estado === "termino") || decisionesPendientes().length) return tema.fg("warning", "●");
		return undefined;
	};
	let procesosAbiertos = leerProcesos();
	const renglonesProcesos = (): Renglon[] => {
		const renglones: Renglon[] = [];
		const grupos = new Map<string, Proceso[]>();
		for (const p of [...procesosAbiertos].sort((a, b) => a.id - b.id)) grupos.set(p.grupo, [...(grupos.get(p.grupo) ?? []), p]);
		for (const [grupo, lista] of [...grupos].sort(([a], [b]) => a.localeCompare(b, "es"))) {
			renglones.push({ texto: tema.bold(tema.fg("text", sinCodigo(grupo))) });
			for (const p of lista) {
				const corriendo = p.fin === undefined;
				const nombre = p.parte ? `${p.parte} · ${p.nombre}` : p.nombre;
				renglones.push({
					texto: "  " + tema.fg(corriendo ? "success" : "dim", corriendo ? "●" : "○") + " " + tema.fg(corriendo ? "text" : "dim", nombre),
					derecha: corriendo ? tema.fg("muted", (p.puerto ? `:${p.puerto} · ` : "") + duracionCorta(Date.now() - p.inicio)) : tema.fg("dim", p.detenido ? "detenido" : "terminó"),
					alClic: () => void acciones().procesoMenu?.(p.id),
				});
			}
		}
		renglones.push({ texto: tema.fg("dim", "clic: abrir, ver su salida o detener") });
		return renglones;
	};
	const marcaDe = (id: IdAbajo): string | undefined => {
		if (id === "proyectos") return marcaSesiones();
		if (id === "main" && procesosAbiertos.some((p) => p.fin === undefined)) return tema.fg("success", "●");
		return undefined;
	};
	const dejarProcesos = vigilarProcesos(() => {
		procesosAbiertos = leerProcesos();
		if (procesosAbiertos.some((p) => p.fin === undefined && p.puerto === undefined)) void completarPuertos();
		const abierto = visor.textoAbierto();
		if (abierto?.startsWith("proceso-")) {
			const p = procesosAbiertos.find((x) => `proceso-${x.id}` === abierto);
			if (p) visor.abrirTexto(vistaDeSalida(p));
		}
		tui.requestRender();
	});
	const abajoDe = (id: IdAbajo): Cuerpo => (id === "proyectos" ? cuerpoProyectos() : { subtitulo: "", secciones: secciones() });
	const pestanaAbajoGuardada = diseno.pestanaAbajo === "sesiones" ? "proyectos" : diseno.pestanaAbajo;
	const abajoGuardado = PESTANAS_ABAJO.some((p) => p.id === pestanaAbajoGuardada) ? (pestanaAbajoGuardada as IdAbajo) : "main";
	const dejarSesiones = vigilarSesiones(() => {
		sesionesAbiertas = leerSesiones();
		leerProyectosConocidos();
		const abierto = visor.textoAbierto();
		if (abierto?.startsWith("detalles:")) {
			const pid = Number(abierto.slice(9));
			if (sesionesAbiertas.some((s) => s.pid === pid)) abrirDetalles(pid);
		}
		tui.requestRender();
	});

	const explorador = crearExplorador(raiz, tui, tema, (ruta) => visor.abrir(ruta), () => estado, abajoDe, plegadas, guardar, pestanaGuardada, () => {}, cuerpoDe, () => altoAbajo, abajoGuardado, (id) => {
		if (id === "proyectos") leerProyectosConocidos(true);
		guardarDiseno({ pestanaAbajo: id });
	}, marcaDe);
	const naranja = (t: string) => tema.bold(tema.fg("warning", t));
	const verde = (t: string) => tema.bold(tema.fg("success", t));
	const morado = (t: string) => tema.bold(tema.fg("mdHeading", t));
	const altoColumna = () => Math.max(1, (tui.terminal?.rows ?? 40) - 1);
	const completar = (l: string[], ancho: number) => [...l, ...Array.from({ length: Math.max(0, altoColumna() - l.length) }, () => " ".repeat(ancho))];
	const lados = (l: string, ancho: number, color: (t: string) => string) => enmarcarLados([l], ancho, color)[0]!;
	const techo = (ancho: number, color: (t: string) => string) => color("┏" + "━".repeat(Math.max(0, ancho - 2)) + "┓");
	const piso = (ancho: number, color: (t: string) => string) => color("┗" + "━".repeat(Math.max(0, ancho - 2)) + "┛");
	acciones().resaltar = (zona) => {
		zonaResaltada = zona;
		tui.requestRender();
	};
	const envolverDibujo = (c: Component, f: (lineas: string[], ancho: number) => string[]) => {
		const original = c.render.bind(c);
		c.render = (ancho: number) => f(original(ancho), ancho);
	};
	envolverDibujo(explorador, (l, ancho) => {
		if (zonaResaltada === "columnas") return enmarcar(l, ancho, naranja);
		if (zonaResaltada !== "panel-arriba" && zonaResaltada !== "panel-abajo") return l;
		const d = explorador.divisoria();
		return zonaResaltada === "panel-arriba" ? [...enmarcar(l.slice(0, d), ancho, naranja), ...l.slice(d)] : [...l.slice(0, d + 1), ...enmarcar(l.slice(d + 1), ancho, naranja)];
	});
	envolverDibujo(visor, (l, ancho) => {
		if (zonaResaltada === "visor") return enmarcar(completar(l, ancho), ancho, naranja);
		if (zonaResaltada === "columnas") return enmarcar(completar(l, ancho), ancho, verde);
		return l;
	});
	envolverDibujo(cabecera, (l, ancho) => {
		if (l.length < 4) return l;
		if (zonaResaltada === "chat-arriba") return [lados(l[0]!, ancho, naranja), piso(ancho, naranja), l[2]!, l[3]!];
		if (zonaResaltada === "chat-proyecto") return [l[0]!, techo(ancho, naranja), lados(l[2]!, ancho, naranja), piso(ancho, naranja)];
		if (zonaResaltada === "columnas") return enmarcarLados(l, ancho, morado);
		return l;
	});
	envolverDibujo(barra, (l, ancho) => {
		if (zonaResaltada === "chat-abajo") return enmarcarLados(l, ancho, naranja);
		if (zonaResaltada === "columnas") return enmarcarLados(l, ancho, morado);
		return l;
	});
	acciones().verPestana = (arriba, abajo) => {
		if (arriba) explorador.pestana(arriba as IdPestana);
		if (abajo) explorador.abajo(abajo as IdAbajo);
		tui.requestRender();
	};
	const dejarGit = vigilarGit(raiz, (nuevo) => {
		estado = nuevo;
		if (nuevo) ajeno = undefined;
		else void repoAjeno(raiz).then((a) => {
			if (a === ajeno) return;
			ajeno = a;
			tui.requestRender();
		});
		gitLeido = true;
		explorador.recargar();
		visor.recargarSiCambio();
		if (nuevo) leerPR();
		tui.requestRender();
	});
	acciones().releerGit = () => dejarGit.releer();
	const separador: Component = {
		render: () => Array.from({ length: Math.max(1, (tui.terminal?.rows ?? 40) - 2) }, () => (zonaResaltada === "chat" ? tema.bold(tema.fg("warning", "┃")) : zonaResaltada === "columnas" ? tema.bold(tema.fg("mdHeading", "┃")) : tema.fg("borderAccent", "│"))),
		invalidate() {},
	};
	const envueltas = new WeakSet<object>();
	const restaurar: (() => void)[] = [];

	const envolver = () => {
		try {
			const root = pantalla.layoutRoot;
			if (pantalla.mode !== "fullscreen" || !root || typeof root[NODE] !== "function") return;
			if (envueltas.has(root)) return;
			const original = root[NODE]!;
			const resto: Nodo = { render: () => [], invalidate() {}, [NODE]: () => original.call(root) };
			const columnaChat: Nodo = {
				render: () => [],
				invalidate() {},
				[NODE]: () => ({
					type: "vstack",
					gap: 0,
					align: "stretch",
					entries: [
						{ component: cabecera, basis: ALTO_CABECERA, grow: 0, shrink: 0, minSize: ALTO_CABECERA },
						{ component: resto, basis: 0, grow: 1, shrink: 1, minSize: 1 },
						{ component: barra, basis: ALTO_BARRA, grow: 0, shrink: 0, minSize: ALTO_BARRA },
					],
				}),
			};
			const reemplazo = () => {
				const columnas = tui.terminal?.columns ?? 0;
				ajustar(columnas);
				if (columnas < ANCHO_MINIMO) return original.call(root);
				const conVisor = columnas >= ANCHO_MINIMO_VISOR;
				return {
					type: "hstack",
					gap: SEPARACION,
					align: "stretch",
					entries: [
						...(panelOculto ? [] : [{ component: explorador, basis: anchoIzq, grow: 0, shrink: 0, minSize: anchoIzq }]),
						...(conVisor
							? [
									{ component: visor, basis: 0, grow: 1, shrink: 1, minSize: 20 },
									{ component: separador, basis: 1, grow: 0, shrink: 0, minSize: 1 },
								]
							: []),
						conVisor
							? { component: columnaChat, basis: anchoDer, grow: 0, shrink: 0, minSize: anchoDer }
							: { component: columnaChat, basis: 0, grow: 1, shrink: 1, minSize: 1 },
					],
				};
			};
			root[NODE] = reemplazo;

			let arrastreEnVisor = false;
			const mouseOriginal = root.handleMouse;
			const previo = mouseOriginal === Container.prototype.handleMouse ? undefined : mouseOriginal;
			let arrastreSeparador: "izq" | "der" | "fila" | undefined;
			const altoPanel = () => Math.max(1, (tui.terminal?.rows ?? 40) - 1);
			const arribaPanel = () => filaSuperior(root, explorador, tui.terminal?.columns ?? 0) ?? 0;
			const mouse: NonNullable<Component["handleMouse"]> = (evento) => {
				const columnas = tui.terminal?.columns ?? 0;
				if (columnas >= ANCHO_MINIMO) {
					const conVisor = columnas >= ANCHO_MINIMO_VISOR;
					const lineaDer = columnas - anchoDer - 2;
					if (evento.type === "press" && evento.button === "left") {
						if (!panelOculto && (evento.screenX === anchoIzq || evento.screenX === anchoIzq - 1)) arrastreSeparador = "izq";
						else if (conVisor && Math.abs(evento.screenX - lineaDer) <= 1) arrastreSeparador = "der";
						else if (!panelOculto && evento.screenX < anchoIzq && evento.screenY === arribaPanel() + explorador.divisoria()) arrastreSeparador = "fila";
						if (arrastreSeparador) return { handled: true };
					}
					if (arrastreSeparador === "fila" && evento.type === "drag") {
						const fin = arribaPanel() + altoPanel();
						const minimoArriba = arribaPanel() + ALTO_MINIMO_ARRIBA;
						const fila = Math.max(minimoArriba, Math.min(fin - 1 - ALTO_MINIMO_ABAJO, evento.screenY));
						altoAbajo = fin - fila - 1;
						return { handled: true, render: true };
					}
					if (arrastreSeparador && evento.type === "drag") {
						const resto = conVisor ? columnas - anchoDer - VISOR_MINIMO : columnas - CHAT_MINIMO;
						if (arrastreSeparador === "izq") anchoIzq = elegidoIzq = Math.max(EXPLORADOR_MINIMO, Math.min(EXPLORADOR_MAXIMO, resto, evento.screenX));
						else anchoDer = elegidoDer = Math.max(CHAT_MINIMO, Math.min(columnas - inicioDerecha() - VISOR_MINIMO, columnas - evento.screenX - 2));
						return { handled: true, render: true };
					}
					if (arrastreSeparador && (evento.type === "release" || evento.type === "click")) {
						if (evento.type === "release") {
							arrastreSeparador = undefined;
							guardar();
						}
						return { handled: true, render: true };
					}
				}
				if (!panelOculto && evento.type === "press" && evento.screenX < anchoIzq && columnas >= ANCHO_MINIMO) {
					const arriba = filaSuperior(root, explorador, columnas);
					if (arriba !== undefined && evento.screenY >= arriba) {
						explorador.apuntar(evento.screenX, evento.screenY - arriba);
						if (explorador.esBoton(evento.screenX, evento.screenY - arriba)) return { handled: true };
					}
				}
				if (!panelOculto && (evento.type === "click" || evento.type === "wheel") && evento.screenX < anchoIzq && columnas >= ANCHO_MINIMO) {
					const arriba = filaSuperior(root, explorador, columnas);
					if (arriba !== undefined && evento.screenY >= arriba) {
						const r = explorador.handleMouse?.({ ...evento, x: evento.screenX, y: evento.screenY - arriba, width: anchoIzq });
						if (r) return r;
					}
				}
				const inicioVisor = inicioDerecha();
				const finVisor = columnas - anchoDer - 2 * SEPARACION - 1;
				const sobreVisor = evento.screenX >= inicioVisor && evento.screenX < finVisor;
				const tipos = ["wheel", "click", "press", "drag", "release"];
				if (columnas >= ANCHO_MINIMO_VISOR && tipos.includes(evento.type) && (sobreVisor || arrastreEnVisor)) {
					if (evento.type === "press") arrastreEnVisor = true;
					if (evento.type === "release") arrastreEnVisor = false;
					const arriba = filaSuperior(root, visor, columnas) ?? 0;
					const x = Math.max(0, Math.min(finVisor - inicioVisor - 1, evento.screenX - inicioVisor));
					const r = visor.handleMouse?.({ ...evento, x, y: evento.screenY - arriba });
					if (r) return r;
				}
				if (evento.type === "click" && columnas >= ANCHO_MINIMO) {
					const inicioChat = columnas >= ANCHO_MINIMO_VISOR ? columnas - anchoDer : inicioDerecha();
					const filaCabecera = filaSuperior(root, cabecera, columnas);
					if (filaCabecera !== undefined && evento.screenX >= inicioChat && evento.screenY >= filaCabecera && evento.screenY < filaCabecera + ALTO_CABECERA) {
						const r = cabecera.handleMouse?.({ ...evento, x: evento.screenX - inicioChat, y: evento.screenY - filaCabecera });
						if (r) return r;
					}
				}
				if (evento.type === "click" && columnas >= ANCHO_MINIMO) {
					const inicioChat = columnas >= ANCHO_MINIMO_VISOR ? columnas - anchoDer : inicioDerecha();
					const filaBarra = (tui.terminal?.rows ?? 0) - filasDebajo(root, panelOculto ? columnaChat : explorador, columnas) - ALTO_BARRA;
					if (evento.screenX >= inicioChat && evento.screenY >= filaBarra && evento.screenY < filaBarra + ALTO_BARRA) {
						const r = barra.handleMouse?.({ ...evento, x: evento.screenX - inicioChat, y: evento.screenY - filaBarra });
						if (r) return r;
					}
				}
				return previo?.call(root, evento);
			};
			root.handleMouse = mouse;

			type Punto = { row: number; col: number; scrollView?: unknown };
			type Seleccion = { start: Punto; end: Punto & { boundary?: boolean } };
			type Columnas = (linea: string, fila: number, sel: Seleccion, min?: number, max?: number) => { start: number; end: number };
			const conSeleccion = pantalla as Pantalla & { getSelectionColumns?: Columnas };
			const columnasOriginal = conSeleccion.getSelectionColumns;
			if (typeof columnasOriginal === "function") {
				const columnaDe = (x: number): [number, number] => {
					const columnas = tui.terminal?.columns ?? 0;
					if (columnas < ANCHO_MINIMO) return [0, columnas];
					const inicioChat = columnas >= ANCHO_MINIMO_VISOR ? columnas - anchoDer : inicioDerecha();
					if (!panelOculto && x < anchoIzq) return [0, anchoIzq];
					if (x >= inicioChat) return [inicioChat, columnas];
					return [inicioDerecha(), inicioChat];
				};
				const recortadas: Columnas = function (this: unknown, linea, fila, sel, min = 0, max = visibleWidth(linea)) {
					if (sel.start.scrollView) return columnasOriginal.call(this, linea, fila, sel, min, max);
					const ancla = (this as { selectionAnchor?: Punto }).selectionAnchor;
					const puntoAncla = ancla && !ancla.scrollView ? ancla : sel.start;
					const [desde, hasta] = columnaDe(puntoAncla.col);
					if (desde === 0 && !panelOculto && hasta === anchoIzq) {
						const arriba = filaSuperior(root, explorador, tui.terminal?.columns ?? 0) ?? 0;
						const divisoria = arriba + explorador.divisoria();
						const fuera = puntoAncla.row < divisoria ? fila >= divisoria : fila <= divisoria;
						if (fuera) return { start: desde, end: desde };
					}
					const dentro = (c: number) => Math.max(desde, Math.min(hasta - 1, c));
					const recortada: Seleccion = {
						start: { ...sel.start, col: dentro(sel.start.col) },
						end: { ...sel.end, col: dentro(sel.end.col) },
					};
					return columnasOriginal.call(this, linea, fila, recortada, Math.max(min, desde), Math.min(max, hasta));
				};
				conSeleccion.getSelectionColumns = recortadas;
				restaurar.push(() => {
					if (conSeleccion.getSelectionColumns === recortadas) delete conSeleccion.getSelectionColumns;
				});
				const conTexto = pantalla as Pantalla & { getActiveSelectionText?: () => string | undefined };
				const textoOriginal = conTexto.getActiveSelectionText;
				if (typeof textoOriginal === "function") {
					const sinBordes = function (this: unknown) {
						const texto = textoOriginal.call(this)?.replace(/^(?:[ \t]*\n)+/, "").replace(/(?:\n[ \t]*)+$/, "");
						return texto ? texto : undefined;
					};
					conTexto.getActiveSelectionText = sinBordes;
					restaurar.push(() => {
						if (conTexto.getActiveSelectionText === sinBordes) delete conTexto.getActiveSelectionText;
					});
				}
			}

			envueltas.add(root);
			restaurar.push(() => {
				if (root[NODE] === reemplazo) root[NODE] = original;
				if (root.handleMouse === mouse) root.handleMouse = mouseOriginal;
			});
			tui.requestRender();
		} catch {
		}
	};

	const pantallaPi = tui as TUI & { onRightClickPaste?: () => void };
	const pegadoClicDerecho = pantallaPi.onRightClickPaste;
	pantallaPi.onRightClickPaste = undefined;

	const quitarTeclas = tui.addInputListener((data) => {
		if (!visor.editando() && matchesKey(data, "ctrl+c") && visor.copiarSeleccionDeVista()) return { consume: true };
		const enfocado = (tui as TUI & { focusedComponent?: Component }).focusedComponent;
		if (enfocado instanceof EditorConAyuda) {
			const borrar = matchesKey(data, "backspace") || matchesKey(data, "delete");
			const escribir = !borrar && (decodeKittyPrintable(data) !== undefined || /^[^\u0000-\u001f\u007f]+$/u.test(data));
			if ((borrar || escribir) && borrarSeleccionDelCuadro(tui, enfocado) && borrar) return { consume: true };
		}
		return undefined;
	});

	envolver();
	const reloj = setInterval(envolver, 250);
	reloj.unref();
	return () => {
		clearInterval(reloj);
		dejarGit();
		dejarSesiones();
		dejarProcesos();
		dejarPruebas();
		quitarTeclas();
		pantallaPi.onRightClickPaste = pegadoClicDerecho;
		for (const r of restaurar) r();
	};
}

const AYUDA_CHAT = dictadoDisponible()
	? "Escribe aquí lo que necesitas, / para ver los comandos, o Ctrl+Espacio para dictar"
	: "Escribe aquí lo que necesitas, o / para ver los comandos";
let razonamientoOcultadoAlAbrir = false;

let zonaResaltada: string | undefined;
function enmarcar(lineas: string[], ancho: number, color: (t: string) => string): string[] {
	if (lineas.length < 3 || ancho < 4) return lineas;
	return lineas.map((l, i) => {
		if (i === 0) return color("┏" + "━".repeat(ancho - 2) + "┓");
		if (i === lineas.length - 1) return color("┗" + "━".repeat(ancho - 2) + "┛");
		const medio = sliceByColumn(l, 1, ancho - 2, true);
		return color("┃") + medio + " ".repeat(Math.max(0, ancho - 2 - visibleWidth(medio))) + "\x1b[0m" + color("┃");
	});
}
function enmarcarLados(lineas: string[], ancho: number, color: (t: string) => string): string[] {
	if (ancho < 4) return lineas;
	return lineas.map((l) => {
		const medio = sliceByColumn(l, 1, ancho - 2, true);
		return color("┃") + medio + " ".repeat(Math.max(0, ancho - 2 - visibleWidth(medio))) + "\x1b[0m" + color("┃");
	});
}

class EditorConAyuda extends CustomEditor {
	private ayuda: string;
	private colores: Tema;
	constructor(tui: ConstructorParameters<typeof CustomEditor>[0], tema: ConstructorParameters<typeof CustomEditor>[1], teclas: ConstructorParameters<typeof CustomEditor>[2], ayuda: string, colores: Tema) {
		super(tui, tema, teclas);
		this.ayuda = ayuda;
		this.colores = colores;
	}
	override addToHistory(texto: string): void {
		super.addToHistory(redactSecrets(texto));
	}
	render(ancho: number): string[] {
		const lineas = this.conAyuda(ancho);
		if ((zonaResaltada === "chat" || zonaResaltada === "columnas") && lineas.length >= 2) {
			const color = (t: string) => this.colores.bold(this.colores.fg(zonaResaltada === "chat" ? "warning" : "mdHeading", t));
			lineas[0] = color("━".repeat(ancho));
			lineas[lineas.length - 1] = color("━".repeat(ancho));
		}
		return lineas;
	}
	private conAyuda(ancho: number): string[] {
		const lineas = super.render(ancho);
		if (this.getText() !== "" || lineas.length < 3) return lineas;
		const marcador = lineas[1]!.includes(CURSOR_MARKER) ? CURSOR_MARKER : "";
		const partes = wrapTextWithAnsi(this.ayuda, Math.max(10, ancho - 1)).slice(0, 3);
		lineas[1] = truncateToWidth(marcador + " " + (partes[0] ?? ""), ancho, "…");
		lineas.splice(2, 0, ...partes.slice(1).map((p) => truncateToWidth(" " + p, ancho, "…")));
		return lineas;
	}
}

const ESFUERZOS = ["off", "minimal", "low", "medium", "high", "xhigh", "max"];

export default function (pi: ExtensionAPI) {
	ventanasDeTextoEnEspanol();
	let desinstalar: (() => void) | undefined;
	let ctxActual: ExtensionContext | undefined;
	pi.on("session_shutdown", () => {
		ctxActual = undefined;
	});
	let pantallaActual: TUI | undefined;
	let costo = 0;
	let tokens = 0;
	let dejarDeVigilar: (() => void) | undefined;
	let dejarDeMirarMcp: (() => void) | undefined;
	let datosPie: ReadonlyFooterDataProvider | undefined;

	pi.on("after_provider_response", (evento, ctx) => {
		anotarCabeceras((evento as { headers?: Record<string, string> }).headers ?? {}, ctx?.model?.provider);
		if (ctx) ctxActual = ctx;
		pantallaActual?.requestRender();
	});
	pi.on("message_end", (evento) => {
		const m = (evento as { message?: { role?: string; usage?: { cost?: { total?: number }; totalTokens?: number } } }).message;
		if (m?.role === "assistant" && m.usage?.cost?.total) costo += m.usage.cost.total;
		if (m?.role === "assistant" && m.usage?.totalTokens) tokens += m.usage.totalTokens;
		if (m?.role === "user") ponerNombreEnPestana((m as { content?: unknown }).content);
	});
	const contarTokens = (ctx: ExtensionContext) => {
		tokens = 0;
		try {
			for (const e of ctx.sessionManager.getBranch() as { type?: string; message?: { role?: string; usage?: { totalTokens?: number } } }[]) {
				if (e.type === "message" && e.message?.role === "assistant") tokens += e.message.usage?.totalTokens ?? 0;
			}
		} catch {
		}
	};

	let cuentaVista: string | undefined;
	const nombreDeCuenta = (cuenta: string) => {
		const propio = consumoDe(cuenta)?.nombre ?? nombreDeLaCuenta(cuenta);
		if (propio) return propio;
		try {
			return ctxActual?.modelRegistry.getProviderDisplayName(cuenta) || cuenta;
		} catch {
			return cuenta;
		}
	};
	const cuentasConectadas = () => [...new Set([...(ctxActual?.modelRegistry.getAvailable().map((m) => m.provider) ?? []), ...consumos().map((c) => c.cuenta)])];
	const menuCuentas = async () => {
		const ctx = ctxActual;
		if (!ctx) return;
		const cuentas = cuentasConectadas();
		const enUso = ctx.model?.provider;
		const opciones = cuentas.map((c) => `${nombreDeCuenta(c)}${c === enUso ? " (en uso)" : ""}: ${textoConsumo(consumoDe(c))}`);
		const elegido = await elegirConDetalle(ctx, "Consumo de las cuentas conectadas\nElegir una muestra sus ventanas en la barra; el modelo no cambia.", opciones, opciones[cuentas.indexOf(cuentaVista ?? enUso ?? "")]);
		if (elegido === undefined) return;
		const cuenta = cuentas[opciones.indexOf(elegido)];
		cuentaVista = cuenta === enUso ? undefined : cuenta;
		pantallaActual?.requestRender();
	};
	acciones().cuentas = async () => menuCuentas();
	const datos = (): DatosBarra => {
		const modelo = ctxActual?.model;
		const cuenta = cuentaVista ?? modelo?.provider;
		const consumo = cuenta ? consumoDe(cuenta) : undefined;
		const { corta, larga } = ventanasParaLaBarra(consumo);
		const textoSaldo = consumo?.saldo ? `${consumo.saldo.monto.toFixed(2)} ${consumo.saldo.moneda}` : undefined;
		const registro = ctxActual?.modelRegistry;
		return {
			modelo: modelo?.id ?? "sin modelo",
			esfuerzo: modelo?.reasoning ? pi.getThinkingLevel() : undefined,
			contextoPorcentaje: ctxActual?.getContextUsage()?.percent ?? null,
			uso5h: corta?.uso,
			uso7d: larga?.uso,
			rotuloCorta: corta ? claveDeVentana(corta.minutos) : undefined,
			rotuloLarga: larga ? claveDeVentana(larga.minutos) : undefined,
			saldo: !corta && !larga ? textoSaldo : undefined,
			costo,
			tokens,
			suscripcion: esSuscripcion(modelo, registro ? (m) => registro.isUsingOAuth(m) : undefined),
			modo: modo(),
			razonamiento: acciones().razonamientoOculto ? !acciones().razonamientoOculto!() : undefined,
			reparto: ctxActual ? acciones().reparto?.nombre(ctxActual.cwd) : undefined,
			cuenta: cuenta ? { nombre: nombreDeCuenta(cuenta), otra: !!cuentaVista, saldo: textoSaldo } : undefined,
		};
	};
	let primerMensaje: { archivo: string | undefined; texto: string } | undefined;
	const primeraLinea = (c: unknown): string | undefined => {
		const texto = typeof c === "string" ? c : Array.isArray(c) ? c.filter((p: { type?: string }) => p?.type === "text").map((p: { text?: string }) => p.text ?? "").join(" ") : "";
		return texto.replace(/^📨 Pedido de la sesión [^:\n]*:\s*/u, "").split("\n").find((l) => l.trim())?.replace(/\s+/g, " ").trim() || undefined;
	};
	const nombrePropio = (): string | undefined => {
		const sm = ctxActual?.sessionManager;
		if (!sm) return undefined;
		const puesto = sm.getSessionName?.()?.trim();
		if (puesto) return puesto;
		const archivo = sm.getSessionFile();
		if (primerMensaje && primerMensaje.archivo === archivo && primerMensaje.texto) return primerMensaje.texto;
		for (const e of sm.getBranch() as { type?: string; message?: { role?: string; content?: unknown } }[]) {
			if (e.type !== "message" || e.message?.role !== "user") continue;
			const limpio = primeraLinea(e.message.content);
			if (limpio) {
				primerMensaje = { archivo, texto: limpio };
				return limpio;
			}
		}
		return undefined;
	};
	const nombreConversacion = (): string => nombrePropio() ?? "Conversación nueva";
	const ponerNombreEnPestana = (mensaje?: unknown) => sesion?.datos({ conversacion: nombrePropio() ?? primeraLinea(mensaje) });
	const ejecutarComando = (comando: string): boolean => {
		if (trabajando) {
			ctxActual?.ui.notify("Espera a que termine la respuesta (o presiona Esc para detenerla).", "warning");
			return false;
		}
		if (!reservar()) return false;
		pi.sendUserMessage(comando, { expandPromptTemplates: true });
		return true;
	};
	acciones().comando = ejecutarComando;
	let ultimaNueva = 0;
	const alClicCabecera = (accion: AccionCabecera) => {
		if (accion === "nueva" && process.platform === "win32") {
			if (Date.now() - ultimaNueva < 3000) return;
			ultimaNueva = Date.now();
			const asociada = acciones().asociacion?.();
			if (asociada) dejarHerencia(ctxActual?.cwd ?? process.cwd(), asociada);
			try {
				const p = spawn("wt.exe", ["-w", "0", "nt", "-p", "Organización agéntica", "-d", ctxActual?.cwd ?? process.cwd()], { detached: true, stdio: "ignore", windowsHide: true });
				p.on("error", () => ctxActual?.ui.notify("No pude abrir otra pestaña de Windows Terminal.", "error"));
				p.unref();
			} catch {
				ctxActual?.ui.notify("No pude abrir otra pestaña de Windows Terminal.", "error");
			}
			return;
		}
		if (trabajando) {
			ctxActual?.ui.notify("Espera a que termine la respuesta (o presiona Esc para detenerla).", "warning");
			return;
		}
		const comando = accion === "historial" ? "/historial" : accion === "proyecto" ? "/proyecto" : "/nombrar";
		if (!reservar()) return;
		pi.sendUserMessage(comando, { expandPromptTemplates: true });
	};
	let trabajando = false;
	let herramienta: string | undefined;
	const redibujar = () => pantallaActual?.requestRender();
	let sesion: ReturnType<typeof anotarSesion> | undefined;
	let dejarDeEscuchar: (() => void) | undefined;
	let huboError = false;
	let inicioTrabajo: number | undefined;
	let ultimaDuracion: number | undefined;
	const minutos = (ms: number) => {
		const s = Math.floor(ms / 1000);
		const h = Math.floor(s / 3600);
		const m = Math.floor((s % 3600) / 60);
		const ss = String(s % 60).padStart(2, "0");
		return h ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${m}:${ss}`;
	};
	pi.on("agent_start", () => {
		trabajando = true;
		herramienta = undefined;
		huboError = false;
		inicioTrabajo = Date.now();
		sesion?.estado("trabajando");
		redibujar();
	});
	pi.on("session_info_changed", () => ponerNombreEnPestana());
	pi.on("message_end", (evento) => {
		const m = (evento as { message?: { role?: string; stopReason?: string } }).message;
		if (m?.role === "assistant" && m.stopReason === "error") huboError = true;
	});
	pi.on("ui_prompt_start", () => { if (trabajando) sesion?.estado("pregunta"); });
	pi.on("ui_prompt_end", () => sesion?.estado(trabajando ? "trabajando" : "libre"));
	pi.on("agent_settled", (evento) => {
		trabajando = false;
		herramienta = undefined;
		if (inicioTrabajo !== undefined) ultimaDuracion = Date.now() - inicioTrabajo;
		inicioTrabajo = undefined;
		const detenido = (evento as { aborted?: boolean }).aborted === true;
		sesion?.estado(detenido ? "libre" : huboError ? "error" : "termino");
		redibujar();
	});
	pi.on("session_shutdown", () => {
		sesion?.borrar();
		sesion = undefined;
	});
	(globalThis as Record<symbol, unknown>)[TITULO_VIGENTE] = () => (sesion ? tituloDe(sesion.yo()) : undefined);
	pi.on("model_select", (evento) => {
		const m = (evento as { model?: { id?: string; provider?: string } }).model;
		if (m?.id) sesion?.datos({ modelo: m.id, cuenta: m.provider });
	});
	pi.on("tool_execution_start", (e) => { herramienta = (e as { toolName?: string }).toolName; redibujar(); });
	pi.on("tool_execution_end", () => { herramienta = undefined; redibujar(); });
	type FilaDeSubagente = { puesto: string; modelo: string; inicio: number; fin?: number; ok?: boolean; costo?: number; titulo?: string; estado?: string; ahora?: string; detener?: () => void };
	const ESTADO_DE_TARJETA: Record<string, string> = { por_hacer: "por hacer", en_curso: "en curso", hecha: "hecho" };
	const detenerSubagente = async (f: FilaDeSubagente) => {
		const ctx = ctxActual;
		if (!ctx || !f.detener) return;
		const DETENER = `Detener a ${f.puesto} (los demás siguen)`;
		if ((await elegirConMouse(ctx, `¿Detener a ${f.puesto}?`, [DETENER, "Dejarlo trabajar"])) === DETENER) f.detener?.();
		pantallaActual?.requestRender();
	};
	const renglonesDeSubagente = (f: FilaDeSubagente, t: Tema): Renglon[] => {
		const enCurso = f.fin === undefined;
		const color = enCurso ? "success" : f.ok ? "dim" : "error";
		const costo = f.costo ? t.fg("dim", ` · $${f.costo.toFixed(3)}`) : "";
		const estado = enCurso ? (f.estado ? (ESTADO_DE_TARJETA[f.estado] ?? f.estado) : "trabajando") : f.ok ? `terminó en ${minutos((f.fin ?? f.inicio) - f.inicio)}` : "falló";
		const renglones: Renglon[] = [{ texto: t.fg(color, "  ↳") + " " + t.fg("text", f.puesto + (f.titulo ? `: ${f.titulo}` : "")) + t.fg("dim", " · " + f.modelo), derecha: t.fg(color, estado) + costo }];
		if (enCurso && (f.ahora || f.detener))
			renglones.push({
				texto: t.fg("dim", "     " + (f.ahora ?? "")),
				derecha: f.detener ? t.fg("accent", "■ detener") : undefined,
				alClic: f.detener ? () => void detenerSubagente(f) : undefined,
			});
		return renglones;
	};
	const verTablero = () => {
		const tablero = tableroVigente();
		if (tablero && !acciones().abrirTexto?.(vistaDelTablero(tablero))) ctxActual?.ui.notify("El tablero se ve en el visor del medio: agranda la ventana.", "warning");
	};
	let skillsVistas: { hasta: number; texto: string; revisar: number } | undefined;
	const renglonDeSkills = (t: Tema): Renglon => {
		if (!skillsVistas || Date.now() > skillsVistas.hasta) {
			const r = acciones().skillsYHooks?.resumen(ctxActual?.cwd ?? process.cwd()) ?? { skills: 0, hooks: 0, revisar: 0 };
			const cuantas = [r.skills && `${r.skills} ${r.skills === 1 ? "skill" : "skills"}`, r.hooks && `${r.hooks} ${r.hooks === 1 ? "hook" : "hooks"}`].filter(Boolean).join(" · ");
			skillsVistas = { hasta: Date.now() + 5000, texto: cuantas || "crear", revisar: r.revisar };
		}
		const { texto, revisar } = skillsVistas;
		return { texto: `🧩 ${t.fg("text", "Skills y hooks")} | ${texto}`, derecha: revisar ? t.fg("warning", `${revisar} por revisar`) : "", alClic: () => void acciones().comando?.("/skills") };
	};
	const datosPanel = (t: Tema): DatosPanel => ({
		agentes: [
			{
				texto: t.fg(trabajando ? "success" : "dim", "●") + " " + t.fg("text", "principal") + (herramienta ? t.fg("dim", " · " + herramienta) : ""),
				derecha: t.fg(
					trabajando ? "success" : "dim",
					trabajando
						? (acciones().etapa?.()?.toLowerCase() ?? "trabajando")
						: ultimaDuracion !== undefined
							? `terminó en ${minutos(ultimaDuracion)}`
							: "esperando",
				),
			},
			...((globalThis as { [k: symbol]: { filas: FilaDeSubagente[] } | undefined })[Symbol.for("organizacion-agentica.subagentes")]?.filas ?? [])
				.filter((f) => f.fin === undefined || Date.now() - f.fin < 120_000)
				.flatMap((f) => renglonesDeSubagente(f, t)),
			...(tableroVigente() ? [{ texto: t.fg("accent", "  ▦ ver el tablero"), alClic: verTablero }] : []),
		],
		cuentas: filasDeCuentas(cuentasConectadas(), { consumoDe, nombreDe: nombreDeCuenta, enUso: ctxActual?.model?.provider }).map((f) => ({
			texto: `${t.fg(f.enUso ? "accent" : "dim", f.enUso ? "●" : "○")} ${t.fg("text", f.nombre)}${f.cuenta === cuentaVista ? " 👁" : ""}`,
			derecha: t.fg(f.conDato ? "muted" : "dim", f.texto),
			alClic: () => {
				cuentaVista = f.enUso ? undefined : f.cuenta;
				pantallaActual?.requestRender();
			},
		})),
		integraciones: [
			[...(datosPie?.getExtensionStatuses().entries() ?? [])].map(([clave, texto]) =>
				clave === "engram" ? { texto: renglonMemoria(texto, ctxActual?.cwd ?? process.cwd()), derecha: t.fg("dim", "memoria entre sesiones") } : { texto },
			),
			[renglonDeSkills(t)],
			renglonesMcp(servidoresMcp(pi.getAllTools(), ctxActual?.cwd ?? process.cwd(), registradosDe(pi)), t),
		],
	});
	const VOLVER_MODELO = "‹ Volver";
	const elegirModelo = async () => {
		const ctx = ctxActual;
		if (!ctx) return;
		const registro = ctx.modelRegistry;
		const lista = registro.getAvailable();
		const viaDe = (m: (typeof lista)[number]) => (esSuscripcion(m, (x) => registro.isUsingOAuth(x)) ? "suscripción" : esLocal(m) ? "local" : "API");
		const cuentas = cuentasDeModelos(lista, nombreDeCuenta, viaDe);
		if (!cuentas.length) {
			ctx.ui.notify("Todavía no hay modelos con la sesión iniciada: conecta una cuenta en /ayuda → Modelos → Conectar una cuenta.", "warning");
			return;
		}
		const enUso = cuentaDelModelo(cuentas, ctx.model);
		let cuenta = cuentas.length === 1 ? cuentas[0] : undefined;
		let todos = false;
		while (true) {
			if (!cuenta) {
				const etiqueta = await elegirConMouse(ctx, "Elige la cuenta", cuentas.map((c) => c.etiqueta), enUso?.etiqueta);
				cuenta = cuentas.find((c) => c.etiqueta === etiqueta);
				todos = false;
				if (!cuenta) break;
			}
			const actual = cuenta === enUso ? ctx.model?.id : undefined;
			const { visibles, escondidos } = todos ? { visibles: cuenta.modelos, escondidos: 0 } : modelosRecientes(cuenta.modelos, actual);
			const verTodos = escondidos ? `Ver todos (${escondidos} más)` : undefined;
			const volver = todos || cuentas.length > 1;
			const nombreDeModelo = nombresDeModelos(visibles);
			const opciones = [...(volver ? [VOLVER_MODELO] : []), ...visibles.map(nombreDeModelo), ...(verTodos ? [verTodos] : [])];
			const enUsoAqui = visibles.find((m) => m.id === actual);
			const elegido = await elegirConMouse(ctx, todos ? `Todos los modelos de ${cuenta.nombre}` : `Modelos de ${cuenta.nombre}`, opciones, enUsoAqui && nombreDeModelo(enUsoAqui));
			if (elegido === verTodos && verTodos) {
				todos = true;
				continue;
			}
			if (elegido === VOLVER_MODELO) {
				if (todos) todos = false;
				else cuenta = undefined;
				continue;
			}
			const modelo = visibles.find((m) => nombreDeModelo(m) === elegido);
			if (modelo && !(await pi.setModel(modelo))) ctx.ui.notify("Ese modelo no tiene la sesión iniciada.", "warning");
			break;
		}
		pantallaActual?.requestRender();
	};
	const VER_CONTEXTO = "En qué se va el contexto";
	const COMPACTAR = "Compactar (resumir la conversación para liberar espacio)";
	const menuContexto = async () => {
		const ctx = ctxActual;
		if (!ctx) return;
		const elegido = await elegirConMouse(ctx, "Contexto de esta conversación", [VER_CONTEXTO, COMPACTAR]);
		if (!elegido) return;
		if (trabajando) {
			ctx.ui.notify("Espera a que termine la respuesta (o presiona Esc para detenerla).", "warning");
			return;
		}
		pi.sendUserMessage(elegido === VER_CONTEXTO ? "/contexto" : "/compactar", { expandPromptTemplates: true });
	};
	const elegirEsfuerzo = async () => {
		const ctx = ctxActual;
		if (!ctx) return;
		const elegido = await elegirConMouse(ctx, "Elige el esfuerzo", ESFUERZOS, pi.getThinkingLevel());
		if (elegido) pi.setThinkingLevel(elegido as Parameters<typeof pi.setThinkingLevel>[0]);
		pantallaActual?.requestRender();
	};
	acciones().modelo = async (ctx) => { ctxActual = ctx; await elegirModelo(); };
	acciones().esfuerzo = async (ctx) => { ctxActual = ctx; await elegirEsfuerzo(); };
	acciones().avisoEnPantalla = (texto, tipo) => ctxActual?.ui.notify(texto, tipo);

	pi.on("session_start", async (_evento, ctx) => {
		contarTokens(ctx);
		ctxActual = ctx;
		if (ctx.mode !== "tui") return;
		if (!sesion) sesion = anotarSesion(basename(ctx.cwd), ctx.cwd, (t) => ctx.ui.setTitle(t));
		else sesion.titulo();
		sesion.datos({ modelo: ctx.model?.id, cuenta: ctx.model?.provider });
		ponerNombreEnPestana();
		const propia = sesion;
		acciones().sesion = { yo: () => propia.yo(), datos: (d) => propia.datos(d) };
		dejarDeEscuchar?.();
		dejarDeEscuchar = ctx.ui.onTerminalInput(() => {
			const e = sesion?.yo().estado;
			if (e === "termino" || e === "error") sesion?.estado("libre");
			return undefined;
		});
		dejarDeVigilar?.();
		const dejarLectores = vigilarLectores(ctx.modelRegistry.getAll(), undefined, (p) => ctx.modelRegistry.getApiKeyForProvider(p));
		const dejarCuentas = vigilarConsumos(() => pantallaActual?.requestRender());
		dejarDeVigilar = () => {
			dejarLectores();
			dejarCuentas();
		};
		dejarDeMirarMcp?.();
		let resumenMcp = "";
		const relojMcp = setInterval(() => {
			const ahora = servidoresMcp(pi.getAllTools(), ctx.cwd, registradosDe(pi)).map((x) => `${x.nombre}:${x.herramientas}:${x.apagado}`).join("|");
			if (ahora !== resumenMcp) { resumenMcp = ahora; pantallaActual?.requestRender(); }
		}, 10_000);
		relojMcp.unref?.();
		dejarDeMirarMcp = () => clearInterval(relojMcp);
		ctx.ui.setFooter((_tui, _tema, datos) => {
			datosPie = datos;
			return { render: () => [], invalidate() {} };
		});
		const temaApp = ctx.ui.theme;
		ctx.ui.setEditorComponent((tui, tema, teclas) => {
			const editor = new EditorConAyuda(tui, tema, teclas, temaApp.fg("dim", AYUDA_CHAT), temaApp as unknown as Tema);
			acciones().razonamientoOculto = () => pi.getSettings().hideThinkingBlock === true;
			acciones().razonamiento = (oculto) => {
				if (oculto !== (pi.getSettings().hideThinkingBlock === true)) editor.actionHandlers.get("app.thinking.toggle")?.();
				ocultarHerramientas(oculto);
				tui.requestRender();
			};
			if (!razonamientoOcultadoAlAbrir) {
				razonamientoOcultadoAlAbrir = true;
				setTimeout(() => acciones().razonamiento?.(true), 0);
			}
			return editor;
		});
		ctx.ui.setWidget("oa-explorador", (tui, tema) => {
			desinstalar?.();
			pantallaActual = tui;
			const terminal = tui.terminal as typeof tui.terminal & { setTitle(t: string): void; oaTitulo?: boolean };
			if (!terminal.oaTitulo) {
				terminal.oaTitulo = true;
				const poner = terminal.setTitle.bind(terminal);
				terminal.setTitle = (titulo: string) => poner((globalThis as Record<symbol, unknown> & { [TITULO_VIGENTE]?: () => string | undefined })[TITULO_VIGENTE]?.() ?? titulo);
			}
			sesion?.titulo();
			const t = tema as unknown as Tema;
			(tui as TUI & { scrollToEndIndicator?: () => string }).scrollToEndIndicator = () => t.bg("selectedBg", t.fg("text", " ↓ Ir al último mensaje "));
			const barra = crearBarra(
				t,
				datos,
				() => void conUnaVez(elegirModelo),
				() => void conUnaVez(elegirEsfuerzo),
				() => void conUnaVez(async () => { if (ctxActual) await elegirModo(ctxActual); }),
				() => void conUnaVez(menuContexto),
				() => {
					const a = acciones();
					a.razonamiento?.(!(a.razonamientoOculto?.() ?? true));
				},
				{ alClicReparto: () => void conUnaVez(() => acciones().reparto?.menu()), alClicCuenta: () => void conUnaVez(menuCuentas) },
			);
			const cabecera = crearCabecera(t, nombreConversacion, () => { const yo = sesion?.yo(); return { proyecto: yo?.proyecto, parte: yo?.parte, proposito: yo?.proposito }; }, alClicCabecera);
			const quitarInstalacion = instalar(tui, t, ctx.cwd, barra, cabecera, () => datosPanel(t));
			const dejarModo = alCambiarModo(() => tui.requestRender());
			desinstalar = () => { dejarModo(); quitarInstalacion?.(); };
			return { render: () => [], invalidate() {} };
		});
	});
	pi.on("session_shutdown", async () => {
		dejarDeMirarMcp?.();
		dejarDeMirarMcp = undefined;
		dejarDeVigilar?.();
		dejarDeVigilar = undefined;
		desinstalar?.();
		desinstalar = undefined;
	});
}
