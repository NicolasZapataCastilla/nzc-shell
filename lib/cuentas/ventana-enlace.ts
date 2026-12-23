import type { ExtensionContext } from "@earendil-works/pi-coding-agent";
import { Input, matchesKey, truncateToWidth, visibleWidth, wrapTextWithAnsi, type TuiMouseEvent } from "@earendil-works/pi-tui";
import { alPortapapeles } from "../portapapeles.ts";
import { pedirTexto } from "../selector.ts";

export type PedidoConEnlace = { enlace: () => string | undefined; signal?: AbortSignal; campo?: boolean };

export const BOTON_COPIAR = "[ Copiar enlace ]";

const hastaElFinal = (signal?: AbortSignal) =>
	new Promise<undefined>((listo) => {
		if (signal?.aborted) listo(undefined);
		else signal?.addEventListener("abort", () => listo(undefined), { once: true });
	});

export function pedirConEnlace(ctx: ExtensionContext, titulo: string, o: PedidoConEnlace): Promise<string | undefined> {
	if (o.signal?.aborted) return Promise.resolve(undefined);
	if (ctx.mode !== "tui") return o.campo ? pedirTexto(ctx, titulo, undefined, { signal: o.signal }) : hastaElFinal(o.signal);
	const [primera = "", ...resto] = titulo.split("\n");
	return ctx.ui.custom<string | undefined>(
		(tui, tema, _teclas, listo) => {
			const campo = o.campo ? new Input() : undefined;
			let estado = "";
			let filaBoton = -1;
			let filaCampo = -1;
			const alCerrar = () => listo(undefined);
			o.signal?.addEventListener("abort", alCerrar, { once: true });
			const decir = (texto: string) => {
				estado = texto;
				tui.requestRender();
			};
			const copiar = () => {
				const enlace = o.enlace();
				if (!enlace) return decir(tema.fg("warning", "El enlace todavía no llega: prueba en un momento."));
				alPortapapeles(enlace).then(
					() => decir(tema.fg("success", "✓ Copiado: pégalo en tu navegador")),
					() => decir(tema.fg("warning", "No se pudo copiar: selecciónalo en el chat.")),
				);
			};
			return {
				get focused() {
					return campo?.focused ?? false;
				},
				set focused(valor: boolean) {
					if (campo) campo.focused = valor;
				},
				render(ancho: number): string[] {
					const interior = Math.max(1, ancho - 2);
					const borde = tema.fg("borderAccent", "─".repeat(ancho));
					const parrafo = (texto: string) => wrapTextWithAnsi(texto, interior).map((l) => ` ${l}`);
					const lineas = [borde, ...parrafo(tema.bold(tema.fg("accent", primera))), ...resto.flatMap((l) => parrafo(tema.fg("text", l))), ""];
					filaBoton = lineas.length;
					lineas.push(truncateToWidth(` ${tema.bold(tema.fg("accent", BOTON_COPIAR))}  ${estado}`, ancho, "…"), "");
					if (campo) {
						filaCampo = lineas.length;
						lineas.push(...campo.render(ancho), "");
					}
					lineas.push(...parrafo(tema.fg("dim", campo ? "Enter envía lo que pegaste · Esc cancela" : "Se cierra sola al terminar · Esc cancela")), borde);
					return lineas;
				},
				invalidate: () => campo?.invalidate(),
				handleInput(datos: string) {
					if (matchesKey(datos, "escape")) listo(undefined);
					else if (matchesKey(datos, "enter") || datos === "\n") {
						if (campo?.getValue().trim()) listo(campo.getValue());
						else copiar();
					} else campo?.handleInput(datos);
				},
				handleMouse(evento: TuiMouseEvent) {
					if (evento.type === "click" && evento.y === filaBoton && evento.x >= 1 && evento.x <= visibleWidth(BOTON_COPIAR)) copiar();
					else if (campo && evento.y === filaCampo) campo.handleMouse({ ...evento, y: 0, height: 1 });
					return evento.type === "wheel" ? undefined : { handled: true, focus: evento.type === "press" };
				},
				dispose: () => o.signal?.removeEventListener("abort", alCerrar),
			};
		},
		{ blocked: { kind: "question", message: primera } },
	);
}
