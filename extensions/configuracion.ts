import { type ExtensionAPI, type ExtensionContext, getAgentDir } from "@earendil-works/pi-coding-agent";
import { matchesKey, truncateToWidth, type TuiMouseEvent, visibleWidth, wrapTextWithAnsi } from "@earendil-works/pi-tui";
import { basename, dirname } from "node:path";
import { acciones } from "../lib/acciones.ts";
import { conectarClaude, hayClaudePropio, OPCION_CLAUDE } from "../lib/cuentas/conectar-claude.ts";
import { conectarCuenta, conectarLocal } from "../lib/cuentas/conectar-cuenta.ts";
import { conSesionDeClaude } from "../lib/cuentas/claude.ts";
import { nombreDeLaCuenta } from "../lib/cuentas/lectores.ts";
import { aplicarConfiguracion, type Eleccion, ESFUERZO_EN_PALABRAS, SOLO_MODELO, type Tarjeta, tarjetas } from "../lib/configuracion.ts";
import { guardarDiseno, leerDiseno } from "../lib/diseno.ts";
import { cambiarArchivoReparto } from "../lib/editar-reparto.ts";
import { ESFUERZO_SIMPLE, etiquetaDe, respaldosPara } from "../lib/niveles.ts";
import { preguntarModoSiFalta } from "../lib/modo.ts";
import { NOMBRE_VIA, type Postulante } from "../lib/postulantes.ts";
import { preguntarSiFalta } from "../lib/persona.ts";
import { leerArchivoReparto, type Paso } from "../lib/reparto.ts";
import { espaciosDeProyectos } from "../lib/espacios-lista.ts";
import { elegir } from "../lib/selector.ts";
import { abiertaPorOtra } from "../lib/sesiones.ts";
import { esfuerzoCercano, type Gasto, type Sugerencia, sugerirReparto, vigentes } from "../lib/sugerencia.ts";

type Linea = { texto: string; tipo?: "titulo" | "texto" | "tenue" | "campo" | "bien"; accion?: string };
type Boton = { texto: string; accion: string; principal?: boolean };
type Contenido = { encabezado?: string; lineas: Linea[]; botones: Boton[] };

const ANCHO = 68;

function ventana(ctx: ExtensionContext, c: Contenido): Promise<string | undefined> {
	return ctx.ui.custom<string | undefined>(
		(tui, tema, _teclas, listo) => {
			let filas: (string | undefined)[] = [];
			let botones: { desde: number; hasta: number; accion: string }[] = [];
			let filaPie = -1;
			const borde = (t: string) => tema.fg("borderAccent", t);
			const fila = (contenido: string, ancho: number) => {
				const corto = truncateToWidth(contenido, ancho - 4, "…");
				return borde("│ ") + corto + " ".repeat(Math.max(0, ancho - 4 - visibleWidth(corto))) + borde(" │");
			};
			const principal = c.botones.find((b) => b.principal);
			const estilo = (l: Linea) =>
				l.tipo === "titulo" ? tema.bold(tema.fg("accent", l.texto))
				: l.tipo === "tenue" ? tema.fg("muted", l.texto)
				: l.tipo === "campo" ? tema.fg("accent", l.texto)
				: l.tipo === "bien" ? tema.fg("success", l.texto)
				: tema.fg("text", l.texto);
			return {
				render(ancho: number): string[] {
					const interior = ancho - 4;
					const lineas = [borde(`╭${"─".repeat(ancho - 2)}╮`)];
					filas = [undefined];
					const sumar = (texto: string, accion?: string) => {
						lineas.push(fila(texto, ancho));
						filas.push(accion);
					};
					if (c.encabezado) sumar(tema.fg("dim", c.encabezado));
					for (const l of c.lineas) {
						if (!l.texto) sumar("");
						else if (l.accion) sumar(estilo(l), l.accion);
						else for (const parte of wrapTextWithAnsi(estilo(l), interior)) sumar(parte);
					}
					sumar("");
					botones = [];
					let x = 2;
					const partes = c.botones.map((b) => {
						const texto = b.principal ? tema.bold(tema.fg("accent", `[ ${b.texto} ]`)) : tema.fg("muted", `[ ${b.texto} ]`);
						const w = visibleWidth(texto);
						botones.push({ desde: x, hasta: x + w, accion: b.accion });
						x += w + 2;
						return texto;
					});
					filaPie = lineas.length;
					sumar(partes.join("  "));
					lineas.push(borde(`╰${"─".repeat(ancho - 2)}╯`));
					return lineas;
				},
				invalidate() {},
				handleInput(datos: string) {
					if (matchesKey(datos, "enter") || datos === "\x1b[C") {
						if (principal) listo(principal.accion);
					} else if (datos === "\x1b[D") {
						if (c.botones.some((b) => b.accion === "anterior")) listo("anterior");
					} else if (datos === "\x1b") listo(undefined);
				},
				handleMouse(evento: TuiMouseEvent) {
					if (evento.type !== "click") return { handled: true };
					if (evento.y === filaPie) {
						const b = botones.find((x) => evento.x >= x.desde && evento.x < x.hasta);
						if (b) listo(b.accion);
					} else {
						const accion = filas[evento.y];
						if (accion) listo(accion);
					}
					tui.requestRender();
					return { handled: true };
				},
			};
		},
		{ overlay: true, overlayOptions: { anchor: "center", get width() { return Math.max(40, Math.min(ANCHO, (process.stdout.columns || 100) - 4)); } } },
	);
}

const ANTERIOR: Boton = { texto: "‹ Anterior", accion: "anterior" };

const pantallaInicio = (): Contenido => ({
	lineas: [
		{ texto: "Antes de empezar", tipo: "titulo" },
		{ texto: "" },
		{ texto: "Vamos a dejar listo tu taller en cuatro pasos: conectar tus cuentas de IA, decir cuánto quieres gastar, elegir el modelo de cada nivel (alto, medio y bajo) y revisar el resumen." },
		{ texto: "" },
		{ texto: "Toma unos minutos y es gratis: se hace sin IA. Después puedes cambiarlo todo desde ORQUESTACIÓN." },
	],
	botones: [{ texto: "Empezar ›", accion: "empezar", principal: true }],
});

function pantallaCuentas(lista: Postulante[], nueva?: string): Contenido {
	const porCuenta = new Map<string, Postulante[]>();
	for (const p of lista) porCuenta.set(p.tuberia, [...(porCuenta.get(p.tuberia) ?? []), p]);
	const conectadas: Linea[] = porCuenta.size
		? [...porCuenta].map(([cuenta, ps]) => ({ texto: `✓ ${nombreDeLaCuenta(cuenta) ?? cuenta} · ${NOMBRE_VIA[ps[0]!.via]} · ${ps.length} ${ps.length === 1 ? "modelo" : "modelos"}${cuenta === nueva ? " · recién conectada" : ""}`, tipo: "bien" }))
		: [{ texto: "Todavía ninguna.", tipo: "tenue" }];
	return {
		encabezado: "Paso 1 de 4",
		lineas: [
			{ texto: "Tus cuentas de IA", tipo: "titulo" },
			{ texto: "" },
			{ texto: "Cada cuenta que conectas trae sus modelos a tu taller. Puedes trabajar con una sola o con varias." },
			{ texto: "" },
			{ texto: "Conectadas:" },
			...conectadas,
			{ texto: "" },
			{ texto: "[ + Una suscripción ]", tipo: "campo", accion: "suscripcion" },
			{ texto: "[ + Una clave de API ]", tipo: "campo", accion: "api" },
			{ texto: "[ + Un modelo en este equipo ]", tipo: "campo", accion: "local" },
		],
		botones: [ANTERIOR, ...(lista.length ? [{ texto: "Seguir ›", accion: "seguir", principal: true }] : [])],
	};
}

let todosLosModelos: Postulante[] = [];
const etiquetaModelo = (p: Postulante | undefined, modelo: string) => (p ? etiquetaDe(p, todosLosModelos) : modelo);

const GASTOS: { id: Gasto; titulo: string; detalle: string }[] = [
	{ id: "ahorro", titulo: "Ahorro", detalle: "El modelo más barato en todos los puestos, con poco esfuerzo." },
	{ id: "equilibrado", titulo: "Equilibrado", detalle: "Buen criterio donde se decide y se revisa, sin el modelo más caro; barato en lo demás." },
	{ id: "sin-limite", titulo: "Sin límite", detalle: "El de mejor criterio donde se decide y se revisa, aunque sea el más caro y gaste el cupo rápido." },
];

function pantallaGasto(elegido: Gasto | undefined): Contenido {
	return {
		encabezado: "Paso 2 de 4",
		lineas: [
			{ texto: "¿Cuánto quieres gastar?", tipo: "titulo" },
			{ texto: "" },
			{ texto: "Con esto te sugiero un modelo para cada nivel. La sugerencia no queda puesta: en cada nivel eliges tú." },
			{ texto: "" },
			...GASTOS.flatMap((g): Linea[] => [
				{ texto: `${g.id === elegido ? "●" : "○"} [ ${g.titulo} ]`, tipo: "campo", accion: g.id },
				{ texto: `   ${g.detalle}`, tipo: "tenue" },
			]),
		],
		botones: [ANTERIOR],
	};
}

const ELEGIR = "elegir";

function pantallaPuesto(t: Tarjeta, i: number, total: number, e: Eleccion | undefined, p: Postulante | undefined, sugerida: Sugerencia | undefined, sugeridoP: Postulante | undefined): Contenido {
	const conEsfuerzo = !!p?.razonamiento && t.puestos.some((x) => !SOLO_MODELO.has(x));
	const esfuerzoSugerido = sugerida?.esfuerzo && sugeridoP?.razonamiento && t.puestos.some((x) => !SOLO_MODELO.has(x)) ? ` · ${ESFUERZO_EN_PALABRAS[sugerida.esfuerzo] ?? sugerida.esfuerzo}` : "";
	return {
		encabezado: `Paso 3 de 4 · Nivel ${i + 1} de ${total}`,
		lineas: [
			{ texto: t.titulo, tipo: "titulo" },
			{ texto: t.hace },
			{ texto: `Conviene: ${t.conviene}`, tipo: "tenue" },
			{ texto: "" },
			{ texto: `Modelo: [ ${e ? etiquetaModelo(p, e.ocupa) : ELEGIR} ▾ ]`, tipo: "campo", accion: "modelo" },
			...(conEsfuerzo
				? [
						{ texto: `Esfuerzo: [ ${e?.esfuerzo ? (ESFUERZO_EN_PALABRAS[e.esfuerzo] ?? e.esfuerzo) : ELEGIR} ▾ ]`, tipo: "campo" as const, accion: "esfuerzo" },
						{ texto: "(bajo es rápido y barato; alto piensa más y gasta más)", tipo: "tenue" as const },
					]
				: []),
			{ texto: "" },
			...(sugerida
				? [
						{ texto: `Sugerido: ${etiquetaModelo(sugeridoP, sugerida.ocupa)}${esfuerzoSugerido}.`, tipo: "tenue" as const },
						{ texto: sugerida.motivo, tipo: "tenue" as const },
					]
				: []),
		],
		botones: [ANTERIOR, ...(sugerida ? [{ texto: "Usar lo sugerido", accion: "sugerida" }] : []), { texto: "Confirmar ›", accion: "confirmar", principal: true }],
	};
}

function pantallaResumen(lista: Tarjeta[], elegidas: Record<string, Eleccion>, conectados: Postulante[], nombre: string, respaldos: Record<string, Paso[]>): Contenido {
	const nombreDe = (m: string) => etiquetaModelo(conectados.find((p) => p.modelo === m), m);
	const ancho1 = Math.max(6, ...lista.map((t) => t.titulo.split(" · ")[0]!.length)) + 2;
	const ancho2 = Math.max(6, ...lista.map((t) => nombreDe(elegidas[t.id]?.ocupa ?? "").length)) + 2;
	const filaTabla = (a: string, b: string, c: string) => a.padEnd(ancho1) + b.padEnd(ancho2) + c;
	return {
		encabezado: "Paso 4 de 4",
		lineas: [
			{ texto: "Tu asignación", tipo: "titulo" },
			{ texto: "" },
			{ texto: filaTabla("Nivel", "Modelo", "Esfuerzo"), tipo: "tenue" },
			...lista.map((t) => {
				const e = elegidas[t.id];
				const esfuerzo = e?.esfuerzo ? (ESFUERZO_EN_PALABRAS[e.esfuerzo] ?? e.esfuerzo) : "—";
				return { texto: filaTabla(t.titulo.split(" · ")[0]!, e ? nombreDe(e.ocupa) : "—", esfuerzo) };
			}),
			{ texto: "" },
			{ texto: `Se guarda como tu asignación «${nombre}».` },
			...lista.flatMap((t): Linea[] => (respaldos[t.id]?.length ? [{ texto: `Si ${nombreDe(elegidas[t.id]!.ocupa)} se queda sin cupo, el nivel ${t.titulo.split(" · ")[0]!.toLowerCase()} pasa solo a ${respaldos[t.id]!.map((x) => nombreDe(x.ocupa)).join(" y después a ")}.`, tipo: "tenue" }] : [])),
		],
		botones: [{ texto: "‹ Volver a un nivel", accion: "volver" }, { texto: "Guardar", accion: "guardar", principal: true }],
	};
}

export default function configuracion(pi: ExtensionAPI): void {
	if (process.env.OA_SUBAGENTE === "1") return;

	const conectados = (ctx: ExtensionContext): Postulante[] => acciones().reparto?.vista(ctx.cwd)?.postulantes ?? [];
	const modeloDeLaConversacion = (ctx: ExtensionContext) => (ctx.model ? `${ctx.model.provider}/${ctx.model.id}` : undefined);

	const abrirModelosLocales = async (ctx: ExtensionContext): Promise<boolean> => {
		if (!(await conectarLocal(ctx))) return false;
		if (!pi.getCommands().some((c) => c.name === "llama")) return false;
		ctx.ui.notify("Elige el modelo de este equipo. Al terminar, la configuración inicial sigue sola.", "info");
		pi.sendUserMessage("/llama", { expandPromptTemplates: true });
		return true;
	};

	const ESPERA_MAXIMA = 10 * 60_000;
	let dejarDeEsperar: (() => void) | undefined;
	let retomar: (() => Promise<void>) | undefined;
	let cortarEspera: (() => void) | undefined;
	const cuentasConectadas = (ctx: ExtensionContext) => new Set(conSesionDeClaude(ctx.modelRegistry.getAvailable?.() ?? []).map((m) => m.provider));

	const esperarConexion = (ctx: ExtensionContext, estado: Estado): Promise<void> =>
		new Promise<void>((listo) => {
			const antes = cuentasConectadas(ctx);
			const fin = Date.now() + ESPERA_MAXIMA;
			ctx.ui.setStatus("configuracion", "⏸ Configuración inicial en pausa");
			const terminar = () => {
				clearInterval(reloj);
				dejarDeEsperar = undefined;
				retomar = undefined;
				ctx.ui.setStatus("configuracion", undefined);
			};
			const volver = (nueva?: string) => {
				const fin = correr(ctx, { ...estado, pantalla: "cuentas", nueva });
				void fin.finally(listo);
				return fin;
			};
			const reloj = setInterval(() => {
				try {
					const nueva = [...cuentasConectadas(ctx)].find((c) => !antes.has(c));
					if (nueva) {
						terminar();
						setTimeout(() => volver(nueva), 1500);
					} else if (Date.now() > fin) {
						terminar();
						listo();
					}
				} catch {
					clearInterval(reloj);
				}
			}, 1000);
			reloj.unref?.();
			dejarDeEsperar = () => {
				terminar();
				listo();
			};
			cortarEspera = () => {
				clearInterval(reloj);
				dejarDeEsperar = undefined;
				retomar = undefined;
			};
			retomar = () => {
				terminar();
				return volver();
			};
		});

	pi.on("input", (evento) => {
		if (dejarDeEsperar && !evento.text.trimStart().startsWith("/")) dejarDeEsperar();
		return { action: "continue" as const };
	});
	pi.on("session_shutdown", () => {
		cortarEspera?.();
		cortarEspera = undefined;
		acciones().configuracionEnCurso = undefined;
	});

	const respaldosDe = (ctx: ExtensionContext, lista: Tarjeta[], elegidas: Record<string, Eleccion>): Record<string, Paso[]> => Object.fromEntries(lista.map((t) => [t.id, elegidas[t.id] ? respaldosPara(t.id, elegidas[t.id]!.ocupa, conectados(ctx), elegidas.alto?.ocupa) : []]));
	const guardar = async (ctx: ExtensionContext, lista: Tarjeta[], elegidas: Record<string, Eleccion>): Promise<boolean> => {
		try {
			cambiarArchivoReparto(getAgentDir(), (a) => aplicarConfiguracion(a, lista, elegidas, respaldosDe(ctx, lista, elegidas)));
		} catch (e) {
			ctx.ui.notify(`No se pudo guardar la asignación: ${(e as Error).message}`, "error");
			return false;
		}
		const principal = elegidas.alto;
		if (principal) {
			const corte = principal.ocupa.indexOf("/");
			const modelo = ctx.modelRegistry.find(principal.ocupa.slice(0, corte), principal.ocupa.slice(corte + 1));
			if (modelo && (await pi.setModel(modelo))) {
				if (principal.esfuerzo) pi.setThinkingLevel(principal.esfuerzo as Parameters<typeof pi.setThinkingLevel>[0]);
			} else ctx.ui.notify(`La asignación se guardó, pero no pude poner ${principal.ocupa} en la barra: elígelo con clic en el modelo de la barra.`, "warning");
		}
		guardarDiseno({ configuracionHecha: true });
		acciones().recienConfigurado = true;
		acciones().redibujarPanel?.();
		return true;
	};

	type Estado = { pantalla: "inicio" | "cuentas" | "gasto" | "puesto" | "resumen"; i: number; elegidas: Record<string, Eleccion>; nueva?: string; gasto?: Gasto };

	async function correr(ctx: ExtensionContext, desde: Estado = { pantalla: "inicio", i: 0, elegidas: {} }): Promise<void> {
		const lista = tarjetas();
		const elegidas = desde.elegidas;
		let { pantalla, i, nueva, gasto } = desde;
		for (;;) {
			if (pantalla === "inicio") {
				if ((await ventana(ctx, pantallaInicio())) !== "empezar") return;
				pantalla = "cuentas";
			} else if (pantalla === "cuentas") {
				const accion = await ventana(ctx, pantallaCuentas(conectados(ctx), nueva));
				nueva = undefined;
				if (accion === undefined) return;
				if (accion === "anterior") pantalla = "inicio";
				else if (accion === "seguir") pantalla = "gasto";
				else {
					if (accion === "suscripcion" || accion === "api") {
						const propias = accion === "suscripcion" && hayClaudePropio() ? [{ etiqueta: `${OPCION_CLAUDE} Pro o Max`, id: "claude-bridge", conectar: () => conectarClaude(ctx) }] : [];
						const r = await conectarCuenta(ctx, accion === "api" ? "¿De qué proveedor es la clave?" : "¿Qué suscripción?", { tipo: accion === "api" ? "api_key" : "oauth", propias });
						if (r.como === "conectada") nueva = r.id;
						continue;
					}
					if (!(await abrirModelosLocales(ctx))) continue;
					return esperarConexion(ctx, { pantalla, i, elegidas, gasto });
				}
			} else if (pantalla === "gasto") {
				const accion = await ventana(ctx, pantallaGasto(gasto));
				if (accion === undefined) return;
				if (accion === "anterior") pantalla = "cuentas";
				else if (GASTOS.some((g) => g.id === accion)) {
					gasto = accion as Gasto;
					pantalla = "puesto";
					i = 0;
				}
			} else if (pantalla === "puesto") {
				const modelos = conectados(ctx);
				todosLosModelos = modelos;
				const t = lista[i]!;
				if (!modelos.length) {
					ctx.ui.notify("No queda ninguna cuenta conectada: conecta una para seguir.", "warning");
					pantalla = "cuentas";
					continue;
				}
				const sugeridas = sugerirReparto(modelos, lista.map((x) => ({ id: x.id, nivel: x.nivel })), { conversacion: modeloDeLaConversacion(ctx), principal: elegidas.alto?.ocupa, gasto });
				const sugerida = sugeridas[t.id];
				if (elegidas[t.id] && !modelos.some((x) => x.modelo === elegidas[t.id]!.ocupa)) delete elegidas[t.id];
				const e = elegidas[t.id];
				const p = e ? modelos.find((x) => x.modelo === e.ocupa) : undefined;
				const conEsfuerzo = !!p?.razonamiento && t.puestos.some((x) => !SOLO_MODELO.has(x));
				const accion = await ventana(ctx, pantallaPuesto(t, i, lista.length, e, p, sugerida, modelos.find((x) => x.modelo === sugerida?.ocupa)));
				if (accion === undefined) return;
				if (accion === "anterior") {
					if (i === 0) pantalla = "gasto";
					else i--;
				} else if (accion === "sugerida" && sugerida) {
					elegidas[t.id] = { ocupa: sugerida.ocupa, esfuerzo: sugerida.esfuerzo };
				} else if (accion === "confirmar") {
					if (!e) ctx.ui.notify("Elige el modelo de este nivel, o usa lo sugerido, para seguir.", "warning");
					else if (conEsfuerzo && !e.esfuerzo) ctx.ui.notify("Elige el esfuerzo de este nivel para seguir.", "warning");
					else if (i < lista.length - 1) i++;
					else pantalla = "resumen";
				} else if (accion === "modelo") {
					const opciones = vigentes(modelos);
					const etiquetas = opciones.map((x) => etiquetaModelo(x, x.modelo));
					const elegida = await elegir(ctx, `${t.titulo}: ¿qué modelo?`, etiquetas, e ? etiquetaModelo(p, e.ocupa) : undefined);
					const nuevo = elegida ? opciones[etiquetas.indexOf(elegida)] : undefined;
					if (nuevo) elegidas[t.id] = { ocupa: nuevo.modelo, esfuerzo: nuevo.modelo === e?.ocupa ? e.esfuerzo : undefined };
				} else if (accion === "esfuerzo") {
					if (!p) ctx.ui.notify("Elige primero el modelo.", "warning");
					else {
						const niveles = Object.values(ESFUERZO_SIMPLE).map((n) => esfuerzoCercano(n, p.esfuerzos) ?? n).filter((n, j, todos) => todos.indexOf(n) === j);
						const palabras = niveles.map((n) => ESFUERZO_EN_PALABRAS[n] ?? n);
						const elegida = await elegir(ctx, `Esfuerzo de ${p.nombre}
Bajo es rápido y barato; alto piensa más y gasta más.`, palabras, e?.esfuerzo ? ESFUERZO_EN_PALABRAS[e.esfuerzo] : undefined);
						if (elegida && e) elegidas[t.id] = { ...e, esfuerzo: niveles[palabras.indexOf(elegida)] };
					}
				}
			} else {
				todosLosModelos = conectados(ctx);
				const respaldos = respaldosDe(ctx, lista, elegidas);
				const nombre = aplicarConfiguracion(leerArchivoReparto(getAgentDir()), lista, elegidas, respaldos).activo!;
				const accion = await ventana(ctx, pantallaResumen(lista, elegidas, conectados(ctx), nombre, respaldos));
				if (accion === undefined) return;
				if (accion === "volver") {
					const titulos = lista.map((t) => t.titulo);
					const cual = await elegir(ctx, "¿Qué nivel quieres revisar?", titulos);
					if (cual) {
						i = titulos.indexOf(cual);
						pantalla = "puesto";
					}
				} else if (accion === "guardar" && (await guardar(ctx, lista, elegidas))) {
					ctx.ui.notify(`Listo: tu asignación «${nombre}» quedó guardada. Lo cambias cuando quieras en ORQUESTACIÓN.`, "info");
					return;
				}
			}
		}
	}

	pi.on("session_start", (evento, ctx) => {
		if (ctx.mode !== "tui") return;
		if ((evento as { reason?: string }).reason === "reload") return;
		const configurar = !leerDiseno().configuracionHecha;
		if (basename(dirname(ctx.cwd)) === "worktrees" || process.env.GENTLE_PI_AGENTS_CHILD === "1" || abiertaPorOtra(ctx.cwd, ctx.sessionManager.getSessionId())) return;
		acciones().configuracionEnCurso = new Promise<void>((listo) => {
			setTimeout(() => {
				void (async () => {
					if (configurar) {
						await correr(ctx);
						if (leerDiseno().configuracionHecha && !espaciosDeProyectos().length && !process.env.OA_PROYECTOS?.trim()) await acciones().pedirEspacioDeProyectos?.(ctx);
					}
					if (!leerDiseno().configuracionHecha) return;
					const preguntar = (titulo: string, opciones: string[], actual?: string) => elegir(ctx, titulo, opciones, actual);
					await preguntarSiFalta(preguntar);
					await preguntarModoSiFalta(preguntar);
					const { reason } = evento as { reason?: string };
					if (reason === "startup" || reason === "new") await acciones().pedirFirma?.(ctx);
				})().finally(() => {
					acciones().configuracionEnCurso = undefined;
					listo();
				});
			}, 400);
		});
	});

	acciones().configuracion = (ctx) => (retomar ? retomar() : correr(ctx));
}
