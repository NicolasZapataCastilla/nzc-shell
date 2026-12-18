import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { tasarRespuesta } from "../lib/costo.ts";

export default function costo(pi: ExtensionAPI): void {
	pi.on("message_end", (evento, ctx) => {
		const tasado = tasarRespuesta(evento.message as Parameters<typeof tasarRespuesta>[0], (proveedor, modelo) => ctx.modelRegistry.find(proveedor, modelo)?.cost);
		return tasado ? { message: tasado as typeof evento.message } : undefined;
	});
}
