import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { Text } from "@earendil-works/pi-tui";
import { cambiosDeLaCarpeta, clasificar, informeDeRiesgo } from "../lib/riesgo.ts";
import { avisoParaElAgente, type Fijado, guardadoActual, informeFijado, revisarCarpeta } from "../lib/riesgo-fijado.ts";
import { enEspanol } from "../lib/herramientas.ts";
import { acciones } from "../lib/acciones.ts";
import { avisoDeListaCompleta, cambiaArchivos, cuentaDeLaLista, esLaNota, esRamaDePropositos, exigePlan, listaDe, motivoDelFreno, planDe, raizDeTrabajo } from "../lib/guarda-plan.ts";
import { arbolDe, frenoDelRecibo, operacionDe, pideRecibo, type Recibo } from "../lib/recibo.ts";
import { contextoDelEncargo, diferenciaEntre, fotoDeLaRevision, proyectoCambiadoEnLaRevision, encargoDeLaSegundaPasada, frenoDeLaPasada, graves, leerHallazgos, type Revision, resumenDeLaPasada, revisionNueva } from "../lib/hallazgos.ts";
import { leerContrato } from "../lib/contrato.ts";
import { relative, resolve } from "node:path";

const PARAMETROS = {
	type: "object",
	additionalProperties: false,
	properties: {
		base: { type: "string", description: "What to compare with (a commit, branch or HEAD~n). Default: HEAD, so uncommitted and untracked changes count." },
	},
} as const;

const ESCRIBEN = new Set(["write", "edit", "bash"]);
const TIPO = "oa-riesgo-fijado";
const TIPO_RECIBO = "oa-recibo";
const TIPO_REVISION = "oa-revision";

export default function riesgo(pi: ExtensionAPI): void {
	let fijado: Fijado | undefined;
	let recibo: Recibo | undefined;
	let revision: Revision = revisionNueva();
	let carpeta: string | undefined;
	let baseDelInicio: string | undefined;
	acciones().riesgoFijado = () => fijado?.nivel;

	pi.on("session_start", (_e, ctx) => {
		carpeta = ctx.cwd;
		fijado = undefined;
		recibo = undefined;
		revision = revisionNueva();
		baseDelInicio = guardadoActual(ctx.cwd);
		for (const e of ctx.sessionManager.getEntries()) {
			const x = e as { type?: string; customType?: string; data?: (Fijado & Recibo & Revision) & { carpeta?: string } };
			if (x.type !== "custom" || x.data?.carpeta !== ctx.cwd) continue;
			if (x.customType === TIPO && x.data.nivel) fijado = x.data;
			if (x.customType === TIPO_RECIBO && x.data.arbol) recibo = x.data;
			if (x.customType === TIPO_REVISION && typeof x.data.pasadas === "number") revision = x.data;
		}
	});

	pi.on("tool_result", (evento, ctx) => {
		if (!ESCRIBEN.has(evento.toolName) || evento.isError) return;
		if (carpeta !== ctx.cwd) {
			carpeta = ctx.cwd;
			fijado = undefined;
			recibo = undefined;
			revision = revisionNueva();
			baseDelInicio = guardadoActual(ctx.cwd);
		}
		let r: ReturnType<typeof revisarCarpeta>;
		try {
			r = revisarCarpeta(ctx.cwd, fijado, baseDelInicio);
		} catch {
			return;
		}
		if (r.cambio === "igual" || !r.fijado) return;
		fijado = r.fijado;
		pi.appendEntry(TIPO, { ...fijado, carpeta: ctx.cwd });
		return { content: [...evento.content, { type: "text" as const, text: avisoParaElAgente(fijado, r.cambio) }] };
	});

	let fotoAntesDeLaRevision: string | undefined;
	pi.on("tool_result", (evento, ctx) => {
		if (evento.toolName !== "delegar" || (evento.input as { motivo?: unknown })?.motivo !== "verificar") return;
		const antes = fotoAntesDeLaRevision;
		fotoAntesDeLaRevision = undefined;
		if (evento.isError) return;
		const cambiado = proyectoCambiadoEnLaRevision(antes, fotoDeLaRevision(ctx.cwd));
		if (cambiado) return { content: [...evento.content, { type: "text" as const, text: cambiado }] };
		const informe = evento.content.map((x) => (x.type === "text" ? x.text : "")).join("\n");
		const raiz = raizDeTrabajo(ctx.cwd) ?? ctx.cwd;
		const nota = (t: string) => ({ content: [...evento.content, { type: "text" as const, text: t }] });
		if (leerContrato(informe)?.estado !== "done") return nota("[ODD] Unverified: the verifier did not finish (its RESULT block is not \"done\"). No receipt taken.");
		const lectura = leerHallazgos(informe, raiz);
		if (!lectura.bloque) return nota(resumenDeLaPasada(lectura, []));
		const frenan = graves(lectura);
		if (revision.abiertos.length) revision.intentos++;
		revision.pasadas++;
		const arbol = arbolDe(ctx.cwd);
		const textos = [resumenDeLaPasada(lectura, frenan)];
		if (frenan.length) {
			if (!revision.primera && arbol) revision.primera = { arbol, ...diferenciaEntre(raiz, fijado?.base ?? "HEAD", arbol) };
			revision.abiertos = frenan.map(({ problemas: _p, opinion: _o, ...h }) => h);
		} else {
			revision.abiertos = [];
			if (arbol) {
				recibo = { arbol, nivel: fijado?.nivel ?? "casi nada", veredicto: lectura.hallazgos.length ? "pass with concerns" : "pass", cuando: Date.now() };
				pi.appendEntry(TIPO_RECIBO, { ...recibo, carpeta: ctx.cwd });
				textos.push(`[ODD] Review receipt taken for exactly the current changes (tree ${arbol.slice(0, 7)}). A later change needs a new review.`);
			}
		}
		pi.appendEntry(TIPO_REVISION, { ...revision, carpeta: ctx.cwd });
		return nota(textos.join("\n"));
	});

	pi.on("tool_call", (evento, ctx) => {
		if (evento.toolName === "delegar" && (evento.input as { motivo?: unknown })?.motivo === "verificar") fotoAntesDeLaRevision = fotoDeLaRevision(ctx.cwd);
		if (evento.toolName === "delegar" && (evento.input as { motivo?: unknown })?.motivo === "verificar" && carpeta === ctx.cwd) {
			const raiz = raizDeTrabajo(ctx.cwd) ?? ctx.cwd;
			const ahora = revision.primera ? arbolDe(ctx.cwd) : undefined;
			const freno = frenoDeLaPasada(revision, revision.primera && ahora ? diferenciaEntre(raiz, revision.primera.arbol, ahora) : undefined);
			if (freno) return { block: true, reason: freno };
			const entrada = evento.input as { encargo?: unknown };
			const nota = planDe(raiz)?.nota.ruta;
			const contexto = contextoDelEncargo({ nota: nota ? relative(raiz, nota).replace(/\\/g, "/") : undefined, base: fijado?.base });
			if (typeof entrada.encargo === "string") entrada.encargo += contexto + encargoDeLaSegundaPasada(revision);
		}
		if (!fijado || carpeta !== ctx.cwd) return;
		if (exigePlan(fijado.nivel, fijado.nivel === "caro" && esRamaDePropositos(ctx.cwd)) && cambiaArchivos(evento.toolName, evento.input) && !esLaNota(evento.toolName, evento.input, ctx.cwd)) {
			const raiz = raizDeTrabajo(ctx.cwd);
			const plan = raiz ? planDe(raiz) : undefined;
			if (raiz && !(plan && !plan.faltas.length)) return { block: true, reason: motivoDelFreno(fijado.nivel, plan, raiz) };
		}
		const op = operacionDe(evento.toolName, evento.input);
		if (!op || !pideRecibo(fijado.nivel, op)) return;
		const freno = frenoDelRecibo(fijado.nivel, op, recibo, recibo ? arbolDe(ctx.cwd) : undefined);
		if (freno) return { block: true, reason: freno };
	});

	const sinMarcarAntes = new Map<string, { ruta: string; antes: number }>();
	pi.on("tool_call", (evento, ctx) => {
		if (!esLaNota(evento.toolName, evento.input, ctx.cwd)) return;
		const ruta = resolve(ctx.cwd, (evento.input as { path: string }).path);
		sinMarcarAntes.set(evento.toolCallId, { ruta, antes: cuentaDeLaLista(listaDe(ruta)).sinMarcar });
	});
	pi.on("tool_result", (evento, ctx) => {
		const escrita = sinMarcarAntes.get(evento.toolCallId);
		if (!escrita) return;
		sinMarcarAntes.delete(evento.toolCallId);
		if (evento.isError || !escrita.antes) return;
		const ahora = cuentaDeLaLista(listaDe(escrita.ruta));
		if (!ahora.tareas || ahora.sinMarcar) return;
		const nivel = carpeta === ctx.cwd ? fijado?.nivel : undefined;
		const pideRevision = !!nivel && pideRecibo(nivel, "cerrar el propósito") && !(recibo && recibo.arbol === arbolDe(ctx.cwd));
		const raiz = raizDeTrabajo(ctx.cwd) ?? ctx.cwd;
		const nota = relative(raiz, escrita.ruta).replace(/\\/g, "/");
		const texto = avisoDeListaCompleta({ nota, nivel: nivel ?? "casi nada", pideRevision, enRama: esRamaDePropositos(ctx.cwd) });
		return { content: [...evento.content, { type: "text" as const, text: texto }] };
	});

	pi.registerTool({
		name: "riesgo",
		exposure: "deferred",
		label: "Riesgo",
		description: enEspanol("riesgo, nivel de consecuencia",
			"Consequence level of the current changes (trivial, annoying, costly or irreversible), computed in code from paths and added content, with what the ODD matrix requires (plan and review), and the level fixed for this work, which only goes up. Read-only. Use it at ODD step 4 instead of guessing the level."),
		promptSnippet: "Classify the consequence level of the current changes",
		parameters: PARAMETROS,
		renderCall(_args, theme) {
			return new Text(theme.fg("toolTitle", "⚖ riesgo"), 0, 0);
		},
		renderResult(resultado, opciones, theme) {
			const texto = resultado.content.map((x) => (x.type === "text" ? x.text : "")).join("\n");
			return new Text(opciones.expanded ? texto : theme.fg("muted", texto.split("\n")[0] ?? ""), 0, 0);
		},
		async execute(_id, params, _senal, _alActualizar, ctx) {
			const responder = (t: string) => ({ content: [{ type: "text" as const, text: t }], details: {} });
			try {
				const actual = clasificar(cambiosDeLaCarpeta(ctx.cwd, params.base ?? fijado?.base ?? "HEAD"));
				const conFijado = carpeta === ctx.cwd ? informeFijado(fijado, actual) : "";
				return responder([conFijado, informeDeRiesgo(actual)].filter(Boolean).join("\n"));
			} catch (e) {
				return responder(`Unverified: could not read the Git changes in this folder (${String((e as Error)?.message ?? e).split("\n")[0]}).`);
			}
		},
	});
}
