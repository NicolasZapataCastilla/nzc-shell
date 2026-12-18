import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import { acciones } from "../lib/acciones.ts";
import { cuentasEnTope } from "../lib/cupo.ts";
import { modo } from "../lib/modo.ts";
import { type Corrida, corridaNueva, decidir, MENSAJE_SIGUE, terminaEnPregunta } from "../lib/plan-solo.ts";

type Mensaje = { role?: string; content?: unknown };
const textoDe = (m: Mensaje | undefined): string =>
	typeof m?.content === "string" ? m.content : Array.isArray(m?.content) ? m.content.map((p: { type?: string; text?: string }) => (p?.type === "text" ? (p.text ?? "") : "")).join("") : "";

export default function planSolo(pi: ExtensionAPI): void {
	if (process.env.OA_SUBAGENTE === "1") return;
	let corrida: Corrida = { activa: false, pausada: false, vueltas: 0, tope: 0 };
	let ultimoTexto = "";
	let ctxActual: ExtensionContext | undefined;
	pi.on("session_shutdown", () => {
		ctxActual = undefined;
	});

	const sigue = (ctx: ExtensionContext) => {
		corrida.vueltas++;
		acciones().redibujarPanel?.();
		pi.sendMessage({ customType: "plan-sigue", content: MENSAJE_SIGUE, display: false }, ctx.isIdle() ? { triggerTurn: true } : { triggerTurn: true, deliverAs: "followUp" });
	};

	acciones().planSolo = {
		iniciar: () => {
			corrida = corridaNueva();
			acciones().redibujarPanel?.();
		},
		pausar: () => {
			if (!corrida.activa) return;
			corrida.pausada = true;
			acciones().redibujarPanel?.();
		},
		seguir: () => {
			const ctx = ctxActual;
			if (!ctx) return;
			corrida = { ...corrida, activa: true, pausada: false, vueltas: 0 };
			sigue(ctx);
		},
		estado: () => ({ ...corrida }),
	};

	pi.on("session_start", (_e, ctx) => {
		ctxActual = ctx;
		corrida = { activa: false, pausada: false, vueltas: 0, tope: 0 };
	});

	pi.on("agent_end", (evento) => {
		const mensajes = (evento as { messages?: Mensaje[] }).messages ?? [];
		ultimoTexto = textoDe([...mensajes].reverse().find((m) => m.role === "assistant"));
	});

	pi.on("agent_settled", (evento, ctx) => {
		ctxActual = ctx;
		if (!corrida.activa || corrida.pausada) return;
		const lista = acciones().tareas?.().lista ?? [];
		if (lista.length === 0) {
			corrida = { ...corrida, activa: false };
			return acciones().redibujarPanel?.();
		}
		const abiertas = lista.filter((t) => t.estado === "pending" || t.estado === "in_progress" || t.estado === "blocked");
		const proveedor = ctx.model?.provider;
		const d = decidir(corrida, {
			pendientes: abiertas.length,
			bloqueadas: abiertas.filter((t) => t.estado === "blocked").length,
			terminaEnPregunta: terminaEnPregunta(ultimoTexto),
			riesgo: acciones().riesgoFijado?.(),
			abortado: !!(evento as { aborted?: boolean }).aborted,
			modoPlan: modo() === "plan",
			cuentaEnTope: !!proveedor && cuentasEnTope().includes(proveedor),
		});
		if (d.sigue) return sigue(ctx);
		if (d.fin) corrida = { ...corrida, activa: false };
		else corrida = { ...corrida, pausada: true };
		acciones().redibujarPanel?.();
		if (d.motivo && ctx.hasUI) ctx.ui.notify(d.fin ? `✓ ${d.motivo}` : `⏸ ${d.motivo} Para seguir: ▶ en TAREAS.`, d.fin ? "info" : "warning");
	});
}
