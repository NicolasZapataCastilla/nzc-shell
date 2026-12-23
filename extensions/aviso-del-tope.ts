import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { avisoDelTope, frenoDelTope, leerTope } from "../lib/aviso-del-tope.ts";
import { vigilarSinAvance } from "../lib/sin-avance.ts";

export default function avisoDelTopeDelEncargo(pi: ExtensionAPI): void {
	const tope = leerTope(process.env.OA_TOPE);
	if (!tope) return;
	let gastados = 0;
	const vigia = vigilarSinAvance();
	pi.on("message_end", (evento) => {
		const m = evento.message as { role?: string; usage?: { totalTokens?: number } };
		if (m.role === "assistant") gastados += m.usage?.totalTokens ?? 0;
	});
	pi.on("tool_call", (evento) => {
		const reason = frenoDelTope(gastados, tope, evento.toolName) ?? vigia.frenar(evento.toolName, evento.input);
		return reason ? { block: true, reason } : undefined;
	});
	pi.on("tool_result", (evento) => {
		const text = [avisoDelTope(gastados, tope), vigia.anotar(evento.toolName, evento.input, evento.content)].filter(Boolean).join("");
		return text ? { content: [...evento.content, { type: "text" as const, text }] } : undefined;
	});
}
