import { basename, dirname } from "node:path";
import type { ExtensionAPI, ExtensionCommandContext, ExtensionContext } from "@earendil-works/pi-coding-agent";
import { acciones } from "../lib/acciones.ts";
import { preguntarModoSiFalta } from "../lib/modo.ts";
import { type IdPaso, leerPrimerosPasos, type PasoInicial } from "../lib/primeros-pasos.ts";
import { faltaFirma, gitInstalado } from "../lib/puntos.ts";
import { elegir } from "../lib/selector.ts";
import { abiertaPorOtra } from "../lib/sesiones.ts";

export const EMPEZAR = "Empezar";
export const AHORA_NO = "Ahora no";
export const CREAR_PROYECTO = "Crear mi primer proyecto";
const VENTANA_CONOCER = [
	"que nzc-shell te conozca",
	"Unas preguntas cortas en el chat: quién eres, para qué lo usas y qué herramientas tienes. Así te ayuda mejor en todos tus proyectos.",
	"Lo ves, lo corriges o lo borras en MEMORIA → SOBRE TI. Usa un poco del cupo de tu cuenta.",
	"",
].join("\n");
const VENTANA_PROYECTO = [
	"Último paso: crea tu primer proyecto",
	"Un proyecto junta en un lugar tus archivos, lo que la IA recuerda de ese trabajo y sus metas. Eliges si es de un solo trabajo o con partes que se unen.",
	"",
].join("\n");
const RELEER_MS = 5000;

const dePersona = (ctx: ExtensionContext) =>
	ctx.mode === "tui" && basename(dirname(ctx.cwd)) !== "worktrees" && process.env.GENTLE_PI_AGENTS_CHILD !== "1" && !abiertaPorOtra(ctx.cwd, ctx.sessionManager.getSessionId());

export default function primerosPasos(pi: ExtensionAPI, preguntar: typeof elegir = elegir): void {
	if (process.env.OA_SUBAGENTE === "1") return;
	let ctxActual: ExtensionContext | undefined;
	let leidos: PasoInicial[] = [];
	let leidosEn = 0;
	let firma: boolean | undefined;

	const mirarFirma = async () => {
		firma = (await gitInstalado()) ? !(await faltaFirma()) : undefined;
		leidosEn = 0;
	};
	const lista = (): PasoInicial[] => {
		if (!ctxActual) return [];
		if (Date.now() - leidosEn > RELEER_MS) {
			leidos = leerPrimerosPasos(firma);
			leidosEn = Date.now();
		}
		return leidos;
	};
	const falta = (id: IdPaso) => lista().some((p) => p.id === id && !p.hecho);

	const hacer = async (id: IdPaso) => {
		const ctx = ctxActual;
		if (!ctx) return;
		if (id === "modelos") await acciones().configuracion?.(ctx);
		else if (id === "proyectos") await acciones().pedirEspacioDeProyectos?.(ctx);
		else if (id === "acompanar") acciones().memoria?.acompanar();
		else if (id === "permisos") await preguntarModoSiFalta((titulo, opciones, actual) => preguntar(ctx, titulo, opciones, actual));
		else if (id === "firma") await acciones().pedirFirma?.(ctx);
		else if (id === "proyecto") acciones().comando?.("/proyecto");
		else if (id === "recorrido") await acciones().guia?.(ctx as ExtensionCommandContext);
		else acciones().conocerte?.();
		acciones().redibujarPanel?.();
	};

	acciones().primerosPasos = {
		lista,
		releer: () => {
			leidosEn = 0;
			if (firma === false) void mirarFirma();
		},
		hacer: (id) => void hacer(id),
	};

	pi.on("session_start", (evento, ctx) => {
		ctxActual = dePersona(ctx) ? ctx : undefined;
		leidosEn = 0;
		if (ctxActual) void mirarFirma();
		if (!ctxActual || (evento.reason !== "startup" && evento.reason !== "new")) return;
		acciones().conocerteEnCurso = (async () => {
			await new Promise((r) => setTimeout(r, 400));
			await acciones().configuracionEnCurso;
			await acciones().guiaEnCurso;
			leidosEn = 0;
			if (ctxActual !== ctx || falta("modelos") || falta("acompanar")) return;
			if (falta("conocerte")) {
				const cual = falta("proyecto") ? "Penúltimo paso" : "Último paso";
				if ((await preguntar(ctx, `${cual}: ${VENTANA_CONOCER}`, [EMPEZAR, AHORA_NO], EMPEZAR)) === EMPEZAR) return acciones().conocerte?.();
				acciones().recienConfigurado = false;
			} else if (falta("proyecto")) {
				if ((await preguntar(ctx, VENTANA_PROYECTO, [CREAR_PROYECTO, AHORA_NO], CREAR_PROYECTO)) === CREAR_PROYECTO) return void acciones().comando?.("/proyecto");
			} else return;
			ctx.ui.notify("Queda pendiente en PRIMEROS PASOS, en la pestaña MAIN.", "info");
		})().finally(() => {
			acciones().conocerteEnCurso = undefined;
		});
	});
}
