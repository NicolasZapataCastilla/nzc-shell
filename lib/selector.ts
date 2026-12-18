import { getSelectListTheme, type ExtensionContext } from "@earendil-works/pi-coding-agent";
import { SelectList, truncateToWidth, visibleWidth, wrapTextWithAnsi, type TuiMouseEvent } from "@earendil-works/pi-tui";
import { acciones } from "./acciones.ts";

const MARCA = "★ ";
const conMarcaPropia = (linea: string) => linea.replace(/^((?:\x1b\[[0-9;]*m)*)→ /, `$1${MARCA}`);

function anchoDeVentana(pedido: number, titulo: string, opciones: string[]): number {
	const contenido = Math.max(visibleWidth(titulo) + 6, ...opciones.map((o) => visibleWidth(o) + 8));
	const chat = acciones().anchoChat?.();
	const pantalla = (process.stdout.columns || 200) - 2;
	if (chat && chat > 0) return Math.max(30, Math.min(chat - 2, pantalla));
	return Math.max(30, Math.min(Math.max(pedido, contenido), pantalla));
}

export type OpcionesVentana = { ancho?: number; visibles?: number; detalle?: string[]; ajustar?: boolean };

const MAX_VISIBLES = 12;
const ANCHO = 52;

export function elegirConMouse(ctx: ExtensionContext, titulo: string, opciones: string[], actual?: string, ventana: OpcionesVentana = {}): Promise<string | undefined> {
	let pantalla: { requestRender(): void } | undefined;
	return ctx.ui.custom<string | undefined>(
		(tui, tema, _teclas, listo) => {
			pantalla = tui;
			const lista = new SelectList(
				opciones.map((o) => ({ value: o, label: o })),
				Math.min(ventana.visibles ?? MAX_VISIBLES, opciones.length),
				getSelectListTheme(),
			);
			const i = actual ? opciones.indexOf(actual) : -1;
			if (i >= 0) lista.setSelectedIndex(i);
			lista.onSelect = (item) => listo(item.value);
			lista.onCancel = () => listo(undefined);

			const detalle = ventana.detalle ?? [];
			let encima = 2 + detalle.length;
			const borde = (t: string) => tema.fg("borderAccent", t);
			const fila = (contenido: string, ancho: number) => {
				const corto = truncateToWidth(contenido, ancho - 4, "…");
				return borde("│ ") + corto + " ".repeat(Math.max(0, ancho - 4 - visibleWidth(corto))) + borde(" │");
			};

			const maximo = Math.min(ventana.visibles ?? MAX_VISIBLES, opciones.length);
			const temaLista = getSelectListTheme();
			let filas: number[] = [];
			let inicio = 0;
			const listaAjustada = (ancho: number): string[] => {
				const marcada = Math.max(0, opciones.indexOf(lista.getSelectedItem()?.value ?? ""));
				inicio = Math.max(0, Math.min(marcada - Math.floor(maximo / 2), opciones.length - maximo));
				const fin = Math.min(inicio + maximo, opciones.length);
				const salida: string[] = [];
				filas = [];
				for (let k = inicio; k < fin; k++) {
					const partes = wrapTextWithAnsi(opciones[k] ?? "", Math.max(1, ancho - 2));
					partes.forEach((parte, j) => {
						const prefijo = j === 0 && k === marcada ? MARCA : "  ";
						salida.push(k === marcada ? temaLista.selectedText(prefijo + parte) : prefijo + parte);
						filas.push(k);
					});
				}
				if (inicio > 0 || fin < opciones.length) {
					salida.push(temaLista.scrollInfo(`  (${marcada + 1}/${opciones.length})`));
					filas.push(-1);
				}
				return salida;
			};

			return {
				render(ancho: number): string[] {
					const interior = ventana.ajustar ? listaAjustada(ancho - 4) : lista.render(ancho - 4).map(conMarcaPropia);
					const lineas = detalle.flatMap((d) => (d.trim() ? wrapTextWithAnsi(d, ancho - 4) : [""]));
					encima = 2 + lineas.length;
					return [
						borde("╭" + "─".repeat(ancho - 2) + "╮"),
						fila(tema.bold(tema.fg("text", titulo)), ancho),
						...lineas.map((d) => fila(tema.fg("muted", d), ancho)),
						...interior.map((l) => fila(l, ancho)),
						fila(tema.fg("dim", "clic o Enter elige · Esc cierra"), ancho),
						borde("╰" + "─".repeat(ancho - 2) + "╯"),
					];
				},
				invalidate: () => lista.invalidate(),
				handleInput: (datos: string) => lista.handleInput(datos),
				handleMouse(evento: TuiMouseEvent) {
					let y = evento.y - encima;
					if (ventana.ajustar && evento.type !== "wheel") {
						const k = filas[y];
						if (k === undefined || k < 0) return { handled: true };
						y = k - inicio;
					}
					const r = lista.handleMouse({ ...evento, x: evento.x - 2, y, width: evento.width - 4, height: Math.max(0, evento.height - encima - 2) });
					return r ?? { handled: true };
				},
			};
		},
		{
			overlay: true,
			overlayOptions: {
				anchor: "bottom-right",
				get width() {
					return anchoDeVentana(ventana.ancho ?? ANCHO, titulo, opciones);
				},
				offsetY: -3,
				margin: 1,
			},
		},
	).then((elegido) => {
		setTimeout(() => pantalla?.requestRender(), 0);
		return elegido;
	});
}

export function elegir(ctx: ExtensionContext, titulo: string, opciones: string[], actual?: string): Promise<string | undefined> {
	if (ctx.mode !== "tui") return ctx.ui.select(titulo, opciones);
	const [primera = "", ...resto] = titulo.split("\n");
	const ancho = Math.min(96, Math.max(56, visibleWidth(primera) + 6, ...opciones.map((o) => visibleWidth(o) + 8), ...resto.map((l) => visibleWidth(l) + 6)));
	return elegirConMouse(ctx, primera, opciones, actual, { ancho, detalle: resto, visibles: opciones.length });
}

export function pedirTexto(ctx: ExtensionContext, titulo: string, ayuda?: string, opciones?: { signal?: AbortSignal }): Promise<string | undefined> {
	return ctx.ui.input(ayuda?.trim() ? `${titulo}\n${ayuda}` : titulo, ayuda, opciones);
}

export async function confirmar(ctx: ExtensionContext, titulo: string, mensaje: string, textos: { si?: string; no?: string; marcarNo?: boolean } = {}): Promise<boolean> {
	const si = textos.si ?? "Sí";
	const no = textos.no ?? "No";
	return (await elegir(ctx, `${titulo}\n${mensaje}`, [si, no], textos.marcarNo ? no : si)) === si;
}
