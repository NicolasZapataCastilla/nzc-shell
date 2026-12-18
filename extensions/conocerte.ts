import { basename, dirname } from "node:path";
import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import { acciones } from "../lib/acciones.ts";
import { leerDiseno } from "../lib/diseno.ts";
import { enEspanol } from "../lib/herramientas.ts";
import { debeOfrecerConocer, guardarSobreTi, marcarConocerOfrecido, notaConocer, TOPE_SOBRE_TI } from "../lib/persona.ts";
import { abiertaPorOtra } from "../lib/sesiones.ts";

const HERRAMIENTAS = ["sobre_ti", "revisar_reparto"];
export const PEDIDO_VISIBLE = "Quiero que nzc-shell me conozca.";

const responderAlModelo = (t: string) => ({ content: [{ type: "text" as const, text: t }], details: {} });

export default function conocerte(pi: ExtensionAPI): void {
	if (process.env.OA_SUBAGENTE === "1") return;
	let ctxActual: ExtensionContext | undefined;
	let pedida = false;

	const encender = () => {
		const activas = pi.getActiveTools();
		const faltan = HERRAMIENTAS.filter((h) => !activas.includes(h));
		if (faltan.length) pi.setActiveTools([...activas, ...faltan]);
	};

	const dePersona = (ctx: ExtensionContext) =>
		ctx.hasUI && basename(dirname(ctx.cwd)) !== "worktrees" && process.env.GENTLE_PI_AGENTS_CHILD !== "1" && !abiertaPorOtra(ctx.cwd, ctx.sessionManager.getSessionId());

	pi.registerTool({
		name: "sobre_ti",
		exposure: "deferred",
		label: "Sobre ti",
		description: enEspanol(
			"perfil de la persona, sobre ti",
			`Save what the person told you about themselves or confirmed (who they are, what they do, what they use this environment for, the tools they use), shown in MEMORIA → SOBRE TI and sent to you in every session. Rewrites the whole text: include what was there before that still holds. At most ${TOPE_SOBRE_TI} characters, in their language. Only facts they said or confirmed.`,
		),
		promptSnippet: "Save the person's profile (who they are and their purpose)",
		parameters: {
			type: "object",
			additionalProperties: false,
			required: ["texto"],
			properties: { texto: { type: "string", description: `The whole profile, compact, at most ${TOPE_SOBRE_TI} characters.` } },
		},
		async execute(_id, params) {
			const motivo = guardarSobreTi(String((params as { texto?: unknown }).texto ?? ""));
			if (motivo) return responderAlModelo(motivo);
			acciones().redibujarPanel?.();
			return responderAlModelo("Guardado: la persona lo ve y lo corrige en MEMORIA → SOBRE TI, y te llega en cada sesión.");
		},
	});

	pi.registerTool({
		name: "revisar_reparto",
		exposure: "deferred",
		label: "Revisar el reparto",
		description: enEspanol(
			"reparto de modelos, configuración inicial",
			"Open the setup window where the person reviews how much they want to spend and which model takes each role, choosing with clicks. Use it only after they agreed to review it. Nothing changes unless they save it there.",
		),
		promptSnippet: "Open the model split setup for the person to review",
		parameters: { type: "object", additionalProperties: false, properties: {} },
		async execute(_id, _params, _senal, _alActualizar, ctx) {
			const abrir = acciones().configuracion;
			if (!ctx.hasUI || !abrir) return responderAlModelo("This session has no screen for the setup window. Tell the person to open it from /ayuda → Modelos → Configuración inicial.");
			await abrir(ctx);
			return responderAlModelo("The setup window closed. Whatever the person saved there is now in effect; do not assume what they chose.");
		},
	});

	pi.on("session_start", (_e, ctx) => {
		ctxActual = ctx;
		pedida = false;
	});

	pi.on("before_agent_start", (_e, ctx) => {
		let cual: "primera" | "pedida" | undefined;
		if (pedida) {
			pedida = false;
			cual = "pedida";
		} else if (debeOfrecerConocer(!!leerDiseno().configuracionHecha) && dePersona(ctx)) {
			marcarConocerOfrecido();
			cual = "primera";
		}
		if (!cual) return undefined;
		encender();
		return { message: { customType: "conocerte", content: notaConocer(cual), display: false } };
	});

	acciones().conocerte = () => {
		const ctx = ctxActual;
		if (!ctx) return;
		marcarConocerOfrecido();
		pedida = true;
		encender();
		pi.sendUserMessage(PEDIDO_VISIBLE, ctx.isIdle() ? undefined : { deliverAs: "followUp" });
	};
}
