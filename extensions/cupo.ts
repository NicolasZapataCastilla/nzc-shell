import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import { callarAvisoDelPuente, claveRitmo, claveSaldo, claveVentana, type EstadoCupo, estadoDelCupo, leerCupo, motivoParaElModelo, ponerSenal, primeraVez, textoRitmo, textoSaldo, textoVentana, topesEnTexto } from "../lib/cupo.ts";
import { confirmar } from "../lib/selector.ts";
import { CUENTA_CLAUDE } from "../lib/cuentas/claude.ts";
import { consumoDe, consumos, vigilarConsumos } from "../lib/cuentas/consumo.ts";
import { vigilarLectores } from "../lib/cuentas/lectores.ts";

export default function cupo(pi: ExtensionAPI): void {
	if (process.env.OA_SUBAGENTE === "1") return;
	let ctxActual: ExtensionContext | undefined;
	let dejarDeVigilar: (() => void) | undefined;
	const siguioEn = new Set<string>();

	const estadoDe = (cuenta: string | undefined): EstadoCupo | undefined => {
		const c = cuenta ? consumoDe(cuenta) : undefined;
		return c ? estadoDelCupo(c, leerCupo()) : undefined;
	};

	const revisar = () => {
		const estados = consumos().map((c) => estadoDelCupo(c, leerCupo()));
		const ayudantes = estadoDe(CUENTA_CLAUDE);
		ponerSenal(ayudantes?.nivel === "tope", ayudantes?.nivel === "tope" ? motivoParaElModelo(ayudantes) : "", estados.filter((e) => e.nivel === "tope").map((e) => e.idCuenta));
		const ctx = ctxActual;
		if (!ctx?.hasUI) return;
		for (const e of estados) {
			for (const v of e.ventanas) {
				if (v.nivel !== "libre" && primeraVez(claveVentana(v))) ctx.ui.notify(textoVentana(v), v.nivel === "tope" ? "warning" : "info");
			}
			if (e.saldo && e.saldo.nivel !== "libre" && primeraVez(claveSaldo(e.saldo))) ctx.ui.notify(textoSaldo(e.saldo), e.saldo.nivel === "tope" ? "warning" : "info");
			if (e.ritmo && primeraVez(claveRitmo(e.ritmo))) ctx.ui.notify(textoRitmo(e.ritmo), "info");
		}
	};

	pi.on("session_start", (_evento, ctx) => {
		ctxActual = ctx;
		if (ctx.hasUI) callarAvisoDelPuente(ctx.ui as Parameters<typeof callarAvisoDelPuente>[0]);
		if (!dejarDeVigilar) {
			const dejarLectores = vigilarLectores(ctx.modelRegistry?.getAll?.() ?? []);
			const dejarCuentas = vigilarConsumos(() => revisar());
			dejarDeVigilar = () => {
				dejarLectores();
				dejarCuentas();
			};
		}
		revisar();
	});
	pi.on("session_shutdown", () => {
		dejarDeVigilar?.();
		dejarDeVigilar = undefined;
	});

	pi.on("tool_call", (evento) => {
		const e = estadoDe(CUENTA_CLAUDE);
		if (e?.nivel !== "tope") return undefined;
		const entrada = evento.input as { accion?: string; mensaje?: string };
		const automatico = evento.toolName === "delegar" || (evento.toolName === "sesiones" && (entrada.accion === "enviar" || (entrada.accion === "abrir" && !!entrada.mensaje?.trim())));
		return automatico ? { block: true, reason: motivoParaElModelo(e) } : undefined;
	});

	pi.on("input", async (evento, ctx) => {
		const e = estadoDe(ctx.model?.provider);
		if (e?.nivel !== "tope" || evento.streamingBehavior || evento.source === "extension") return { action: "continue" as const };
		const claves = [...e.ventanas.filter((v) => v.nivel === "tope").map((v) => claveVentana(v)), ...(e.saldo?.nivel === "tope" ? [claveSaldo(e.saldo)] : [])];
		if (claves.every((k) => siguioEn.has(k))) return { action: "continue" as const };
		const detalle = `${topesEnTexto(e)}.`;
		if (!ctx.hasUI || evento.source === "rpc") {
			if (ctx.hasUI) ctx.ui.notify(detalle, "warning");
			return { action: "handled" as const };
		}
		const seguir = await confirmar(ctx, `Cupo de ${e.cuenta} en el tope`, `${detalle}\n¿Enviar este pedido igual?`, { si: "Seguir", no: "Esperar" });
		if (!seguir) {
			ctx.ui.setEditorText(evento.text);
			ctx.ui.notify("Pedido en espera: tu texto quedó en el cuadro, sin enviar.", "info");
			return { action: "handled" as const };
		}
		for (const k of claves) siguioEn.add(k);
		return { action: "continue" as const };
	});
}
