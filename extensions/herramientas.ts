import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import { acciones } from "../lib/acciones.ts";
import { activasCon, juegoDe, type Lugar, leerReparto, lugarDe, NOMBRE_LUGAR, propiasRegistradas } from "../lib/herramientas.ts";
import { alCambiarModo, modo } from "../lib/modo.ts";

const NUEVA = new Set(["startup", "new"]);

export default function herramientas(pi: ExtensionAPI): void {
	if (process.env.OA_SUBAGENTE === "1") return;
	let lugar: Lugar | undefined;

	const diferidas = () => new Set(pi.getAllTools().filter((h) => h.exposure === "deferred" || h.exposure === "codemode").map((h) => h.name));
	const existentes = () => new Set(pi.getAllTools().map((h) => h.name));

	const fijar = (cwd: string, nueva: boolean) => {
		const reparto = leerReparto();
		lugar = lugarDe(cwd);
		const activas = pi.getActiveTools();
		const juego = reparto ? juegoDe(reparto, lugar, modo() === "plan") : propiasRegistradas(pi.getAllTools());
		const despues = activasCon(activas, diferidas(), juego, existentes(), nueva && !!reparto);
		if (despues.length !== activas.length || despues.some((n, i) => n !== activas[i])) pi.setActiveTools(despues);
	};

	pi.on("session_start", (evento, ctx: ExtensionContext) => {
		fijar(ctx.cwd, NUEVA.has(evento.reason));
	});

	alCambiarModo(() => {
		const reparto = leerReparto();
		if (!reparto || modo() !== "plan") return;
		const activas = pi.getActiveTools();
		const faltan = reparto.modoPlan.filter((n) => !activas.includes(n) && existentes().has(n));
		if (faltan.length) pi.setActiveTools([...activas, ...faltan]);
	});

	acciones().lugar = () => {
		if (!lugar) return undefined;
		const activas = new Set(pi.getActiveTools());
		return { lugar: NOMBRE_LUGAR[lugar], diferidas: [...diferidas()].filter((n) => !activas.has(n)).sort() };
	};
}
