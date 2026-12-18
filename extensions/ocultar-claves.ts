import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { CLAVE_OCULTA, redactSecrets } from "../memoriam/pi/private-redaction.js";

const AVISO =
	"Ocultaste una clave: no se mandó a la IA ni quedó en la conversación. Va en el .env de su conexión (0_Memoria\\conexiones\\<herramienta>\\.env); CREDENCIALES.md dice cómo.";

const cuantas = (antes: string, despues: string) =>
	(despues.split(CLAVE_OCULTA).length - 1) - (antes.split(CLAVE_OCULTA).length - 1);

export function ocultarEnValor<T>(valor: T): T {
	if (typeof valor === "string") return redactSecrets(valor) as T;
	if (Array.isArray(valor)) return valor.map((v) => ocultarEnValor(v)) as T;
	if (valor && typeof valor === "object") {
		const salida: Record<string, unknown> = {};
		for (const [k, v] of Object.entries(valor)) salida[k] = ocultarEnValor(v);
		return salida as T;
	}
	return valor;
}

export function ocultarEnMensaje(texto: string): { texto: string; ocultas: number } {
	const limpio = redactSecrets(texto);
	return { texto: limpio, ocultas: limpio === texto ? 0 : Math.max(1, cuantas(texto, limpio)) };
}

export default function ocultarClaves(pi: ExtensionAPI): void {
	pi.on("input", (evento, ctx) => {
		const { texto, ocultas } = ocultarEnMensaje(evento.text);
		if (!ocultas) return { action: "continue" };
		if (ctx.hasUI) ctx.ui.notify(ocultas > 1 ? AVISO.replace("una clave", `${ocultas} claves`) : AVISO, "warning");
		return { action: "transform", text: texto, images: evento.images };
	});

	pi.on("tool_result", (evento) => {
		const contenido = ocultarEnValor(evento.content);
		if (JSON.stringify(contenido) === JSON.stringify(evento.content)) return undefined;
		return {
			content: contenido,
			details: ocultarEnValor(evento.details),
			...(evento.structuredContent === undefined ? {} : { structuredContent: ocultarEnValor(evento.structuredContent) }),
		};
	});
}
