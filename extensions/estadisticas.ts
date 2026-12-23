import { join } from "node:path";
import { getAgentDir, type ExtensionAPI, type ExtensionCommandContext } from "@earendil-works/pi-coding-agent";
import { matchesKey, truncateToWidth, visibleWidth, type TuiMouseEvent } from "@earendil-works/pi-tui";
import { acciones } from "../lib/acciones.ts";
import { costoPorApi } from "../lib/costo.ts";
import {
	DIAS_PERIODO, crearLector, diaSemana, diasEntre, estaConversacion, formatoDia, formatoDuracion, formatoTokens, moverDia, porPedido, resumir,
	type Alcance, type Periodo, type Resumen, type Sesion, type Tasar, type Tiempo,
} from "../lib/estadisticas.ts";
import { preciosAlDia } from "../lib/modelos-adelantados.ts";
import { proyectoDeCarpeta } from "../lib/proyectos.ts";

type Ctx = ExtensionCommandContext;

const PERIODOS: [Periodo, string][] = [["7d", "7 días"], ["30d", "30 días"], ["todo", "Todo"]];
const ALCANCES: [Alcance, string][] = [["proyecto", "Este proyecto"], ["todos", "Todos"]];
const DIAS_FILA = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];
const NIVELES = ["░", "▒", "▓", "█"];
const MAX_MODELOS = 5;

const leer = crearLector();

async function abrirPanel(ctx: Ctx): Promise<void> {
	if (ctx.mode !== "tui") return ctx.ui.notify("Las estadísticas necesitan nzc-shell abierto en la terminal.", "warning");
	const raiz = join(getAgentDir(), "sessions");
	const carpeta = ctx.sessionManager.getCwd();
	let proyecto: { nombre: string; carpeta: string } | undefined;
	try {
		proyecto = proyectoDeCarpeta(carpeta);
	} catch {
		proyecto = undefined;
	}
	let periodo: Periodo = "30d";
	let alcance: Alcance = "proyecto";
	let sesiones: Sesion[] | undefined;
	let error = "";
	let pantalla: { requestRender(): void } | undefined;
	let botones: { desde: number; hasta: number; hacer: () => void }[] = [];
	const precio = preciosAlDia((p, m) => ctx.modelRegistry.find(p, m)?.cost, getAgentDir());
	const tasar: Tasar = (u) =>
		costoPorApi(u.proveedor, u.modelo, { input: u.entrada, output: u.salida, cacheRead: u.cacheLeida, cacheWrite: u.cacheEscrita }, precio);

	void leer(raiz, tasar)
		.then((s) => { sesiones = s; })
		.catch(() => { error = "No pude leer las conversaciones guardadas."; })
		.finally(() => pantalla?.requestRender());

	await ctx.ui.custom<void>(
		(tui, tema, _teclas, listo) => {
			pantalla = tui;
			const borde = (t: string) => tema.fg("borderAccent", t);
			const titulo = (t: string) => tema.bold(tema.fg("accent", t));
			const tenue = (t: string) => tema.fg("dim", t);
			const valor = (t: string) => tema.fg("text", t);

			const fila = (contenido: string, ancho: number) => {
				const corto = truncateToWidth(contenido, ancho - 4, "…");
				return borde("│ ") + corto + " ".repeat(Math.max(0, ancho - 4 - visibleWidth(corto))) + borde(" │");
			};

			function filaBotones(): string {
				botones = [];
				let texto = "";
				let col = 2;
				const agregar = (crudo: string, pintado: string) => { texto += pintado; col += visibleWidth(crudo); };
				const boton = (etiqueta: string, activo: boolean, hacer: () => void) => {
					const crudo = `[ ${etiqueta} ]`;
					botones.push({ desde: col, hasta: col + crudo.length, hacer });
					agregar(crudo, activo ? tema.bold(tema.fg("accent", crudo)) : tenue(crudo));
					agregar(" ", " ");
				};
				agregar("Período ", tenue("Período "));
				for (const [p, e] of PERIODOS) boton(e, periodo === p, () => { periodo = p; });
				agregar("   Alcance ", tenue("   Alcance "));
				for (const [a, e] of ALCANCES) boton(e, alcance === a, () => { alcance = a; });
				return texto;
			}

			function mapa(r: Resumen, interior: number): string[] {
				const lunesHoy = moverDia(r.hoy, -((diaSemana(r.hoy) + 6) % 7));
				const lunesInicio = moverDia(r.primerDia, -((diaSemana(r.primerDia) + 6) % 7));
				const caben = Math.max(1, Math.floor((interior - 5) / 2));
				const semanas = Math.min(caben, Math.floor(diasEntre(lunesInicio, lunesHoy) / 7) + 1);
				const maximo = Math.max(1, ...Object.values(r.dias));
				const lineas: string[] = [];
				for (let d = 0; d < 7; d++) {
					let l = tenue(DIAS_FILA[d]!.padEnd(5));
					for (let s = semanas - 1; s >= 0; s--) {
						const dia = moverDia(lunesHoy, d - s * 7);
						if (dia > r.hoy || dia < r.primerDia) { l += "  "; continue; }
						const t = r.dias[dia];
						if (!t) { l += tenue("· "); continue; }
						const nivel = Math.min(NIVELES.length - 1, Math.floor((t / maximo) * NIVELES.length));
						l += tema.fg("accent", NIVELES[nivel]!) + " ";
					}
					lineas.push(l);
				}
				lineas.push(tenue(`     menos ${NIVELES.join(" ")} más   (${semanas} ${semanas === 1 ? "semana" : "semanas"})`));
				return lineas;
			}

			function tiempo(t: Tiempo, nota = true): string {
				return tenue("agente ") + valor(formatoDuracion(t.agente)) + tenue(" · conversación ") + valor(formatoDuracion(t.conversacion)) + (nota ? tenue(" (sin pausas de más de 30 min)") : "");
			}

			function pedido(p: { agente: number; vueltas: number }): string {
				return tenue("agente ") + valor(formatoDuracion(p.agente)) + tenue(" · ") + valor(p.vueltas.toFixed(1).replace(".", ",")) + tenue(" vueltas hasta tu aprobación");
			}

			function costo(c: number): string {
				return c > 0 ? valor(`$${c.toFixed(c < 1 ? 4 : 2)}`) + tenue(" equivalente por API (con la suscripción no se cobra aparte)") : tenue("sin precio en el catálogo");
			}

			function cuerpo(interior: number): string[] {
				if (error) return [tema.fg("error", error)];
				if (!sesiones) return [tenue("Leyendo las conversaciones guardadas…")];
				const ahora = Date.now();
				const r = resumir(sesiones, { periodo, alcance, carpeta, proyecto: proyecto?.carpeta, ahora });
				const l: string[] = [];
				const donde = alcance !== "proyecto" ? "  todas las carpetas" : proyecto ? `  proyecto ${proyecto.nombre}, todas sus partes` : `  ${carpeta}`;
				l.push(titulo("RESUMEN") + tenue(donde));
				if (r.conversaciones === 0) {
					l.push(tenue("Sin uso en este período. Prueba con otro período o con \"Todos\"."));
				} else {
					const t = r.tokens;
					l.push(tenue("Tokens          ") + tema.bold(valor(formatoTokens(t.total))) +
						tenue(`   entrada ${formatoTokens(t.entrada)} · salida ${formatoTokens(t.salida)} · caché ${formatoTokens(t.cacheLeida + t.cacheEscrita)}`));
					l.push(tenue("Costo           ") + costo(t.costo));
					l.push(tenue("Conversaciones  ") + valor(String(r.conversaciones)) +
						tenue("   días activos ") + valor(`${r.diasActivos} de ${r.diasDelPeriodo}`) +
						tenue("   racha ") + valor(`${r.rachaActual}`) + tenue(` (mejor ${r.rachaMasLarga})`));
					if (r.diaMasActivo) l.push(tenue("Día más activo  ") + valor(formatoDia(r.diaMasActivo.dia)) + tenue(` (${formatoTokens(r.diaMasActivo.tokens)})`) +
						(r.conversacionMasLarga ? tenue("   conversación más larga ") + valor(formatoDuracion(r.conversacionMasLarga)) : ""));
					l.push(tenue("Tiempo          ") + tiempo(r.tiempo));
					const ahoraPorPedido = porPedido(r);
					if (ahoraPorPedido) {
						l.push(tenue("Por pedido      ") + pedido(ahoraPorPedido) + tenue(`   ${r.pedidos} ${r.pedidos === 1 ? "pedido" : "pedidos"}, vueltas estimadas por tus palabras`));
						const dias = DIAS_PERIODO[periodo];
						if (dias !== undefined) {
							const antes = porPedido(resumir(sesiones, { periodo, alcance, carpeta, proyecto: proyecto?.carpeta, ahora: ahora - dias * 24 * 60 * 60 * 1000 }));
							l.push(tenue(`  los ${dias} días anteriores  `) + (antes ? pedido(antes) : tenue("sin pedidos")));
						}
					}
					if (r.partes && r.partes.length > 1) {
						l.push("");
						l.push(titulo("PARTES"));
						const ancho = Math.min(24, Math.max(...r.partes.map((p) => p.parte.length)));
						for (const p of r.partes) {
							l.push(valor(truncateToWidth(p.parte, ancho, "…").padEnd(ancho)) + "  " + valor(formatoTokens(p.tokens).padStart(9)) + tenue(" tokens   ") + tiempo(p.tiempo, false));
						}
					}
					l.push("");
					l.push(titulo("ACTIVIDAD"));
					l.push(...mapa(r, interior));
					l.push("");
					l.push(titulo("MODELOS"));
					const nombre = Math.min(24, Math.max(...r.modelos.map((m) => m.modelo.length)));
					for (const m of r.modelos.slice(0, MAX_MODELOS)) {
						const llenas = Math.max(1, Math.round(m.parte * 12));
						l.push(valor(truncateToWidth(m.modelo, nombre, "…").padEnd(nombre)) + "  " +
							tema.fg("accent", "▰".repeat(llenas)) + tenue("▱".repeat(12 - llenas)) + "  " +
							valor(`${Math.round(m.parte * 100)}%`.padStart(4)) + tenue(`  ${formatoTokens(m.tokens).padStart(9)}  ${m.mensajes} resp.`) +
							(m.costo > 0 ? tenue("  ") + valor(`$${m.costo.toFixed(m.costo < 1 ? 4 : 2)}`) : ""));
					}
					if (r.modelos.length > MAX_MODELOS) l.push(tenue(`y ${r.modelos.length - MAX_MODELOS} más`));
				}
				const c = estaConversacion(ctx.sessionManager.getEntries(), Date.now(), tasar);
				l.push("");
				l.push(titulo("ESTA CONVERSACIÓN"));
				l.push(c.mensajes === 0
					? tenue("Todavía sin respuestas del modelo.")
					: valor(formatoTokens(c.tokens.total)) + tenue(" tokens · ") + valor(String(c.mensajes)) + tenue(c.mensajes === 1 ? " respuesta" : " respuestas") +
						(c.modelo ? tenue(" · ") + valor(c.modelo) : "") + tenue(" · ") + valor(formatoDuracion(c.duracion)) +
						(c.tokens.costo > 0 ? tenue(" · ") + costo(c.tokens.costo) : ""));
				return l;
			}

			return {
				render(ancho: number): string[] {
					const interior = ancho - 4;
					const cab = " Estadísticas de uso ";
					return [
						borde("╭─") + tema.bold(tema.fg("text", cab)) + borde("─".repeat(Math.max(0, ancho - 3 - cab.length)) + "╮"),
						fila(filaBotones(), ancho),
						fila("", ancho),
						...cuerpo(interior).map((l) => fila(l, ancho)),
						fila("", ancho),
						fila(tenue("clic en los botones · teclas 1 2 3 período · p alcance · Esc cierra"), ancho),
						borde("╰" + "─".repeat(ancho - 2) + "╯"),
					];
				},
				invalidate() {},
				handleInput(datos: string) {
					if (matchesKey(datos, "escape") || datos === "q") return listo();
					if (datos === "1" || datos === "2" || datos === "3") periodo = PERIODOS[Number(datos) - 1]![0];
					else if (datos === "p") alcance = alcance === "proyecto" ? "todos" : "proyecto";
					else return;
					tui.requestRender();
				},
				handleMouse(evento: TuiMouseEvent) {
					if (evento.type === "click" && evento.y === 1) {
						const b = botones.find((x) => evento.x >= x.desde && evento.x < x.hasta);
						if (b) { b.hacer(); tui.requestRender(); }
					}
					return { handled: true };
				},
			};
		},
		{ overlay: true, overlayOptions: { anchor: "center", width: "80%", minWidth: 72, maxHeight: "100%", margin: 1 } },
	);
	setTimeout(() => pantalla?.requestRender(), 0);
}

export default function estadisticas(pi: ExtensionAPI): void {
	void pi;
	acciones().estadisticas = abrirPanel;
}
