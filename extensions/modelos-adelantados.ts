import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";
import { getBuiltinModels } from "@earendil-works/pi-ai/providers/all";
import { type ExtensionAPI, getAgentDir } from "@earendil-works/pi-coding-agent";
import { extensionesDePaquete } from "../lib/ayudante.ts";
import { conAdelantados, conCatalogoAlDia, leerCatalogoAlDia, traerCatalogoAlDia } from "../lib/modelos-adelantados.ts";

const PROVEEDOR = "claude-bridge";
const CLAVE_DEL_PUENTE = Symbol.for("claude-bridge:activeStreamSimple");

type Modelo = { id: string; name: string; [k: string]: unknown };
type FuncionesDelPuente = {
	buildModels: (m: Modelo[]) => Modelo[];
	applyLongContext: (m: Modelo[], ajustes: unknown) => Modelo[];
};
type ConfigDelPuente = { loadConfig: (cwd: string) => { provider?: { plan?: string; longContextExtraUsage?: boolean; forceTwoHundredK?: unknown } } };

export default async function (pi: ExtensionAPI) {
	const streamSimple = (globalThis as Record<symbol, unknown>)[CLAVE_DEL_PUENTE];
	if (typeof streamSimple !== "function") return;
	pi.on("session_start", (_evento, ctx) => {
		if (ctx.hasUI && process.env.PI_OFFLINE === undefined) void traerCatalogoAlDia(getAgentDir());
	});
	const catalogo = getBuiltinModels("anthropic") as unknown as Modelo[];
	const ampliado = conAdelantados(conCatalogoAlDia(catalogo, leerCatalogoAlDia(getAgentDir()).modelos) as Modelo[]);
	if (ampliado.length === catalogo.length) return;
	const entrada = extensionesDePaquete("pi-claude-bridge", getAgentDir())[0];
	if (!entrada) return;
	try {
		const carpeta = dirname(entrada);
		const modelos = (await import(pathToFileURL(join(carpeta, "models.ts")).href)) as FuncionesDelPuente;
		const config = (await import(pathToFileURL(join(carpeta, "config.ts")).href)) as ConfigDelPuente;
		const ajustes = config.loadConfig(process.cwd()).provider ?? {};
		const forzados = Array.isArray(ajustes.forceTwoHundredK) ? ajustes.forceTwoHundredK.filter((id): id is string => typeof id === "string") : undefined;
		const lista = modelos.applyLongContext(modelos.buildModels(ampliado), {
			plan: ajustes.plan ?? "pro",
			longContextExtraUsage: ajustes.longContextExtraUsage ?? false,
			forceTwoHundredK: forzados,
		});
		pi.registerProvider(PROVEEDOR, { baseUrl: "claude-bridge", apiKey: "not-used", api: "claude-bridge", models: lista, streamSimple } as never);
	} catch {}
}
