import type { ExtensionContext } from "@earendil-works/pi-coding-agent";
import { elegir, pedirTexto } from "../selector.ts";
import { conectarLocalConPi, desconectarConPi, elegirYConectar, runtimeDe, type OpcionPropia, type ResultadoDeConectar, type TipoDeEntrada, type VentanasDeEntrada } from "./conectar-con-pi.ts";
import { pedirConEnlace } from "./ventana-enlace.ts";

export { OTRO_PROVEEDOR, type OpcionPropia, type ResultadoDeConectar } from "./conectar-con-pi.ts";

export const ventanasDe = (ctx: ExtensionContext): VentanasDeEntrada => ({
	elegir: (titulo, opciones, actual) => elegir(ctx, titulo, opciones, actual),
	pedir: (titulo, signal) => pedirTexto(ctx, titulo, undefined, { signal }),
	conEnlace: (titulo, o) => pedirConEnlace(ctx, titulo, o),
	avisar: (texto, tipo = "info") => ctx.ui.notify(texto, tipo),
});

export function conectarCuenta(ctx: ExtensionContext, titulo: string, o: { tipo?: TipoDeEntrada; propias?: OpcionPropia[]; volver?: boolean } = {}): Promise<ResultadoDeConectar> {
	return elegirYConectar(runtimeDe(ctx.modelRegistry), ventanasDe(ctx), titulo, o);
}

export function desconectarCuenta(ctx: ExtensionContext, titulo: string) {
	return desconectarConPi(runtimeDe(ctx.modelRegistry), ventanasDe(ctx), titulo);
}

export function conectarLocal(ctx: ExtensionContext) {
	return conectarLocalConPi(runtimeDe(ctx.modelRegistry), ventanasDe(ctx));
}
