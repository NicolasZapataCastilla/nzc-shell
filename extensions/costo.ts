import { type ExtensionAPI, getAgentDir } from "@earendil-works/pi-coding-agent";
import { tasarRespuesta } from "../lib/costo.ts";
import { preciosAlDia } from "../lib/modelos-adelantados.ts";

export default function costo(pi: ExtensionAPI): void {
	pi.on("message_end", (evento, ctx) => {
		const tasado = tasarRespuesta(evento.message as Parameters<typeof tasarRespuesta>[0], preciosAlDia((proveedor, modelo) => ctx.modelRegistry.find(proveedor, modelo)?.cost, getAgentDir()));
		return tasado ? { message: tasado as typeof evento.message } : undefined;
	});
}
