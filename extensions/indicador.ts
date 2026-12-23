import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import { acciones } from "../lib/acciones.ts";
import { type Etapa, etapaTras, textoDeEtapa } from "../lib/etapa.ts";

export default function indicador(pi: ExtensionAPI): void {
	let etapa: Etapa | undefined;
	let mostrado = "";
	const quieto = (ctx: ExtensionContext) => ctx.ui.setWorkingIndicator({ frames: [ctx.ui.theme.fg("accent", "●")] });
	const poner = (ctx: ExtensionContext) => {
		if (!ctx.hasUI || !etapa) return;
		const texto = textoDeEtapa(etapa, acciones().riesgoFijado?.());
		if (texto === mostrado) return;
		mostrado = texto;
		ctx.ui.setWorkingMessage(texto);
		acciones().redibujarPanel?.();
	};
	acciones().etapa = () => (etapa ? textoDeEtapa(etapa, acciones().riesgoFijado?.()) : undefined);
	pi.on("session_start", (_e, ctx) => {
		etapa = undefined;
		if (!ctx.hasUI) return;
		quieto(ctx);
		ctx.ui.setWorkingMessage("Trabajando");
	});
	pi.on("agent_start", (_e, ctx) => {
		etapa = "explorando";
		mostrado = "";
		if (ctx.hasUI) quieto(ctx);
		poner(ctx);
	});
	pi.on("tool_execution_start", (e, ctx) => {
		if (!etapa) return;
		etapa = etapaTras(etapa, e.toolName, e.args);
		poner(ctx);
	});
	pi.on("tool_execution_end", (_e, ctx) => poner(ctx));
	pi.on("agent_settled", () => {
		etapa = undefined;
		mostrado = "";
	});
}
