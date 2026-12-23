import { abrirEnLaLista, anotarAcceso } from "../lib/accesos.ts";
import { conUnaVez, ocupado, unaVez } from "../lib/una-vez.ts";
import { dondeAbrir } from "../lib/panel-proyectos.ts";
import { sinCodigo } from "../lib/integraciones.ts";
import { type ExtensionAPI, type ExtensionCommandContext, type ExtensionContext, getAgentDir } from "@earendil-works/pi-coding-agent";
import { anotarUbicacion, carpetaDelProyectoDe, detectarMudanza, memoriaDelProyectoActiva, mismaRuta, type Mudanza, ramaReubicada, repararMudanza } from "../lib/mudanza.ts";
import { enOtroIdioma } from "../lib/medicion.ts";
import { motorDeMemoriam } from "../lib/memoria-vista.ts";
import { agregarEspacio, asegurarDivisiones, borrarOrigenSiVacio, darDeAlta, darDeAltaEnSitio, darDeAltaMonolitico, discosDelEquipo, esCarpetaProtegida, opcionesDeEspacio, escribirSesionEn, espaciosDeProyectos, estaOculto, ocultarProyecto, fueraDeLosEspacios, vistaDeProyectos, MOTIVO_REPO_AJENO, motivoParaNoSerTrabajo, parteValida, PEDIDO_DE_MAPA, ponerReciente, quitarReciente } from "../lib/espacios.ts";
import { Text } from "@earendil-works/pi-tui";
import { randomUUID } from "node:crypto";
import { existsSync, readdirSync } from "node:fs";
import { basename, dirname, join, relative, resolve } from "node:path";
import { lanzarSuelto } from "../lib/lanzar.ts";
import { borrar } from "../lib/borrar.ts";
import { MODULAR, MONOLITICO } from "../lib/espacios-lista.ts";
import { cambioDespuesDe, copiarCarpeta, copiarConversaciones, destinoEnMonolitico, discoConPapelera, enLaPapeleraAlCerrar, enMonolitico, motivoParaNoMover } from "../lib/mover-a-monolitico.ts";
import { enModular, motivoParaNoPasar, pasarAModular } from "../lib/pasar-a-modular.ts";
import { agregarParte, conectarParte, parteDeLaCarpeta, partesDeLaFicha, partesEnElDisco, perfilesDelCatalogo } from "../lib/partes.ts";
import { carpetaComun } from "../lib/comun.ts";
import { listarHuecos } from "../memoriam/pi/wiki/huecos.ts";
import { acciones } from "../lib/acciones.ts";
import { notasDeAntes, traerNotas } from "../lib/memoria-de-antes.ts";
import { carpetas, nombreDeCarpeta, proyectosAdentro } from "../lib/puntos.ts";
import { resultadoTrasUnir } from "../lib/resultado.ts";
import { confirmar, elegirConMouse, pedirTexto } from "../lib/selector.ts";
import {
	abrirRama,
	cambiosDeRama,
	diferenciaEnRama,
	asegurarNota,
	guardarRama,
	limpiarRamas,
	parteDeCarpeta,
	parteDeProposito,
	ponerUnion,
	ramaDe,
	ramaDeLaCarpeta,
	unirRama,
	mensajeDeLaRama,
	motivoDeUnionFallida,
	buscarProyecto,
	buscarProposito,
	proyectoDeCarpeta,
	cambiarEstado,
	proyectoEnMarkdown,
	proyectoEnTexto,
	crearProposito,
	ESTADOS,
	AL_TERMINAR_PROPOSITO,
	asignarProposito,
	GLIFO_ESTADO,
	ocupadoPor,
	lineaProposito,
	listarProyectos,
	listarPropositos,
	raizProyectos,
	resumenProyecto,
	TEXTO_ESTADO,
	type Proyecto,
	esDeUnSoloTrabajo,
	type EstadoProposito,
	type Proposito,
} from "../lib/proyectos.ts";
import { dejarHerencia, enviarCarta, guardarDetalles, leerDetalles, leerSesiones, tomarHerencia, type Detalles } from "../lib/sesiones.ts";
import { enEspanol } from "../lib/herramientas.ts";
import { frenoDelCierre } from "../lib/guarda-plan.ts";
import { hostname, userInfo } from "node:os";
import { leerProcesos, vivo } from "../lib/procesos.ts";
import type { Asignado } from "../lib/proyectos.ts";

function yoEnElTablero(): Asignado {
	let persona = "";
	try {
		persona = userInfo().username;
	} catch {
		persona = "";
	}
	const numero = acciones().sesion?.yo().numero;
	return { quien: [persona || "Persona", numero ? `sesión ${numero}` : ""].filter(Boolean).join(" · "), equipo: hostname(), pid: process.pid, desde: Date.now() };
}

const TIPO_PROPOSITO = "oa-proposito";
const VOLVER = "‹ Volver";
type ConVolver = "volver";
const MAX_RESPUESTA = 1200;
const REGLAS_AVANCE = [
	"<avance>",
	"A person supervises this session from a board that shows, in plain words, what you are doing. Keep it current with the avance tool:",
	"- Before your first other tool call in a request, call avance once with what you are about to do (ahora).",
	"- Call it again when the focus of your work changes, or when you reach a result or decision worth recording (logrado), and say what remains or what you need from the user (falta).",
	"- Write it in the user's language, for a non-technical person, about the goal (what is being searched, decided or built), never naming tools or commands.",
	"- Answers that need no tools do not need it.",
	"</avance>",
].join("\n");

const PARAMETROS = {
	type: "object",
	additionalProperties: false,
	required: ["ahora"],
	properties: {
		ahora: {
			type: "string",
			description:
				"What you are doing now, one short sentence in the user's language, written for a non-technical person and about the goal, never about the tool (e.g. 'Buscando el stack tecnológico para la página web', not 'usando grep').",
		},
		logrado: { type: "string", description: "A result or decision just reached, if any (one sentence)." },
		falta: { type: "string", description: "What remains, or what you need from the user, if any (one sentence). Empty string clears it." },
	},
};
type Params = { ahora: string; logrado?: string; falta?: string };

const REGLAS_PROYECTOS = [
	"<proyectos>",
	"Sessions start without a project: questions and loose tasks need none. Use the proyectos tool (it manages projects) only when the work is for a project (the user says so, or a request from another session names one):",
	"- First check the list (listar); link to the existing project and purpose when they match, even if spelled differently. A new purpose needs crear=true. New projects are created only by the person (👤 menu, ＋ Crear proyecto), which gives them their code: never invent one.",
	"- A project is linked first; the purpose (what this session is for) comes after, inside that project.",
	"- Before working on a purpose, read the project's other purposes (ver): their results and material are the input left by other environments.",
	"- A project's folder only groups its numbered parts, each with its own Git. Work and leave the material inside the part where this session is. When the purpose is done, mark it culminado with resultado: what was done and where the material is.",
	"- Never change another purpose's state; only this session's.",
	"- A session opened for a project's purpose from another session works on its own branch of that part's Git, in <part>\\worktrees\\<purpose>: it edits the original files there (never copies) and, when done, asks for the union with pedir_union. A person always decides the union; never merge, copy back or mark culminado yourself.",
	"</proyectos>",
].join("\n");
const BLOQUE_ACTUAL = /\n*<proyecto_actual>[\s\S]*?<\/proyecto_actual>/;

const PARAMETROS_PROYECTOS = {
	type: "object",
	additionalProperties: false,
	required: ["accion"],
	properties: {
		accion: { type: "string", enum: ["listar", "ver", "asociar", "estado", "pedir_union"], description: "What to do (see the tool description)." },
		proyecto: { type: "string", description: "For ver and asociar: the project's name." },
		proposito: { type: "string", description: "For asociar: the purpose's name inside that project, a few words." },
		crear: { type: "boolean", description: "For asociar: true to create the purpose when it does not exist yet. Only after checking the list. Projects are never created with this tool." },
		estado: { type: "string", enum: ["sin_iniciar", "en_proceso", "culminado"], description: "For estado: the new state of this session's purpose." },
		resultado: { type: "string", description: "For estado (required for culminado) and pedir_union (required): what was done and where the material is, in plain words for the next environment and for the person who approves (a non-technical person): no commit hashes or Git jargon, and file paths in the part's main folder, not the branch folder." },
	},
} as const;
type ParamsProyectos = { accion: "listar" | "ver" | "asociar" | "estado" | "pedir_union"; proyecto?: string; proposito?: string; crear?: boolean; estado?: EstadoProposito; resultado?: string };

export default function tablero(pi: ExtensionAPI): void {
	if (process.env.GENTLE_PI_AGENTS_CHILD === "1") return;
	acciones().confirmar = (ctx, titulo, mensaje, textos) => confirmar(ctx as ExtensionContext, titulo, mensaje, textos);
	let detalles: Detalles = { logrados: [] };
	let ultimoTexto = "";
	let avanceEsteTurno = false;

	const guardar = () => guardarDetalles(detalles);
	const ponerActividad = (texto: string | undefined) => acciones().sesion?.datos({ actividad: texto });

	type EnRama = { nombre: string; carpeta: string; padre?: number };
	let actual: { proyecto: Proyecto; proposito?: Proposito; rama?: EnRama } | undefined;
	let ctxActual: ExtensionContext | undefined;
	pi.on("session_shutdown", () => {
		try {
			if (actual) anotarAcceso(actual.proyecto.carpeta);
		} catch {
		}
		ctxActual = undefined;
	});

	const carpetaDeTrabajo = () => (actual ? (actual.rama?.carpeta ?? ctxActual?.cwd ?? actual.proyecto.carpeta) : undefined);
	const publicar = () => {
		acciones().sesion?.datos({
			proyecto: actual?.proyecto.nombre,
			proposito: actual?.proposito?.nombre,
			parte: actual && actual.proyecto.modo !== "unico" && !esDeUnSoloTrabajo(actual.proyecto.carpeta) ? parteDeLaCarpeta(actual.proyecto.carpeta, carpetaDeTrabajo() ?? "") : undefined,
			estadoProposito: actual?.proposito ? TEXTO_ESTADO[actual.proposito.estado] + (actual.proposito.union ? ", pide unir" : "") : undefined,
			carpetaProposito: carpetaDeTrabajo(),
		});
		acciones().redibujarPanel?.();
		try {
			if (actual && acciones().textoAbierto?.() === `proyecto:${actual.proyecto.id}`) mostrarProyecto(actual.proyecto, actual.proposito?.id);
		} catch {
		}
	};
	const mostrarProyecto = (c: Proyecto, propositoActual?: string) =>
		acciones().abrirTexto?.({
			id: `proyecto:${c.id}`,
			titulo: `PROYECTO: ${c.nombre.toUpperCase()}`,
			subtitulo: resumenProyecto(c),
			markdown: proyectoEnMarkdown(c, propositoActual),
		}) ?? false;
	const mostrarHuecos = (c: Proyecto) => {
		const { abiertos, resueltos } = listarHuecos(carpetaComun(c.carpeta));
		const fila = (h: { id: string; linea: string }) => `* **${h.id}** ${h.linea.replace(/^\* \[H\d+\] /, "")}`;
		const markdown = [
			"**Abiertas** (responder en la próxima oportunidad):",
			abiertos.length ? abiertos.map(fila).join("\n") : "_No hay preguntas abiertas._",
			"**Resueltas:**",
			resueltos.length ? resueltos.slice(0, 20).map(fila).join("\n") : "_Todavía ninguna._",
		].join("\n\n");
		return acciones().abrirTexto?.({ id: `huecos:${c.id}`, titulo: `PREGUNTAS ABIERTAS: ${c.nombre.toUpperCase()}`, subtitulo: "lo que apareció trabajando y falta saber", markdown }) ?? false;
	};
	const refrescarVistas = () => {
		try {
			if (!actual) return;
			const abierto = acciones().textoAbierto?.();
			if (abierto === `huecos:${actual.proyecto.id}`) mostrarHuecos(actual.proyecto);
			else if (abierto === `proyecto:${actual.proyecto.id}`) mostrarProyecto(actual.proyecto, actual.proposito?.id);
		} catch {
		}
	};
	const refrescar = () => {
		if (!actual) return;
		const c = buscarProyecto(actual.proyecto.nombre);
		if (!c) return;
		actual = { ...actual, proyecto: c, proposito: actual.proposito ? (buscarProposito(c, actual.proposito.id) ?? actual.proposito) : undefined };
		publicar();
	};
	const asociar = (proyecto: Proyecto | undefined, proposito?: Proposito, guardarEnConversacion = true, rama?: EnRama) => {
		if (proposito?.estado === "en_proceso" && !(guardarEnConversacion === false && ocupadoPor(proposito, yoEnElTablero(), vivo))) {
			try {
				proposito = asignarProposito(proposito, yoEnElTablero());
			} catch {
			}
		}
		const enRama = proposito ? (rama ?? ramaDeLaCarpeta(ctxActual?.cwd ?? process.cwd(), proposito)) : undefined;
		if (proyecto && proyecto.carpeta !== actual?.proyecto.carpeta) {
			try {
				abrirEnLaLista(proyecto.carpeta);
			} catch {
			}
		}
		actual = proyecto ? { proyecto, proposito, rama: enRama } : undefined;
		if (proposito && !actual?.rama) {
			try {
				asegurarNota(proposito, ctxActual?.cwd ?? process.cwd());
			} catch {
			}
		}
		publicar();
		const nombre = [proyecto?.nombre, proposito?.nombre].filter(Boolean).join(" · ");
		if (nombre && (guardarEnConversacion || !ctxActual?.sessionManager.getSessionName?.()?.trim())) pi.setSessionName(nombre);
		if (guardarEnConversacion) pi.appendEntry(TIPO_PROPOSITO, { proyecto: proyecto?.nombre ?? "", proposito: proposito?.nombre ?? "", rama: actual?.rama });
	};
	const asociarPorNombre = (proyecto?: string, proposito?: string, guardarEnConversacion = true, rama?: EnRama) => {
		if (!proyecto?.trim()) return asociar(undefined, undefined, guardarEnConversacion);
		const c = buscarProyecto(proyecto);
		if (!c) return asociar(undefined, undefined, guardarEnConversacion);
		let p = proposito?.trim() ? crearProposito(c, proposito).proposito : undefined;
		const enRama = rama && (existsSync(rama.carpeta) ? rama : ramaReubicada(rama, ctxActual?.cwd ?? process.cwd()));
		if (p?.estado === "culminado" && !enRama) p = undefined;
		asociar(c, p, guardarEnConversacion, enRama);
	};
	const soltarSiCulminado = (q: Proposito) => {
		if (!actual) return;
		if (q.estado === "culminado" && !actual.rama) asociar(actual.proyecto, undefined);
		else {
			actual.proposito = q;
			publicar();
		}
	};
	acciones().asociacion = () => (actual ? { proyecto: actual.proyecto.nombre, proposito: actual.proposito?.nombre, rama: actual.rama } : undefined);
	let arranco = false;
	let llegoDeOtra = false;
	acciones().ponerProposito = (proyecto, proposito, rama) => {
		try {
			asociarPorNombre(proyecto, proposito, true, rama);
			if (!arranco) llegoDeOtra = true;
		} catch {
		}
	};
	acciones().prepararRama = async (proyecto, proposito, cwd) => {
		const c = buscarProyecto(proyecto);
		if (!c) throw new Error(`No existe el proyecto "${proyecto}". Los proyectos nuevos se crean con 👤 → ＋ Crear proyecto.`);
		const parte = await parteDeCarpeta(c, cwd);
		const p = crearProposito(c, proposito).proposito;
		const r = await abrirRama(parte, p);
		return { rama: r.rama, carpeta: r.carpeta };
	};

	const pendientesDeUnion = (c: Proyecto) => listarPropositos(c).filter((p) => p.union);

	const verCambios = async (ctx: ExtensionContext, c: Proyecto, p: Proposito) => {
		const parte = parteDeProposito(p);
		const { base, archivos } = await cambiosDeRama(parte, p.union!.rama);
		if (!archivos.length) return ctx.ui.notify("La rama no trae cambios frente a la carpeta principal.", "info");
		const LETRA: Record<string, "M" | "A" | "D"> = { M: "M", A: "A", D: "D" };
		const filas = archivos.map((a) => `${a.estado === "A" ? "nuevo" : a.estado === "D" ? "borrado" : "cambiado"}  ${a.ruta}  +${a.mas} −${a.menos}`);
		const elegido = await elegirConMouse(ctx, `Lo que cambia "${p.nombre}"`, filas, undefined, ancho(p.nombre, filas));
		if (elegido === undefined) return;
		const a = archivos[filas.indexOf(elegido)]!;
		const ok = acciones().abrirDiferencia?.({
			relativa: a.ruta,
			letra: LETRA[a.estado] ?? "M",
			mas: a.mas,
			menos: a.menos,
			titulo: `${c.nombre} · ${p.nombre}`,
			obtener: () => diferenciaEnRama(parte, base, p.union!.rama, a.ruta),
		});
		if (!ok) ctx.ui.notify((await diferenciaEnRama(parte, base, p.union!.rama, a.ruta)) ?? "Sin diferencias.", "info");
	};

	const avisarA = (pid: number, accion: "cerrar" | "seguir" | "rechazo", texto: string, c: Proyecto, p: Proposito) => {
		const propia = acciones().sesion?.yo();
		try {
			enviarCarta(pid, { id: randomUUID(), tipo: "decision", accion, de: { pid: process.pid, numero: propia?.numero ?? 0, nombre: propia?.nombre ?? "" }, texto, proyecto: c.nombre, proposito: p.nombre });
		} catch {
		}
	};

	let decidiendo = false;
	const decidirUnion = async (ctx: ExtensionContext, c: Proyecto, p: Proposito, conVolver = false): Promise<void | ConVolver> => {
		if (!p.union) return;
		const VER = "Ver los cambios";
		const CULMINAR = "Unir y dar por culminado";
		const SEGUIR = "Unir y seguir trabajando";
		const RECHAZAR = "Rechazar";
		for (;;) {
			const { archivos } = await cambiosDeRama(parteDeProposito(p), p.union.rama);
			const titulo = `${c.nombre} · ${p.nombre} pide unir: ${p.union.resumen}`;
			const opciones = [...(conVolver ? [VOLVER] : []), `${VER} (${archivos.length} ${archivos.length === 1 ? "archivo" : "archivos"})`, CULMINAR, SEGUIR, RECHAZAR];
			const elegido = await elegirConMouse(ctx, titulo, opciones, undefined, ancho(titulo, opciones));
			if (elegido === undefined) return ctx.ui.notify(`El pedido de unión de "${p.nombre}" queda esperando: decídelo en la pestaña UNIR, con clic en su rama y en [ Unir a main ].`, "info");
			if (elegido === VOLVER) return "volver";
			if (elegido.startsWith(VER)) {
				await verCambios(ctx, c, p);
				continue;
			}
			const union = p.union;
			if (elegido === RECHAZAR) {
				const motivo = await pedirTexto(ctx, "¿Por qué no se une? (lo lee la sesión que lo pidió)");
				if (motivo === undefined) continue;
				ponerUnion(p, undefined);
				avisarA(union.pid, "rechazo", motivo.trim() || "La persona no aprobó la unión.", c, p);
				ctx.ui.notify(`No se unió "${p.nombre}".`, "info");
				refrescar();
				return;
			}
			const cerrar = elegido === CULMINAR;
			const r = await unirRama(parteDeProposito(p), union.rama, p.nombre, cerrar);
			if (!r.ok) {
				const { paraLaRama, paraTi } = motivoDeUnionFallida(r, p.nombre);
				if (paraLaRama) {
					ponerUnion(p, undefined);
					avisarA(union.pid, "rechazo", paraLaRama, c, p);
				}
				ctx.ui.notify(paraTi, "warning");
				refrescar();
				return;
			}
			let q = ponerUnion(p, undefined);
			if (cerrar) {
			const resumen = resultadoTrasUnir(union.resumen, parteDeProposito(p), nombreDeCarpeta(p.nombre));
			q = cambiarEstado(q, "culminado", `${resumen} (unido a la carpeta principal)`, ctx.cwd);
				avisarA(union.pid, "cerrar", "La persona aprobó la unión y dio el propósito por culminado.", c, q);
				ctx.ui.notify(`Unido: "${p.nombre}" quedó culminado. Su carpeta aparte y su rama se borran${r.pendiente ? " al cerrarse su pestaña (se cierra sola)" : ""}.`, "info");
				if (r.pendiente) {
					let vueltas = 0;
					const reloj = setInterval(() => {
						void limpiarRamas(c).then((quedan) => {
							if (!quedan.length || ++vueltas > 36) clearInterval(reloj);
						}).catch(() => clearInterval(reloj));
					}, 5000);
					reloj.unref();
				}
			} else {
				avisarA(union.pid, "seguir", "La persona aprobó la unión; el propósito sigue abierto.", c, q);
				ctx.ui.notify(`Unido: los cambios de "${p.nombre}" ya están en la carpeta principal; el propósito sigue abierto.`, "info");
			}
			refrescar();
			return;
		}
	};
	const revisarUniones = async (ctx: ExtensionContext, c: Proyecto, conVolver = false): Promise<void | ConVolver> => {
		if (decidiendo) return;
		decidiendo = true;
		try {
			for (const p of pendientesDeUnion(c)) if ((await decidirUnion(ctx, c, p, conVolver)) === "volver") return "volver";
		} catch (e) {
			ctx.ui.notify(`No se pudo revisar el pedido de unión: ${(e as Error).message}`, "error");
		} finally {
			decidiendo = false;
		}
	};
	const propositoDeRama = (rama: string) => {
		const c = actual?.proyecto ?? (ctxActual ? proyectoDeCarpeta(ctxActual.cwd) : undefined);
		return c ? listarPropositos(c).find((p) => ramaDe(p) === rama && p.estado !== "culminado") : undefined;
	};
	acciones().propositoAbiertoDeRama = (rama) => propositoDeRama(rama)?.nombre;
	acciones().cerrarPropositoDescartado = (rama) => {
		const p = propositoDeRama(rama);
		if (!p) return false;
		const q = cambiarEstado(p.union ? ponerUnion(p, undefined) : p, "culminado", "Descartado: su versión paralela se borró sin unirse.", ctxActual?.cwd);
		if (actual?.proposito?.id === q.id) soltarSiCulminado(q);
		refrescar();
		acciones().releerProyectos?.();
		return true;
	};
	acciones().unirRamaDeProposito = async (rama) => {
		const ctx = ctxActual;
		const c = actual?.proyecto ?? (ctx ? proyectoDeCarpeta(ctx.cwd) : undefined);
		const p = c ? listarPropositos(c).find((x) => ramaDe(x) === rama) : undefined;
		if (!c || !p || !ctx) return false;
		if (!p.union) {
			ctx.ui.notify(`La rama de "${p.nombre}" es de un propósito: se une cuando su pestaña pide la unión, y decides en la ventana que avisa. Si su pestaña ya no está, ábrela desde UNIR → RAMAS (Abrir su pestaña) y pídele que pida la unión.`, "info");
			return true;
		}
		if (decidiendo) return true;
		decidiendo = true;
		try {
			await decidirUnion(ctx, c, p);
		} catch (e) {
			ctx.ui.notify(`No se pudo revisar el pedido de unión: ${(e as Error).message}`, "error");
		} finally {
			decidiendo = false;
		}
		return true;
	};
	acciones().recibirUnion = (proyecto) => {
		acciones().avisar?.("pregunta");
		acciones().releerGit?.();
		const c = proyecto ? buscarProyecto(proyecto) : undefined;
		if (c && ctxActual) void revisarUniones(ctxActual, c);
	};
	acciones().recibirDecision = (accion, texto) => {
		const ctx = ctxActual;
		refrescar();
		if (accion === "rechazo") {
			acciones().avisar?.("sesion");
			pi.sendUserMessage(`⛔ La unión de tu trabajo no se aprobó: ${texto}\n\nCorrige lo necesario en esta carpeta y vuelve a pedir la unión con la herramienta proyectos (pedir_union).`, ctx && !ctx.isIdle() ? { deliverAs: "followUp" } : undefined);
			return;
		}
		if (accion === "seguir") return ctx?.ui.notify("La persona unió tu trabajo con la carpeta principal; el propósito sigue abierto.", "info");
		ctx?.ui.notify("Propósito culminado y unido. Esta sesión se cierra en unos segundos y su carpeta aparte se borra.", "info");
		const cerrarCuandoLibre = (intentos = 0) =>
			setTimeout(() => {
				if (ctx && !ctx.isIdle() && intentos < 120) return cerrarCuandoLibre(intentos + 1);
				ctx?.shutdown();
			}, 4000);
		cerrarCuandoLibre();
	};

	const NUEVO_PROYECTO = "＋ Crear proyecto";
	const NUEVO_PROPOSITO = "＋ Crear propósito nuevo";
	const QUE_ES_UN_PROPOSITO = "Un propósito es una meta con final dentro del proyecto: en un evento, por ejemplo, «Lugar y fecha» o «Presupuesto». Guarda su avance para retomarlo otro día.";
	const SIN_PROPOSITO = "Por ahora sin propósito";
	const ancho = (titulo: string, opciones: string[]) => ({ ancho: Math.min(90, Math.max(46, titulo.length + 6, ...opciones.map((o) => o.length + 8))) });

	const OTRA_RUTA = "✎ Escribir otra carpeta…";
	const OTRO_ESPACIO = "＋ Agregar otro espacio de proyectos";
	const pedirEspacioNuevo = async (ctx: ExtensionContext): Promise<string | undefined> => {
		const titulo = "¿En qué carpeta van los proyectos? (espacio de proyectos)";
		const opciones = [...opcionesDeEspacio(ctx.cwd, discosDelEquipo()), OTRA_RUTA];
		const elegido = await elegirConMouse(ctx, titulo, opciones, opciones[0], { ...ancho(titulo, opciones), detalle: ["Ahí van los proyectos que crees; si ya tienes proyectos en una carpeta, elígela y aparecen en PROYECTOS. Se crea si no existe, y puedes sumar otras en PROYECTOS → ⚙ Elegir qué proyectos ver."] });
		if (elegido === undefined) return undefined;
		const ruta = elegido === OTRA_RUTA ? await pedirTexto(ctx, titulo, `Por ejemplo: ${opciones[0]}`) : elegido;
		if (!ruta?.trim()) return undefined;
		return agregarEspacio(ruta);
	};
	const elegirEspacio = async (ctx: ExtensionContext): Promise<string | undefined> => {
		const espacios = espaciosDeProyectos();
		if (!espacios.length) return pedirEspacioNuevo(ctx);
		if (espacios.length === 1) return espacios[0];
		const titulo = "¿En qué espacio va el proyecto?";
		const filas = espacios.map((r) => `${basename(r) || r}  ·  ${dirname(r)}`);
		const opciones = [...filas, OTRO_ESPACIO];
		const elegido = await elegirConMouse(ctx, titulo, opciones, filas[0], ancho(titulo, opciones));
		if (elegido === undefined) return undefined;
		return elegido === OTRO_ESPACIO ? pedirEspacioNuevo(ctx) : espacios[filas.indexOf(elegido)];
	};

	const pedirDato = async (ctx: ExtensionContext, titulo: string, ayuda: string, validar?: (t: string) => string | undefined): Promise<string | undefined> => {
		for (;;) {
			const texto = await pedirTexto(ctx, titulo, ayuda);
			if (texto === undefined) return undefined;
			const error = validar?.(texto);
			if (!error) return texto.trim();
			ctx.ui.notify(error, "warning");
		}
	};

	const PARA_UN_TRABAJO = "Monolítico · un solo trabajo";
	const PARA_PARTES = "Modular · con partes que se unen";
	const OTRO_NOMBRE = "✎ Otro nombre (escribirlo)";
	const NOMBRE_DE_LA_PARTE = "Nombre de la parte (lo que se trabaja en ella)";
	const NOMBRE_DE_LO_QUE_HAY = "¿Cómo se llama lo que ya tienes? (será su primera parte; las nuevas se suman después)";
	const elegirParteNueva = async (ctx: ExtensionContext, usadas: string[], pregunta = NOMBRE_DE_LA_PARTE): Promise<{ nombre: string; perfil?: string } | undefined> => {
		const usada = (n: string) => usadas.some((u) => u.toLowerCase() === n.trim().toLowerCase());
		const libres = perfilesDelCatalogo().filter((p) => !usada(p.nombre));
		if (libres.length) {
			const titulo = "¿Qué perfil trabaja en esta parte?";
			const opciones = [...libres.map((p) => p.nombre), OTRO_NOMBRE];
			const elegido = await elegirConMouse(ctx, titulo, opciones, opciones[0], { ...ancho(titulo, opciones), detalle: ["La carpeta de la parte toma el nombre del perfil, y ese nombre no se cambia después."] });
			if (elegido === undefined) return undefined;
			if (elegido !== OTRO_NOMBRE) return { nombre: elegido, perfil: elegido };
		}
		for (;;) {
			const nombre = await pedirDato(ctx, pregunta, "obligatorio", (t) =>
				!parteValida(t) ? 'Ese nombre no sirve para una carpeta (no puede ir vacío, llevar \\ / : * ? " < > | ni ser "0_Memoria").' : usada(t) ? "Ya hay una parte con ese nombre." : undefined,
			);
			if (nombre === undefined) return undefined;
			if (await confirmar(ctx, "Crear la parte", `La parte se llamará "${nombre}". Ese nombre no se cambia después.`, { si: "Sí, crearla", no: "Cambiar el nombre" })) return { nombre };
		}
	};
	const NINGUNA = "Ninguna: trabaja por su cuenta";
	const LISTO = "Listo";
	const DE_CERO = "Quitar todas y marcar de nuevo";
	const elegirConexiones = async (ctx: ExtensionContext, nombre: string, otras: string[], deAntes: string[] = []): Promise<string[] | undefined> => {
		let elegidas = deAntes.filter((o) => otras.includes(o));
		const conAntes = elegidas.length > 0;
		for (;;) {
			const faltan = otras.filter((o) => !elegidas.includes(o));
			const deCero = conAntes && elegidas.length > 0;
			if (!faltan.length && !deCero) break;
			const titulo = elegidas.length ? `"${nombre}" recibe el resultado de ${elegidas.join(", ")}. ¿De otra más?` : `¿De qué parte recibe el resultado "${nombre}"?`;
			const opciones = [elegidas.length ? LISTO : NINGUNA, ...faltan, ...(deCero ? [DE_CERO] : [])];
			const detalle = ["Solo se conecta lo que marques: ninguna parte se conecta sola por el orden.", ...(deCero ? ["Listo deja las conexiones como se ven arriba."] : [])];
			const elegido = await elegirConMouse(ctx, titulo, opciones, opciones[0], { ...ancho(titulo, opciones), detalle });
			if (elegido === undefined) return undefined;
			if (elegido === LISTO || elegido === NINGUNA) break;
			if (elegido === DE_CERO) elegidas = [];
			else elegidas.push(elegido);
		}
		return elegidas;
	};
	const agregarParteDesdeElMenu = async (ctx: ExtensionContext, c: Proyecto): Promise<void> => {
		const existentes = partesEnElDisco(c.carpeta);
		const nueva = await elegirParteNueva(ctx, existentes);
		if (!nueva) return;
		const recibeDe = await elegirConexiones(ctx, nueva.nombre, existentes);
		if (recibeDe === undefined) return;
		let ruta: string;
		try {
			ruta = await agregarParte(c.carpeta, { ...nueva, recibeDe });
		} catch (e) {
			return ctx.ui.notify((e as Error).message, "warning");
		}
		refrescarVistas();
		const pasar = await confirmar(ctx, "Parte creada", `"${nueva.nombre}" ya está en ${c.nombre}. ¿Pasas esta pestaña a trabajar ahí?`, { si: "Sí, pasar", no: "Quedarme aquí" });
		if (!pasar) return ctx.ui.notify(`Parte "${nueva.nombre}" creada. Ábrela en una pestaña nueva cuando quieras.`, "info");
		const paso = await pasarPestanaA(ctx, ruta, c.nombre, `Parte "${nueva.nombre}" creada.`);
		if (paso !== "ok") ctx.ui.notify(`Parte "${nueva.nombre}" creada en ${ruta}: ábrela en una pestaña nueva.`, "info");
	};
	const conexionesDeLaParte = async (ctx: ExtensionContext, c: Proyecto, parte: string): Promise<void> => {
		const otras = partesEnElDisco(c.carpeta).filter((p) => p !== parte);
		const actuales = partesDeLaFicha(c.carpeta)[parte]?.recibeDe ?? [];
		const recibeDe = await elegirConexiones(ctx, parte, otras, actuales);
		if (recibeDe === undefined) return;
		try {
			conectarParte(c.carpeta, parte, recibeDe);
		} catch (e) {
			return ctx.ui.notify((e as Error).message, "warning");
		}
		ctx.ui.notify(recibeDe.length ? `Listo: "${parte}" recibe el resultado de ${recibeDe.join(", ")}.` : `Listo: "${parte}" trabaja por su cuenta.`, "info");
	};
	const irAOtraParte = async (ctx: ExtensionContext, c: Proyecto, parteActual: string | undefined): Promise<void | ConVolver> => {
		const otras = partesEnElDisco(c.carpeta).filter((p) => p !== parteActual);
		const titulo = "¿Qué parte abres en una pestaña nueva?";
		const opciones = [VOLVER, ...otras];
		const elegido = await elegirConMouse(ctx, titulo, opciones, undefined, { ...ancho(titulo, opciones), detalle: ["Se abre en otra pestaña, ya asociada al proyecto. Esta pestaña sigue aquí."] });
		if (elegido === undefined) return;
		if (elegido === VOLVER) return "volver";
		const ruta = join(c.carpeta, elegido);
		const r = await lanzarSuelto("wt.exe", ["-w", "0", "nt", "-p", "Organización agéntica", "-d", ruta]);
		if (r.ok) ctx.ui.notify(`La parte "${elegido}" se abre en una pestaña nueva.`, "info");
		else ctx.ui.notify(`No se pudo abrir la pestaña (${r.motivo}): ábrela en ${ruta}.`, "warning");
	};

	const altaDeProyecto = async (ctx: ExtensionContext): Promise<void> => {
		const cancelado = () => ctx.ui.notify("No se creó el proyecto.", "info");
		const motivo = await motivoParaNoSerTrabajo(ctx.cwd);
		if (motivo === MOTIVO_REPO_AJENO) return ctx.ui.notify(`"${basename(ctx.cwd)}" todavía no puede ser un proyecto: ${motivo}. Después vuelve a crear el proyecto.`, "warning");
		if (motivo && !esCarpetaProtegida(resolve(ctx.cwd))) {
			ctx.ui.notify(`"${basename(ctx.cwd)}" no puede ser el proyecto: ${motivo}. El proyecto nuevo va en tu carpeta de proyectos.`, "info");
		}
		if (motivo) {
			const titulo = "¿Cómo va a ser el proyecto?";
			const adentro = proyectosAdentro(resolve(ctx.cwd)).filter((c) => !esProyecto(c));
			const SUMAR = adentro.length === 1 ? `Sumar el que ya está adentro: ${basename(adentro[0]!)}` : `Sumar los ${adentro.length} que ya están adentro`;
			const opciones = [...(adentro.length ? [SUMAR] : []), PARA_UN_TRABAJO, PARA_PARTES];
			const detalle = [
				...(adentro.length ? ["Sumar: cada carpeta con Git que hay aquí pasa a ser un proyecto con su propia memoria, sin moverla. Eliges cuáles."] : []),
				"Monolítico: todo el proyecto en una sola carpeta. Si después crece, lo pasas a Modular con un clic, con todo lo que tiene.",
				"Modular: cada parte es una carpeta con sus propios guardados y todas comparten la memoria; por ejemplo, un sistema y su página web.",
			];
			const enLaModular = espaciosDeProyectos().some((e) => mismaRuta(resolve(ctx.cwd), join(e, MODULAR)));
			const elegido = await elegirConMouse(ctx, titulo, opciones, enLaModular ? PARA_PARTES : adentro.length ? SUMAR : PARA_UN_TRABAJO, { ...ancho(titulo, opciones), detalle });
			if (elegido === undefined) return cancelado();
			if (elegido === SUMAR) return sumarVarios(ctx, adentro);
			if (elegido === PARA_UN_TRABAJO) return altaMonoliticaNueva(ctx);
		} else {
			const titulo = "¿Para qué vas a usar esta carpeta?";
			const opciones = [PARA_UN_TRABAJO, PARA_PARTES];
			const detalle = [
				`Monolítico: "${basename(ctx.cwd)}" es tu proyecto, en ${MONOLITICO} de tu carpeta de proyectos. Si después crece, lo pasas a Modular con un clic, con todo lo que tiene.`,
				`Modular: el proyecto va en ${MODULAR} de tu carpeta de proyectos y cada parte es una carpeta con sus propios guardados; por ejemplo, un sistema y su página web.`,
			];
			const elegido = await elegirConMouse(ctx, titulo, opciones, opciones[0], { ...ancho(titulo, opciones), detalle });
			if (elegido === undefined) return cancelado();
			if (elegido === PARA_UN_TRABAJO) return altaMonolitica(ctx);
			if (readdirSync(ctx.cwd).length) {
				const como = await comoLlevarla(ctx);
				if (como === undefined) return cancelado();
				if (como === "moverla") return altaModularConLaCarpeta(ctx);
			}
		}
		const espacio = await elegirEspacio(ctx);
		if (!espacio) return cancelado();
		const nombre = await pedirDato(ctx, "Proyecto nuevo: nombre", "obligatorio", (t) => (t.trim() ? undefined : "El proyecto necesita un nombre."));
		if (nombre === undefined) return cancelado();
		const primera = await elegirParteNueva(ctx, []);
		if (!primera) return cancelado();
		const alta = await darDeAlta({ nombre, parte: primera.nombre, perfil: primera.perfil, espacio });
		const paso = await pasarPestanaA(ctx, alta.parte, alta.id, `Proyecto ${alta.id} creado.`);
		if (paso === "sin-control") {
			asociar(buscarProyecto(alta.id));
			return ctx.ui.notify(`Proyecto ${alta.id} creado en ${alta.carpetaProyecto}. Abre una pestaña en ${alta.parte} para trabajar ahí.`, "info");
		}
		if (paso === "cancelado") ctx.ui.notify(`Proyecto ${alta.id} creado, pero la pestaña no pudo pasar a su carpeta: ábrela en ${alta.parte}.`, "warning");
	};

	const esProyecto = (carpeta: string) => listarProyectos().some((p) => mismaRuta(p.carpeta, carpeta));

	const traerMemoriaDeAntes = async (ctx: ExtensionContext, origen: string, alta: { carpetaProyecto: string; parte: string; id: string }): Promise<string> => {
		const notas = notasDeAntes(origen);
		if (!notas.length) return "";
		const titulo = "¿Traes su memoria de Claude Code?";
		const TRAERLA = notas.length === 1 ? "Traer la nota" : `Traer las ${notas.length} notas`;
		const opciones = [TRAERLA, "No traerla"];
		const detalle = [
			`Claude Code guardó ${notas.length === 1 ? "una nota" : `${notas.length} notas`} de esta carpeta. Se copian a la memoria del proyecto, así la IA ya sabe lo que aprendió antes. Las de Claude Code no cambian.`,
			...notas.slice(0, 8).map((n) => `• ${n.titulo.length > 90 ? `${n.titulo.slice(0, 89)}…` : n.titulo}`),
			...(notas.length > 8 ? [`• y ${notas.length - 8} más`] : []),
		];
		if ((await elegirConMouse(ctx, titulo, opciones, TRAERLA, { ...ancho(titulo, opciones), detalle })) !== TRAERLA) return "";
		ctx.ui.setStatus("memoria-de-antes", "🧠 Trayendo su memoria…");
		try {
			const bien = await traerNotas(notas, alta);
			return bien === notas.length ? ` Su memoria de Claude Code (${bien}) ya está en el proyecto.` : ` De su memoria de Claude Code entraron ${bien} de ${notas.length} notas.`;
		} catch (e) {
			return ` Su memoria de Claude Code no se pudo traer (${(e as Error).message}); sigue donde estaba.`;
		} finally {
			ctx.ui.setStatus("memoria-de-antes", undefined);
		}
	};

	const sumarVarios = async (ctx: ExtensionContext, carpetas: string[]): Promise<void> => {
		const cancelado = () => ctx.ui.notify("No se sumó ningún proyecto.", "info");
		const puestas = new Set(carpetas);
		if (carpetas.length > 1) {
			for (let marcada = 1; ; ) {
				const listo = puestas.size === 1 ? "Listo, sumar 1" : `Listo, sumar ${puestas.size}`;
				const opciones = [VOLVER, ...carpetas.map((c) => `${puestas.has(c) ? "☑" : "☐"} ${basename(c)}`), listo];
				const titulo = "¿Cuáles sumas?";
				const elegido = await elegirConMouse(ctx, titulo, opciones, opciones[marcada], { ...ancho(titulo, opciones), detalle: ["Clic en cada uno para ponerlo o sacarlo. No se mueven y tu trabajo queda igual: se les suma su memoria, un AGENTS.md si no lo tienen y unas líneas en .gitignore."] });
				if (elegido === undefined || elegido === VOLVER) return cancelado();
				if (elegido === listo) break;
				marcada = opciones.indexOf(elegido);
				const c = carpetas[marcada - 1]!;
				if (puestas.has(c)) puestas.delete(c);
				else puestas.add(c);
			}
		}
		if (!puestas.size) return cancelado();
		const sumados: string[] = [];
		const fallas: string[] = [];
		for (const c of carpetas.filter((x) => puestas.has(x))) {
			try {
				const alta = await darDeAltaEnSitio(c);
				ocultarProyecto(alta.carpetaProyecto, false);
				sumados.push(`${alta.id}${(await traerMemoriaDeAntes(ctx, c, alta)).includes("ya está") ? " (con su memoria)" : ""}`);
			} catch (e) {
				fallas.push(`${basename(c)}: ${(e as Error).message}`);
			}
		}
		if (sumados.length) ctx.ui.notify(`${sumados.length === 1 ? "Proyecto sumado" : "Proyectos sumados"}: ${sumados.join(", ")}. Están en PROYECTOS; con un clic abres el que quieras.`, "info");
		if (fallas.length) ctx.ui.notify(`Sin sumar: ${fallas.join(" ")}`, "warning");
	};

	const borrarCopia = (ruta: string) => {
		try {
			borrar(ruta, { carpeta: true });
		} catch {
		}
	};
	const MOVERLA = "Moverla a";
	const DEJARLA = "Dejarla donde está";
	const VACIO = "Empezar vacío y dejarla donde está";
	const usoDe = () => ({ sesiones: leerSesiones(), procesos: leerProcesos(), yo: process.pid });
	const comoLlevarla = async (ctx: ExtensionContext): Promise<"moverla" | "vacio" | undefined> => {
		const espacios = espaciosDeProyectos();
		const carpeta = resolve(ctx.cwd);
		const yaEsta = enModular(carpeta, espacios);
		const motivo = motivoParaNoPasar(carpeta, usoDe());
		if (motivo) {
			const vacio = await confirmar(ctx, "No se puede mover", `No muevo "${basename(carpeta)}": ${motivo}.\n¿Creo el proyecto vacío y la dejo donde está?`, { si: "Sí, empezar vacío", no: "Cancelar" });
			return vacio ? "vacio" : undefined;
		}
		if (yaEsta) return "moverla";
		const unico = espacios.length === 1 ? espacios[0] : undefined;
		const titulo = `¿La mueves a ${MODULAR}?`;
		const opciones = [`${MOVERLA} ${unico ? `${basename(unico) || unico}\\${MODULAR}` : MODULAR}`, VACIO];
		const detalle = [
			`"${basename(carpeta)}" está en ${dirname(carpeta)}. Para tener todo en orden, los proyectos modulares van en ${MODULAR}, dentro de tu carpeta de proyectos${unico ? ` (${join(unico, MODULAR)})` : ""}.`,
			"Si la mueves, lo que tiene pasa a ser la primera parte del proyecto. Se copia entera, se comprueba que quedó igual y esta pestaña pasa a la copia, con sus chats. La carpeta vieja va a la Papelera de reciclaje al cerrar esta pestaña.",
			"Si empiezas vacío, el proyecto nace sin archivos y esta carpeta sigue como está.",
		];
		const elegido = await elegirConMouse(ctx, titulo, opciones, opciones[0], { ...ancho(titulo, opciones), detalle });
		return elegido === undefined ? undefined : elegido === VACIO ? "vacio" : "moverla";
	};
	const altaModularConLaCarpeta = async (ctx: ExtensionContext): Promise<void> => {
		const cancelado = () => ctx.ui.notify("No se creó el proyecto.", "info");
		const origen = resolve(ctx.cwd);
		const espacio = espaciosDeProyectos().find((e) => enModular(origen, [e])) ?? (await elegirEspacio(ctx));
		if (!espacio) return cancelado();
		const nombre = await pedirDato(ctx, "Proyecto nuevo: nombre", `vacío: se llama "${basename(origen)}"`);
		if (nombre === undefined) return cancelado();
		const primera = await elegirParteNueva(ctx, [], NOMBRE_DE_LO_QUE_HAY);
		if (!primera) return cancelado();
		await llevarAModular(ctx, { origen, espacio, parte: primera.nombre, perfil: primera.perfil, nombre });
	};
	const PASAR_A_MODULAR = "Pasarlo a Modular · con partes que se unen";
	const pasarProyectoAModular = async (ctx: ExtensionContext, c: Proyecto): Promise<void | ConVolver> => {
		const origen = resolve(c.carpeta);
		const motivo = motivoParaNoPasar(origen, usoDe());
		if (motivo) return ctx.ui.notify(`"${c.nombre}" todavía no puede pasar a ${MODULAR}: ${motivo}.`, "warning");
		const titulo = `¿Pasas "${c.nombre}" a ${MODULAR}?`;
		const SEGUIR = "Sí, elegir el nombre de su primera parte";
		const opciones = [VOLVER, SEGUIR];
		const detalle = [
			"Todo lo que tiene hoy, con su Git, queda en su primera parte. Su memoria, sus páginas y sus propósitos suben al proyecto, para que los usen todas las partes, y sus chats van con él.",
			`Se copia entero a ${MODULAR}, dentro de tu carpeta de proyectos, y se comprueba que quedó igual; esta pestaña pasa a la copia y la carpeta de ahora va a la Papelera de reciclaje al cerrarla. Después sumas las otras partes desde 👤.`,
		];
		const elegido = await elegirConMouse(ctx, titulo, opciones, SEGUIR, { ...ancho(titulo, opciones), detalle });
		if (elegido === undefined) return;
		if (elegido === VOLVER) return "volver";
		const espacio = espaciosDeProyectos().find((e) => enMonolitico(origen, [e])) ?? (await elegirEspacio(ctx));
		const primera = espacio ? await elegirParteNueva(ctx, [], NOMBRE_DE_LO_QUE_HAY) : undefined;
		if (!espacio || !primera) return ctx.ui.notify(`"${c.nombre}" sigue como estaba.`, "info");
		await llevarAModular(ctx, { origen, espacio, parte: primera.nombre, perfil: primera.perfil, proyecto: c.nombre });
	};
	const retirarLaVieja = (ctx: ExtensionContext, origen: string, destino: string, copiada: Date) => {
		const cambio = cambioDespuesDe(origen, copiada);
		if (cambio) return ctx.ui.notify(`La carpeta vieja (${origen}) se queda donde está: "${cambio}" cambió después de copiarla. Pasa ese cambio a ${destino} y bórrala tú cuando quieras.`, "warning");
		enLaPapeleraAlCerrar(origen, destino, copiada);
	};
	const llevarAModular = async (ctx: ExtensionContext, d: { origen: string; espacio: string; parte: string; perfil?: string; nombre?: string; proyecto?: string }): Promise<void> => {
		ctx.ui.notify(`Copiando "${basename(d.origen)}" a ${join(d.espacio, MODULAR)}…`, "info");
		const copiada = new Date();
		let alta: Awaited<ReturnType<typeof pasarAModular>>;
		try {
			alta = await pasarAModular({ ...d, carpetaPi: getAgentDir() });
		} catch (e) {
			return ctx.ui.notify(`${(e as Error).message} "${basename(d.origen)}" sigue donde estaba, sin cambios.`, "warning");
		}
		if (alta.fallaDeChats) ctx.ui.notify(`No se pudieron copiar todos los chats de antes (${alta.fallaDeChats}): siguen en la carpeta vieja.`, "warning");
		const papelera = discoConPapelera(d.origen);
		const conLoSuyo = d.proyecto ? `Listo: "${d.proyecto}" ya es ${MODULAR}, en ${alta.carpetaProyecto}. Lo que tenía está en su parte "${d.parte}"; su memoria, sus páginas y sus propósitos, en el proyecto.` : `Listo: "${alta.id}" es tu proyecto, en ${alta.carpetaProyecto}. Lo que tenía la carpeta está en su parte "${d.parte}".`;
		const chats = alta.chats ? ` ${alta.chats === 1 ? "Su chat de antes está" : `Sus ${alta.chats} chats de antes están`} en ☰ Historial.` : "";
		const vieja = papelera ? " La carpeta vieja va a la Papelera de reciclaje cuando cierres esta pestaña." : ` La carpeta vieja (${d.origen}) queda donde está, porque su disco no tiene Papelera: bórrala tú cuando quieras.`;
		const deAntes = d.proyecto ? "" : await traerMemoriaDeAntes(ctx, d.origen, alta);
		const paso = await pasarPestanaA(ctx, alta.parte, alta.id, `${conLoSuyo}${chats}${deAntes}`, d.proyecto ? undefined : PEDIDO_DE_MAPA, vieja);
		if (paso !== "ok") return ctx.ui.notify(`"${alta.id}" quedó en ${alta.carpetaProyecto}, pero esta pestaña sigue en la carpeta vieja: ciérrala y abre una en ${alta.parte}. La carpeta vieja no se toca.`, "warning");
		quitarReciente(d.origen);
		if (papelera) retirarLaVieja(ctx, d.origen, alta.parte, copiada);
	};
	const altaMonolitica = async (ctx: ExtensionContext): Promise<void> => {
		const cancelado = () => ctx.ui.notify("No se creó el proyecto.", "info");
		const espacios = espaciosDeProyectos();
		if (!espacios.length || enMonolitico(ctx.cwd, espacios)) return altaEnSitio(ctx);
		const unico = espacios.length === 1 ? espacios[0] : undefined;
		const lugar = unico ? `${basename(unico) || unico}\\${MONOLITICO}` : MONOLITICO;
		const titulo = `¿La mueves a ${MONOLITICO}?`;
		const opciones = [`${MOVERLA} ${lugar}`, DEJARLA];
		const detalle = [
			`"${basename(resolve(ctx.cwd))}" está en ${dirname(resolve(ctx.cwd))}. Para tener todo en orden, los proyectos monolíticos van en ${MONOLITICO}, dentro de tu carpeta de proyectos${unico ? ` (${join(unico, MONOLITICO)})` : ""}.`,
			`Se copia entera, se comprueba que quedó igual y esta pestaña pasa a la copia, con sus chats. La carpeta vieja va a la Papelera de reciclaje al cerrar esta pestaña.`,
			`Si la dejas donde está, aparece en PROYECTOS solo mientras tenga una sesión abierta; la muestras siempre desde ⚙ Elegir qué proyectos ver.`,
		];
		const elegido = await elegirConMouse(ctx, titulo, opciones, opciones[0], { ...ancho(titulo, opciones), detalle });
		if (elegido === undefined) return cancelado();
		if (elegido === DEJARLA) return altaEnSitio(ctx);
		const espacio = await elegirEspacio(ctx);
		if (!espacio) return cancelado();
		const origen = resolve(ctx.cwd);
		let nombre = basename(origen);
		let motivo = await motivoParaNoMover(origen, espacio, { nombre });
		while (motivo && existsSync(destinoEnMonolitico(origen, espacio, nombre))) {
			const otro = await pedirDato(ctx, `Ya hay una carpeta "${nombre}" en ${MONOLITICO}: otro nombre para esta`, "obligatorio", (t) =>
				!parteValida(t) ? 'Ese nombre no sirve para una carpeta (no puede ir vacío ni llevar \\ / : * ? " < > |).' : existsSync(destinoEnMonolitico(origen, espacio, t.trim())) ? "Ese nombre también está ocupado." : undefined,
			);
			if (otro === undefined) return cancelado();
			nombre = otro;
			motivo = await motivoParaNoMover(origen, espacio, { nombre });
		}
		if (motivo) {
			const aqui = await confirmar(ctx, "No se puede mover", `No la muevo: ${motivo}.\n¿Creo el proyecto donde está?`, { si: "Sí, dejarla aquí", no: "Cancelar" });
			return aqui ? altaEnSitio(ctx) : cancelado();
		}
		const destino = destinoEnMonolitico(origen, espacio, nombre);
		ctx.ui.notify(`Copiando "${basename(origen)}" a ${dirname(destino)}…`, "info");
		const copiada = new Date();
		try {
			copiarCarpeta(origen, destino);
		} catch (e) {
			return ctx.ui.notify(`No se pudo copiar (${(e as Error).message}). La carpeta sigue donde estaba, sin cambios.`, "warning");
		}
		let alta: Awaited<ReturnType<typeof darDeAltaEnSitio>>;
		try {
			alta = await darDeAltaEnSitio(destino);
		} catch (e) {
			borrarCopia(destino);
			return ctx.ui.notify(`${(e as Error).message} La carpeta sigue donde estaba, sin cambios.`, "warning");
		}
		let chats = 0;
		try {
			chats = copiarConversaciones(getAgentDir(), origen, destino);
		} catch (e) {
			ctx.ui.notify(`No se pudieron copiar los chats de antes (${(e as Error).message}): siguen en la carpeta vieja.`, "warning");
		}
		const papelera = discoConPapelera(origen);
		const sobreLaVieja = papelera ? ` La carpeta vieja va a la Papelera de reciclaje cuando cierres esta pestaña.` : ` La carpeta vieja (${origen}) queda donde está, porque su disco no tiene Papelera: bórrala tú cuando quieras.`;
		const mapa = alta.teniaTrabajo ? PEDIDO_DE_MAPA : undefined;
		const deAntes = chats ? ` ${chats === 1 ? "Su chat de antes está" : `Sus ${chats} chats de antes están`} en ☰ Historial.` : "";
		const memoria = await traerMemoriaDeAntes(ctx, origen, alta);
		const listo = `Listo: "${alta.id}" es tu proyecto, ahora en ${destino}.${deAntes}${memoria}${mapa ? " En el cuadro quedó el pedido para que el agente lea lo que ya tiene y deje su mapa en la wiki: envíalo con Enter cuando quieras, o bórralo." : ""}`;
		const paso = await pasarPestanaA(ctx, alta.parte, alta.id, listo, mapa, sobreLaVieja);
		if (paso !== "ok") {
			return ctx.ui.notify(`"${alta.id}" quedó en ${destino}, pero esta pestaña sigue en la carpeta vieja: abre una pestaña en ${destino}. La carpeta vieja no se toca.`, "warning");
		}
		quitarReciente(origen);
		if (papelera) retirarLaVieja(ctx, origen, destino, copiada);
	};

	const altaMonoliticaNueva = async (ctx: ExtensionContext): Promise<void> => {
		const cancelado = () => ctx.ui.notify("No se creó el proyecto.", "info");
		const espacio = await elegirEspacio(ctx);
		if (!espacio) return cancelado();
		const nombre = await pedirDato(ctx, "Proyecto nuevo: nombre", "obligatorio", (t) =>
			!parteValida(t) ? 'Ese nombre no sirve para una carpeta (no puede ir vacío ni llevar \\ / : * ? " < > |).' : existsSync(join(espacio, MONOLITICO, nombreDeCarpeta(t))) ? `Ya hay un proyecto "${nombreDeCarpeta(t)}" en ${MONOLITICO}.` : undefined,
		);
		if (nombre === undefined) return cancelado();
		let alta: Awaited<ReturnType<typeof darDeAltaMonolitico>>;
		try {
			alta = await darDeAltaMonolitico({ nombre, espacio });
		} catch (e) {
			return ctx.ui.notify((e as Error).message, "warning");
		}
		const paso = await pasarPestanaA(ctx, alta.parte, alta.id, `Listo: "${alta.id}" es tu proyecto, en ${alta.parte}. Su memoria va en 0_Memoria.`);
		if (paso !== "ok") ctx.ui.notify(`"${alta.id}" ya es tu proyecto: abre una pestaña en ${alta.parte} para trabajar ahí.`, "info");
	};

	const altaEnSitio = async (ctx: ExtensionContext): Promise<void> => {
		let alta: Awaited<ReturnType<typeof darDeAltaEnSitio>>;
		try {
			alta = await darDeAltaEnSitio(ctx.cwd);
		} catch (e) {
			return ctx.ui.notify((e as Error).message, "warning");
		}
		const mapa = alta.teniaTrabajo ? PEDIDO_DE_MAPA : undefined;
		const memoria = await traerMemoriaDeAntes(ctx, ctx.cwd, alta);
		const listo = `Listo: "${alta.id}" es tu proyecto. Su memoria va en 0_Memoria.${memoria}${mapa ? " En el cuadro quedó el pedido para que el agente lea lo que ya tiene y deje su mapa en la wiki: envíalo con Enter cuando quieras, o bórralo." : ""}`;
		const paso = await pasarPestanaA(ctx, alta.parte, alta.id, listo, mapa);
		if (paso === "sin-control") {
			asociar(buscarProyecto(alta.id));
			if (mapa) ctx.ui.setEditorText(mapa);
			return ctx.ui.notify(listo, "info");
		}
		if (paso === "cancelado") ctx.ui.notify(`"${alta.id}" ya es tu proyecto, pero la pestaña no pudo empezar su conversación: abre una nueva aquí.`, "warning");
	};

	const pasarPestanaA = async (ctx: ExtensionContext, parte: string, proyectoId: string, aviso: string, enElCuadro?: string, sobreLaVieja = ""): Promise<"ok" | "sin-control" | "cancelado"> => {
		const cmd = ctx as unknown as ExtensionCommandContext;
		if (typeof cmd.switchSession !== "function") return "sin-control";
		const origen = ctx.cwd;
		const archivo = escribirSesionEn(parte, [{ tipo: TIPO_PROPOSITO, datos: { proyecto: proyectoId, proposito: "" } }]);
		ponerReciente(parte, origen);
		await cmd.waitForIdle();
		const despues: { nueva?: ExtensionContext; mensaje?: string } = {};
		const r = await cmd.switchSession(archivo, {
			withSession: async (nuevo) => {
				try {
					process.chdir(parte);
				} catch {
				}
				const b = borrarOrigenSiVacio(origen);
				const sobreOrigen = b === "borrada" ? ` La carpeta vacía de origen (${origen}) se borró.` : b === "al-cerrar" ? ` La carpeta vacía de origen (${origen}) se borra sola cuando cierres esta pestaña.` : sobreLaVieja;
				despues.nueva = nuevo as unknown as ExtensionContext;
				despues.mensaje = `${aviso}${aviso.includes(parte) ? "" : ` Esta pestaña trabaja ahora en ${parte}.`}${sobreOrigen}`;
			},
		});
		if (!r.cancelled && despues.nueva && despues.mensaje) despues.nueva.ui.notify(despues.mensaje, "info");
		if (!r.cancelled && despues.nueva && enElCuadro) despues.nueva.ui.setEditorText(enElCuadro);
		return r.cancelled ? "cancelado" : "ok";
	};

	const cambiarDeProposito = async (ctx: ExtensionContext): Promise<void | ConVolver> => {
		if (!actual) return;
		const proposito = await elegirProposito(ctx, actual.proyecto, true);
		if (proposito === undefined) return;
		if (proposito === "volver") return "volver";
		asociar(actual.proyecto, proposito ?? undefined);
		ctx.ui.notify(`Esta sesión trabaja para ${actual.proyecto.nombre}${proposito ? " · " + proposito.nombre : " (sin propósito)"}.`, "info");
	};

	const elegirProyecto = async (ctx: ExtensionContext): Promise<Proyecto | undefined> => {
		const proyectos = listarProyectos();
		const filas = proyectos.map((c) => `${c.nombre}  ·  ${resumenProyecto(c)}`);
		const opciones = [NUEVO_PROYECTO, ...filas];
		const titulo = proyectos.length ? "¿Para qué proyecto es esta sesión?" : "Todavía no hay proyectos: crea el primero";
		const marcado = actual ? filas[proyectos.findIndex((c) => c.id === actual!.proyecto.id)] : undefined;
		const elegido = await elegirConMouse(ctx, titulo, opciones, marcado, ancho(titulo, opciones));
		if (elegido === undefined) return undefined;
		if (elegido !== NUEVO_PROYECTO) return proyectos[filas.indexOf(elegido)];
		await altaDeProyecto(ctx);
		return undefined;
	};

	const elegirProposito = async (ctx: ExtensionContext, proyecto: Proyecto, conVolver = false): Promise<Proposito | null | undefined | ConVolver> => {
		const propositos = listarPropositos(proyecto);
		const filas = propositos.map(lineaProposito);
		const opciones = [...(conVolver ? [VOLVER] : []), NUEVO_PROPOSITO, ...filas, SIN_PROPOSITO];
		const titulo = `${proyecto.nombre}: ¿qué se busca en esta sesión?`;
		const elegido = await elegirConMouse(ctx, titulo, opciones, undefined, { ...ancho(titulo, opciones), detalle: [QUE_ES_UN_PROPOSITO] });
		if (elegido === undefined) return undefined;
		if (elegido === VOLVER) return "volver";
		if (elegido === SIN_PROPOSITO) return null;
		if (elegido !== NUEVO_PROPOSITO) return propositos[filas.indexOf(elegido)];
		const nombre = await pedirTexto(ctx, `Propósito nuevo para ${proyecto.nombre}\n${QUE_ES_UN_PROPOSITO}`, "En pocas palabras: qué se busca lograr");
		if (!nombre?.trim()) return undefined;
		const { proposito, nuevo } = crearProposito(proyecto, nombre);
		if (!nuevo) ctx.ui.notify(`Ya existía el propósito "${proposito.nombre}": esta sesión se asocia a ese.`, "info");
		return proposito;
	};

	const cambiarAsociacion = async (ctx: ExtensionContext) => {
		const proyecto = await elegirProyecto(ctx);
		if (!proyecto) return;
		const proposito = await elegirProposito(ctx, proyecto);
		if (proposito === undefined || proposito === "volver") return;
		asociar(proyecto, proposito ?? undefined);
		ctx.ui.notify(`Esta sesión trabaja para ${proyecto.nombre}${proposito ? " · " + proposito.nombre : ""}.`, "info");
	};

	const elegirEstado = async (ctx: ExtensionContext): Promise<void | ConVolver> => {
		refrescar();
		const p = actual?.proposito;
		if (!actual || !p) return;
		const filasEstado = ESTADOS.map((e) => `${GLIFO_ESTADO[e]} ${TEXTO_ESTADO[e]}${e === p.estado ? "  ← ahora" : ""}`);
		const opciones = [VOLVER, ...filasEstado];
		const elegido = await elegirConMouse(ctx, `Estado de "${p.nombre}"`, opciones, filasEstado[ESTADOS.indexOf(p.estado)], ancho(p.nombre, opciones));
		if (elegido === undefined) return;
		if (elegido === VOLVER) return "volver";
		const estado = ESTADOS[filasEstado.indexOf(elegido)]!;
		let resultado: string | undefined;
		if (estado === "culminado") resultado = await pedirTexto(ctx, "¿Qué se logró y dónde quedó? (opcional: lo lee quien retome este tema)", p.resultado ? `Antes decía: «${p.resultado}»` : undefined);
		const q = cambiarEstado(p, estado, resultado, ctx.cwd);
		if (q.estado === "en_proceso" && actual) actual.proposito = asignarProposito(q, yoEnElTablero());
		soltarSiCulminado(q);
	};

	const verProyecto = (ctx: ExtensionContext) => {
		refrescar();
		if (!actual) return;
		if (!mostrarProyecto(actual.proyecto, actual.proposito?.id)) ctx.ui.notify(proyectoEnTexto(actual.proyecto), "info");
	};

	const menuProyecto = async (ctx: ExtensionContext) => {
		try {
			if (!actual) return await cambiarAsociacion(ctx);
			refrescar();
			const ESTADO = "Estado del propósito";
			const VER = "Ver todo el proyecto (propósitos, estados y material)";
			const CAMBIAR_PROPOSITO = "Cambiar de propósito";
			const ELEGIR_PROPOSITO = "Elegir propósito";
			const NOTA = "Nota del propósito";
			const idActual = actual.proposito?.id;
			const nota = idActual ? acciones().memoria?.vista().notas.find((n) => n.ruta.replace(/\\/g, "/").includes(`/propositos/${idActual}/`)) : undefined;
			const filaEstado = actual.proposito ? (!actual.rama ? `${ESTADO}  (${TEXTO_ESTADO[actual.proposito.estado]})` : undefined) : ELEGIR_PROPOSITO;
			const AGREGAR_PARTE = "＋ Agregar parte";
			const CONEXIONES = "Conexiones de esta parte (de qué partes recibe el resultado)";
			const conPartes = !(actual.proyecto.modo === "unico" || esDeUnSoloTrabajo(actual.proyecto.carpeta));
			const enLasPartes = conPartes ? partesEnElDisco(actual.proyecto.carpeta) : [];
			const rel = relative(actual.proyecto.carpeta, ctx.cwd).split(/[\\/]/)[0];
			const parteActual = enLasPartes.includes(rel) ? rel : undefined;
			const IR_A_PARTE = "Ir a otra parte";
			const hayOtra = enLasPartes.some((p) => p !== parteActual);
			const opciones = [...(filaEstado ? [filaEstado] : []), ...(nota ? [NOTA] : []), ...(actual.proposito ? [CAMBIAR_PROPOSITO] : []), VER, ...(hayOtra ? [IR_A_PARTE] : []), ...(conPartes ? [AGREGAR_PARTE] : actual.rama ? [] : [PASAR_A_MODULAR]), ...(parteActual && enLasPartes.length > 1 ? [CONEXIONES] : [])];
			const titulo = [actual.proyecto.nombre, actual.proposito?.nombre].filter(Boolean).join(" · ");
			for (;;) {
				const elegido = await elegirConMouse(ctx, titulo, opciones, undefined, ancho(titulo, opciones));
				if (elegido === undefined) return;
				let r: void | ConVolver = undefined;
				if (elegido === ELEGIR_PROPOSITO || elegido === CAMBIAR_PROPOSITO) r = await cambiarDeProposito(ctx);
				else if (elegido === filaEstado) r = await elegirEstado(ctx);
				else if (elegido === VER) verProyecto(ctx);
				else if (elegido === NOTA && nota) acciones().memoria?.nota(nota);
				else if (elegido === IR_A_PARTE) r = await irAOtraParte(ctx, actual.proyecto, parteActual);
				else if (elegido === PASAR_A_MODULAR) r = await pasarProyectoAModular(ctx, actual.proyecto);
				else if (elegido === AGREGAR_PARTE) await agregarParteDesdeElMenu(ctx, actual.proyecto);
				else if (elegido === CONEXIONES && parteActual) await conexionesDeLaParte(ctx, actual.proyecto, parteActual);
				if (r !== "volver") return;
			}
		} catch (e) {
			ctx.ui.notify(`No se pudo leer o escribir la lista de proyectos (${raizProyectos()}): ${(e as Error).message}`, "error");
		}
	};
	const carpetaDeLaParte = async (ctx: ExtensionContext, proyecto: Proyecto): Promise<string | undefined> => {
		const destino = dondeAbrir(proyecto, partesEnElDisco(proyecto.carpeta));
		if (destino.tipo === "sin-partes") {
			ctx.ui.notify(`"${sinCodigo(proyecto.nombre)}" todavía no tiene partes: créalas desde 👤, en ese proyecto.`, "info");
			return undefined;
		}
		if (destino.tipo === "carpeta") return destino.carpeta;
		const titulo = `¿En qué parte de "${sinCodigo(proyecto.nombre)}" abres la sesión?`;
		const opciones = [VOLVER, ...destino.partes];
		const elegido = await elegirConMouse(ctx, titulo, opciones, undefined, { ...ancho(titulo, opciones), detalle: ["Se abre en otra pestaña, ya asociada al proyecto. Esta pestaña sigue aquí."] });
		return elegido === undefined || elegido === VOLVER ? undefined : join(proyecto.carpeta, elegido);
	};
	const abrirPestanaEn = async (ctx: ExtensionContext, carpeta: string, que: string) => {
		const r = await lanzarSuelto("wt.exe", ["-w", "0", "nt", "-p", "Organización agéntica", "-d", carpeta]);
		if (r.ok) ctx.ui.notify(`Se abre una sesión nueva en ${que}, en otra pestaña.`, "info");
		else ctx.ui.notify(`No se pudo abrir la pestaña (${r.motivo}): ábrela en ${carpeta}.`, "warning");
	};
	let ultimaNuevaEn = 0;
	const desdeElPanel = async (hacer: (ctx: ExtensionContext) => Promise<void>) => {
		const ctx = ctxActual;
		if (!ctx || Date.now() - ultimaNuevaEn < 3000) return;
		if (ocupado()) return ctx.ui.notify("Hay otra ventana abierta: ciérrala primero (Esc).", "info");
		ultimaNuevaEn = Date.now();
		await conUnaVez(() => hacer(ctx));
	};
	acciones().nuevaSesionEn = (proyecto) =>
		desdeElPanel(async (ctx) => {
			const carpeta = await carpetaDeLaParte(ctx, proyecto);
			if (carpeta) await abrirPestanaEn(ctx, carpeta, `"${basename(carpeta)}"`);
		});
	acciones().trabajarEnProposito = (proyecto, nombre) =>
		desdeElPanel(async (ctx) => {
			const p = buscarProposito(proyecto, nombre);
			if (!p) return ctx.ui.notify(`El propósito "${nombre}" ya no está en "${sinCodigo(proyecto.nombre)}".`, "warning");
			let rama: EnRama | undefined;
			if (p.parte && existsSync(p.parte)) {
				try {
					const ya = (await carpetas(p.parte)).find((c) => c.rama === ramaDe(p));
					if (ya) rama = { nombre: ramaDe(p), carpeta: ya.ruta };
				} catch {
				}
			}
			const carpeta = rama?.carpeta ?? (p.parte && existsSync(p.parte) ? p.parte : await carpetaDeLaParte(ctx, proyecto));
			if (!carpeta) return;
			dejarHerencia(carpeta, { proyecto: proyecto.nombre, proposito: p.nombre, rama });
			await abrirPestanaEn(ctx, carpeta, `el propósito "${p.nombre}"${rama ? ", en su rama" : ""}`);
		});
	acciones().verProyecto = (proyecto) => {
		if (!mostrarProyecto(proyecto, actual?.proyecto.carpeta === proyecto.carpeta ? actual?.proposito?.id : undefined)) ctxActual?.ui.notify(proyectoEnTexto(proyecto), "info");
	};
	acciones().proposito = async (ctx) => menuProyecto(ctx as unknown as ExtensionContext);
	acciones().pedirEspacioDeProyectos = async (ctx) => {
		try {
			const final = await pedirEspacioNuevo(ctx);
			acciones().releerProyectos?.();
			return final;
		} catch (e) {
			ctx.ui.notify(`No se pudo usar esa carpeta: ${(e as Error).message}`, "error");
			return undefined;
		}
	};
	acciones().proyectosAlaVista = async () => {
		const ctx = ctxActual;
		if (!ctx) return;
		const VOLVER = "‹ Volver";
		const SUMAR = "＋ Sumar otra carpeta de proyectos";
		for (;;) {
			const lista = listarProyectos();
			const vista = vistaDeProyectos();
			const espacios = vista.espacios;
			const filas = lista.map((p) => (estaOculto(p.carpeta, vista) ? `○ ${sinCodigo(p.nombre)} · ${fueraDeLosEspacios(p.carpeta, espacios) ? "fuera de tu carpeta" : "oculto"}` : `👁 ${sinCodigo(p.nombre)}`));
			const opciones = [VOLVER, ...filas, SUMAR];
			const detalle = [
				"PROYECTOS muestra los de tu carpeta de proyectos, del último que abriste al más antiguo, y siempre los que tengan una sesión abierta. Clic en uno para quitarlo de la lista o devolverlo: sus archivos siguen donde están, y vuelve solo cuando lo abres.",
				espacios.length ? `Tus carpetas de proyectos: ${espacios.join(" · ")}` : "Todavía no elegiste una carpeta de proyectos.",
			];
			const elegido = await elegirConMouse(ctx, "Elegir qué proyectos ver", opciones, undefined, { ...ancho("Elegir qué proyectos ver", opciones), detalle });
			if (elegido === undefined || elegido === VOLVER) return;
			if (elegido === SUMAR) await acciones().pedirEspacioDeProyectos?.(ctx);
			else {
				const p = lista[filas.indexOf(elegido)];
				if (p) ocultarProyecto(p.carpeta, !estaOculto(p.carpeta, vista));
			}
			acciones().releerProyectos?.();
		}
	};
	let mudanzaPorAbrir: { proyectoId: string; aviso: string; resumen: string; nivel: "info" | "warning" } | undefined;
	const quedaConMemoriaGeneral = (ctx: ExtensionContext, resumen: string, nivel: "info" | "warning") => {
		ctx.ui.notify(resumen, nivel);
		ctx.ui.notify("Esta conversación sigue con la memoria general: abre una conversación nueva aquí para usar la del proyecto.", "warning");
	};
	pi.registerCommand("proyecto", {
		description: "Asociar esta sesión a un proyecto y a un propósito, o ver y cambiar su estado",
		handler: unaVez(async (_args, ctx) => {
			const pendiente = mudanzaPorAbrir;
			mudanzaPorAbrir = undefined;
			if (!pendiente) return menuProyecto(ctx as unknown as ExtensionContext);
			const paso = await conversacionNuevaAqui(ctx as unknown as ExtensionContext, pendiente.proyectoId, pendiente.aviso);
			if (paso === "ok") return;
			quedaConMemoriaGeneral(ctx as unknown as ExtensionContext, pendiente.resumen, pendiente.nivel);
			const c = proyectoDeCarpeta(ctx.cwd);
			if (!actual && c) asociar(c, undefined, true);
		}),
	});

	const ofrecerMudanza = async (ctx: ExtensionContext, carpetaProyecto: string, mudanza: Mudanza) => {
		const como = mudanza.copia ? "Es una copia del proyecto que sigue en" : "Este proyecto estaba en";
		const si = await confirmar(
			ctx,
			"El proyecto cambió de lugar",
			`${como} ${mudanza.anterior}.\n¿Traigo su historial de chats, reparo sus ramas y lo dejo listo aquí?` +
				(mudanza.copia ? " El original no se toca." : " Antes guardo una copia de seguridad de los chats."),
			{ si: "Sí, traer y reparar", no: "Ahora no" },
		);
		const memoriaAparte = () => motorDeMemoriam() !== undefined && !memoriaDelProyectoActiva(carpetaProyecto);
		if (!si) {
			const aviso = memoriaAparte() ? " Mientras tanto, esta conversación usa la memoria general, no la del proyecto." : "";
			return ctx.ui.notify(`Queda como está.${aviso} Te lo vuelvo a ofrecer la próxima vez que abras este proyecto.`, "info");
		}
		const r = repararMudanza(carpetaProyecto, mudanza, getAgentDir());
		const partes = [
			`${r.conversaciones} ${r.conversaciones === 1 ? "chat" : "chats"} ${mudanza.copia ? "copiado" : "traído"}${r.conversaciones === 1 ? "" : "s"}`,
			`${r.ramas} ${r.ramas === 1 ? "rama reparada" : "ramas reparadas"}`,
			`${r.propositos} ${r.propositos === 1 ? "propósito al día" : "propósitos al día"}`,
		];
		if (r.espacio) partes.push(`espacio sumado: ${r.espacio}`);
		const respaldo = r.respaldo ? `\nCopia de seguridad de los chats: ${r.respaldo}` : "";
		const resumen = r.fallas.length
			? `Reparé lo que pude (${partes.join(", ")}). Quedó pendiente: ${r.fallas.join("; ")}.${respaldo}`
			: `Proyecto listo en su lugar nuevo: ${partes.join(", ")}.${respaldo}`;
		const nivel = r.fallas.length ? "warning" : "info";
		const c = proyectoDeCarpeta(ctx.cwd);
		if (c && memoriaAparte()) {
			const aviso = `${resumen} Esta conversación nueva ya usa la memoria del proyecto; la anterior sigue en ☰ Historial.`;
			const paso = await conversacionNuevaAqui(ctx, c.id, aviso);
			if (paso === "ok") return;
			if (paso === "sin-control") {
				mudanzaPorAbrir = { proyectoId: c.id, aviso, resumen, nivel };
				if (acciones().comando?.("/proyecto")) return;
				mudanzaPorAbrir = undefined;
			}
			quedaConMemoriaGeneral(ctx, resumen, nivel);
		} else ctx.ui.notify(resumen, nivel);
		if (!actual && c) asociar(c, undefined, true);
	};

	const conversacionNuevaAqui = async (ctx: ExtensionContext, proyectoId: string, aviso: string): Promise<"ok" | "sin-control" | "cancelado"> => {
		const cmd = ctx as unknown as ExtensionCommandContext;
		if (typeof cmd.switchSession !== "function") return "sin-control";
		const archivo = escribirSesionEn(ctx.cwd, [{ tipo: TIPO_PROPOSITO, datos: { proyecto: proyectoId, proposito: "" } }]);
		await cmd.waitForIdle();
		const despues: { nueva?: ExtensionContext } = {};
		const r = await cmd.switchSession(archivo, {
			withSession: async (nuevo) => {
				despues.nueva = nuevo as unknown as ExtensionContext;
			},
		});
		if (!r.cancelled && despues.nueva) despues.nueva.ui.notify(aviso, "info");
		return r.cancelled ? "cancelado" : "ok";
	};

	pi.on("session_start", (_e, ctx) => {
		ctxActual = ctx;
		if (ctx.mode !== "tui") return;
		detalles = leerDetalles(process.pid);
		asegurarDivisiones();
		let guardado: { proyecto?: string; proposito?: string; rama?: EnRama } | undefined;
		for (const e of ctx.sessionManager.getEntries()) {
			const x = e as { type?: string; customType?: string; data?: { proyecto?: string; proposito?: string; rama?: EnRama } };
			if (x.type === "custom" && x.customType === TIPO_PROPOSITO && x.data) guardado = x.data;
		}
		const deOtra = llegoDeOtra && actual;
		arranco = true;
		llegoDeOtra = false;
		try {
			if (guardado) asociarPorNombre(guardado.proyecto, guardado.proposito, false, guardado.rama);
			else if (deOtra) asociar(deOtra.proyecto, deOtra.proposito, true, deOtra.rama);
			else {
				const h = tomarHerencia(ctx.cwd);
				const porCarpeta = h ? undefined : proyectoDeCarpeta(ctx.cwd);
				if (h) asociarPorNombre(h.proyecto, h.proposito, true, h.rama);
				else if (porCarpeta) asociar(porCarpeta, undefined, true);
				else asociar(undefined, undefined, false);
			}
		} catch {
			asociar(undefined, undefined, false);
		}
		try {
			const carpetaProyecto = carpetaDelProyectoDe(ctx.cwd);
			const mudanza = carpetaProyecto ? detectarMudanza(carpetaProyecto) : undefined;
			if (carpetaProyecto && mudanza) setTimeout(() => void ofrecerMudanza(ctx, carpetaProyecto, mudanza), 1500);
			else if (carpetaProyecto) anotarUbicacion(carpetaProyecto);
		} catch {
		}
		if (actual && !actual.rama) void limpiarRamas(actual.proyecto).catch(() => {});
		if (actual && !actual.rama && pendientesDeUnion(actual.proyecto).length) {
			const c = actual.proyecto;
			setTimeout(() => void revisarUniones(ctx, c), 3000);
		}
	});

	pi.registerTool({
		name: "proyectos",
		exposure: "deferred",
		label: "Proyectos",
		description: enEspanol("proyectos, propósitos, tablero",
			"The shared list of projects and their purposes (common to every agentic environment on this machine). " +
			"listar: all projects with their purposes and states. ver: one project with each purpose's state, result, folder and files. " +
			"asociar: link this session to an existing project (and optionally an existing purpose); creating a new purpose needs crear=true. " +
			"estado: change the state of this session's purpose (sin_iniciar, en_proceso, culminado) and record the result. " +
			"pedir_union: in a session working on a branch, save the work and ask the person to merge it into the project's main folder (resultado says what changed)."),
		promptSnippet: "Link this session to a project and purpose, read other purposes' results, and mark progress",
		parameters: PARAMETROS_PROYECTOS,
		executionMode: "sequential",
		renderCall(args, theme) {
			const p = args as ParamsProyectos;
			const que = [p.accion, p.proyecto, p.proposito, p.estado].filter(Boolean).join(" · ");
			return new Text(theme.fg("toolTitle", "◇ proyectos · ") + theme.fg("muted", que), 0, 0);
		},
		renderResult(resultado, opciones, theme) {
			const texto = resultado.content.map((p) => (p.type === "text" ? p.text : "")).join("\n");
			return new Text(opciones.expanded ? texto : theme.fg("muted", texto.split("\n")[0] ?? ""), 0, 0);
		},
		async execute(_id, params, _senal, _alActualizar, ctx) {
			const p = params as ParamsProyectos;
			const texto = (t: string) => ({ content: [{ type: "text" as const, text: t }], details: {} });
			const nombres = () => listarProyectos().map((x) => x.nombre).join(", ") || "none";
			try {
				if (p.accion === "listar") {
					const proyectos = listarProyectos();
					if (!proyectos.length) return texto("There are no projects yet. New projects are created only by the person in the 👤 menu (＋ Crear proyecto).");
					return texto(proyectos.map(proyectoEnTexto).join("\n\n"));
				}
				if (p.accion === "ver") {
					const c = p.proyecto?.trim() ? buscarProyecto(p.proyecto) : actual?.proyecto;
					if (!c) return texto(`No project named "${p.proyecto ?? ""}". Existing: ${nombres()}.`);
					return texto(proyectoEnTexto(c));
				}
				if (p.accion === "asociar") {
					if (!p.proyecto?.trim()) return texto("Missing proyecto.");
					const c = buscarProyecto(p.proyecto);
					if (!c) return texto(`No project named "${p.proyecto}". Existing: ${nombres()}. New projects are created only by the person in the 👤 menu (＋ Crear proyecto), which assigns their code: ask the user to create it there.`);
					let prop: Proposito | undefined;
					if (p.proposito?.trim()) {
						prop = buscarProposito(c, p.proposito);
						if (!prop) {
							if (!p.crear) return texto(`Project "${c.nombre}" has no purpose named "${p.proposito}". Existing: ${listarPropositos(c).map(lineaProposito).join("; ") || "none"}. If it is really a new purpose, call again with crear=true.`);
							prop = crearProposito(c, p.proposito).proposito;
						}
					}
					const ocupado = prop ? ocupadoPor(prop, yoEnElTablero(), vivo) : undefined;
					if (ocupado) return texto(`${ocupado}\n\n${proyectoEnTexto(c)}`);
					if (prop?.estado === "sin_iniciar") prop = cambiarEstado(prop, "en_proceso", undefined, ctx?.cwd);
					asociar(c, prop);
					return texto(`This session now works for ${c.nombre}${prop ? ` · ${prop.nombre} (${TEXTO_ESTADO[prop.estado]})` : " (no purpose yet)"}.\n\n${proyectoEnTexto(c)}`);
				}
				if (p.accion === "pedir_union") {
					if (!actual?.proposito || !actual.rama) return texto("This session does not work on a branch: its changes are already in the project's main folder. Use estado instead.");
					if (!p.resultado?.trim()) return texto("Missing resultado: what changed and why, for the person who approves.");
					const sinMarcar = frenoDelCierre("pedir la unión", actual.rama.carpeta, actual.proposito.id);
					if (sinMarcar) return texto(sinMarcar);
					const cambios = await guardarRama(parteDeProposito(actual.proposito), actual.rama.carpeta, actual.rama.nombre, mensajeDeLaRama(actual.proposito.nombre, p.resultado));
					if (!cambios) return texto("There are no changes in this branch compared with the main folder: nothing to merge.");
					const union = { rama: actual.rama.nombre, resumen: p.resultado.trim(), hora: Date.now(), pid: process.pid };
					actual.proposito = ponerUnion(actual.proposito, union);
					publicar();
					const abiertas = leerSesiones().filter((s) => s.pid !== process.pid);
					const destinos = abiertas.filter((s) => s.pid === actual!.rama!.padre);
					if (!destinos.length) destinos.push(...abiertas.filter((s) => s.proyecto === actual!.proyecto.nombre && !/[\\/]worktrees[\\/]/.test(s.carpetaProposito ?? "")));
					const propia = acciones().sesion?.yo();
					for (const d of destinos) enviarCarta(d.pid, { id: randomUUID(), tipo: "union", de: { pid: process.pid, numero: propia?.numero ?? 0, nombre: propia?.nombre ?? "" }, texto: union.resumen, proyecto: actual.proyecto.nombre, proposito: actual.proposito.nombre });
					return texto(
						`Union requested (${cambios} file(s)). ` +
							(destinos.length ? "The person decides in the session that opened this one." : "No main session of this project is open: the request waits until someone opens the project menu (👤) there.") +
							" Do not wait or poll: tell the user it was requested. The decision arrives by itself." +
							AL_TERMINAR_PROPOSITO,
					);
				}
				refrescar();
				if (actual?.rama) return texto("This session works on a branch: its purpose is marked culminado when the person approves the union. Use pedir_union.");
				if (!actual?.proposito) return texto("This session has no purpose yet: link one with asociar first.");
				if (!p.estado || !ESTADOS.includes(p.estado)) return texto("estado must be sin_iniciar, en_proceso or culminado.");
				if (p.estado === "culminado" && !p.resultado?.trim() && !actual.proposito.resultado) return texto("To mark it culminado, include resultado: what was done and where the material is (files in the purpose folder).");
				const sinMarcar = p.estado === "culminado" && ctx?.cwd ? frenoDelCierre("cerrar el propósito", ctx.cwd, actual.proposito.id) : undefined;
				if (sinMarcar) return texto(sinMarcar);
				const q = cambiarEstado(actual.proposito, p.estado, p.resultado, ctx?.cwd);
				soltarSiCulminado(q);
				return texto(`${lineaProposito(q)}.${q.estado === "culminado" ? ` This session now works for the project without a purpose; link a new purpose before new work.${AL_TERMINAR_PROPOSITO}` : ""}`);
			} catch (e) {
				return texto(`Could not read or write the projects list (${raizProyectos()}): ${(e as Error).message}`);
			}
		},
	});


	pi.registerTool({
		name: "avance",
		exposure: "deferred",
		label: "Avance",
		description: enEspanol("avance, progreso",
			"Report your progress in plain words for the person supervising this session (it is shown in the sessions board and in the session details). " +
			"ahora: what you are doing now; logrado: a result or decision just reached; falta: what remains or what you need from the user."),
		promptSnippet: "Tell the supervisor, in plain words, what you are doing, achieved and still need",
		promptGuidelines: [
			"Before your first other tool call in a request, call avance once with what you are about to do. Call it again when the focus of your work changes or when you reach a result or decision worth recording (logrado). Answers that need no tools do not need it.",
			"Write avance for a non-technical person, in the user's language, about the goal (what is being searched, decided or built), never naming tools or commands.",
		],
		parameters: PARAMETROS,
		executionMode: "sequential",
		renderCall(args, theme) {
			return new Text(theme.fg("toolTitle", "◆ avance · ") + theme.fg("muted", (args as Params).ahora ?? ""), 0, 0);
		},
		renderResult() {
			return new Text("", 0, 0);
		},
		async execute(_id, params) {
			const p = params as Params;
			if (enOtroIdioma([p.ahora, p.logrado, p.falta].filter(Boolean).join(". "), detalles.pedido)) return { content: [{ type: "text", text: "Not shown: the person reads this. Write it again in the language of their request." }], details: {} };
			avanceEsteTurno = true;
			if (p.ahora?.trim()) {
				detalles.ahora = p.ahora.trim();
				ponerActividad(detalles.ahora);
			}
			if (p.logrado?.trim()) detalles.logrados = [...detalles.logrados, { texto: p.logrado.trim(), hora: Date.now() }].slice(-40);
			if (p.falta !== undefined) detalles.falta = p.falta.trim() || undefined;
			guardar();
			return { content: [{ type: "text", text: "anotado" }], details: {} };
		},
	});

	const copiarTareas = () => {
		const t = acciones().tareas?.();
		detalles.tareas = t?.lista.map((x) => ({ titulo: x.titulo, estado: x.estado }));
		const enCurso = t?.lista.find((x) => x.estado === "in_progress");
		if (!avanceEsteTurno && enCurso) ponerActividad(enCurso.titulo);
	};

	pi.on("agent_start", () => {
		refrescar();
		if (actual?.proposito?.estado === "sin_iniciar") {
			try {
				actual.proposito = cambiarEstado(actual.proposito, "en_proceso", undefined, process.cwd());
				publicar();
			} catch {
			}
		}
		avanceEsteTurno = false;
		ultimoTexto = "";
	});
	pi.on("before_agent_start", (evento) => {
		const opciones = evento.systemPromptOptions as { appendSystemPrompt?: string };
		let extra = (opciones.appendSystemPrompt ?? "").replace(BLOQUE_ACTUAL, "");
		for (const reglas of [REGLAS_AVANCE, REGLAS_PROYECTOS]) if (!extra.includes(reglas)) extra = extra ? `${extra}\n\n${reglas}` : reglas;
		if (actual) {
			const p = actual.proposito;
			extra +=
				`\n\n<proyecto_actual>\nThis session works for project "${actual.proyecto.nombre}" (folder: ${actual.proyecto.carpeta})` +
				(p ? `, purpose "${p.nombre}" (${TEXTO_ESTADO[p.estado]}).` : ", with no purpose yet.") +
				`\nWork folder (a part of the project with its own Git): ${carpetaDeTrabajo()}.` +
				(actual.rama
					? `\nYou work on the branch ${actual.rama.nombre} of that part's Git, in its separate folder: ${actual.rama.carpeta}. Edit the part's files there directly, never make copies; when done, call proyectos with pedir_union.`
					: "") +
				"\n</proyecto_actual>";
		}
		opciones.appendSystemPrompt = extra;
		const pedido = (evento as { prompt?: string }).prompt?.trim();
		if (!pedido) return undefined;
		const linea = pedido.replace(/^📨 Pedido de la sesión [^:\n]*:\s*/u, "").split("\n").find((l) => l.trim()) ?? "";
		const corto = linea.length > 90 ? linea.slice(0, 89) + "…" : linea;
		detalles.pedido = corto;
		ponerActividad("Atendiendo: " + corto);
		return undefined;
	});
	pi.on("tool_execution_end", (evento) => {
		if ((evento as { toolName?: string }).toolName === "wiki") refrescarVistas();
	});
	pi.on("turn_end", () => {
		copiarTareas();
		guardar();
	});
	pi.on("message_end", (evento) => {
		const m = (evento as { message?: { role?: string; content?: unknown } }).message;
		if (m?.role !== "assistant" || !Array.isArray(m.content)) return;
		const t = (m.content as { type?: string; text?: string }[]).filter((x) => x.type === "text" && x.text).map((x) => x.text).join("\n").trim();
		if (t) ultimoTexto = t;
	});
	pi.on("agent_settled", () => {
		refrescar();
		copiarTareas();
		if (ultimoTexto) detalles.ultimaRespuesta = ultimoTexto.length > MAX_RESPUESTA ? ultimoTexto.slice(0, MAX_RESPUESTA) + "…" : ultimoTexto;
		detalles.ahora = undefined;
		ponerActividad(undefined);
		guardar();
	});
}
