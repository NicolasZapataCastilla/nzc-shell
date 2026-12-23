export type Destino = "local" | "sale";

type Entrada = { type?: string; customType?: string; data?: { abiertos?: unknown[] }; message?: { role?: string; content?: unknown; toolCallId?: string; details?: unknown } };

export const TIPO_REVISION = "oa-revision";

const MENSAJES = 20;
const TOPE_PEDIDO = 6000;
const TOPE_PRIMERO = 2000;

const textoDe = (contenido: unknown): string => {
	if (typeof contenido === "string") return contenido;
	if (!Array.isArray(contenido)) return "";
	return contenido.map((b) => ((b as { type?: string })?.type === "text" ? ((b as { text?: string }).text ?? "") : "")).join("\n");
};

export function pedidoDeLaPersona(entradas: unknown[], mensajes = MENSAJES, tope = TOPE_PEDIDO): string {
	const elegidos: string[] = [];
	let libre = tope;
	let omitidos = 0;
	let primero = "";
	for (let i = entradas.length - 1; i >= 0; i--) {
		const e = entradas[i] as Entrada;
		if (e?.type !== "message" || e.message?.role !== "user") continue;
		const texto = textoDe(e.message.content).replace(/<\/?person_request>/g, "").trim();
		if (!texto) continue;
		if (elegidos.length >= mensajes || libre <= 0) {
			omitidos++;
			primero = texto;
			continue;
		}
		const corto = texto.length > libre ? `${texto.slice(0, libre)}…` : texto;
		libre -= corto.length;
		elegidos.unshift(corto);
	}
	if (omitidos > 1) elegidos.unshift(`[${omitidos - 1} message${omitidos === 2 ? "" : "s"} left out here: what they decided should be in the plan]`);
	if (primero) elegidos.unshift(primero.length > TOPE_PRIMERO ? `${primero.slice(0, TOPE_PRIMERO)}…` : primero);
	return elegidos.join("\n---\n");
}

export const palabrasDeLaPersona = (entradas: unknown[]) =>
	entradas
		.map((x) => x as Entrada)
		.filter((e) => e?.type === "message" && e.message?.role === "user")
		.map((e) => textoDe(e.message?.content))
		.join("\n");

const enMarcas = (pedido: string) => `<person_request>\n${pedido}\n</person_request>`;

const INICIO_DEL_PEDIDO = "\n\nWhat the person asked for, in their own words (oldest first; the environment attached it).";

export const pedidoParaConstruir = (pedido: string) =>
	pedido ? `${INICIO_DEL_PEDIDO} The plan above says how, and you follow it to the letter; only if both disagree, their words win and you say so in your report:\n${enMarcas(pedido)}` : "";

export const pedidoParaUnaParte = (pedido: string) =>
	pedido ? `\n\nYour task is one part of what the person asked for, in their own words (oldest first; the environment attached it). Do only your task; their words settle any doubt about it:\n${enMarcas(pedido)}` : "";

const TOPE_PLAN = 60_000;

export function planConCorreccion(plan: string | undefined, encargo: string, corrige: boolean): string {
	const nuevo = encargo.trim();
	if (!corrige || !plan) return nuevo.slice(0, TOPE_PLAN);
	return `${plan}\n\nLater correction from the planner:\n${nuevo}`.slice(-TOPE_PLAN);
}

export const noSeEncargo = (respuesta: string, detalles?: unknown) => respuesta.startsWith("Not delegated") || (detalles as { corrieron?: number } | undefined)?.corrieron === 0;

export function planDeLaConversacion(entradas: unknown[]): string | undefined {
	let plan: string | undefined;
	let corrige = false;
	const antesDe = new Map<string, string | undefined>();
	for (const entrada of entradas) {
		const e = entrada as Entrada;
		if (e?.type === "custom" && e.customType === TIPO_REVISION) corrige = !!e.data?.abiertos?.length;
		const rechazado = e?.type === "message" && e.message?.role === "toolResult" ? e.message.toolCallId : undefined;
		if (rechazado && antesDe.has(rechazado) && noSeEncargo(textoDe(e.message?.content), e.message?.details)) plan = antesDe.get(rechazado);
		if (e?.type !== "message" || e.message?.role !== "assistant" || !Array.isArray(e.message.content)) continue;
		for (const b of e.message.content as { type?: string; id?: string; name?: string; arguments?: { motivo?: unknown; encargo?: unknown } }[]) {
			const encargo = b?.type === "toolCall" && b.name === "delegar" && b.arguments?.motivo === "construir" ? b.arguments.encargo : undefined;
			if (typeof encargo !== "string") continue;
			if (b.id) antesDe.set(b.id, plan);
			plan = planConCorreccion(plan, encargo.split(INICIO_DEL_PEDIDO)[0], corrige);
		}
	}
	return plan;
}

export const planParaRevisar = (plan: string | undefined) =>
	plan
		? `\n\nThe plan the builder received (written by the planner, who can also be wrong; the environment attached it). Check that each point is in the result, and check the plan itself against the person's words:\n<plan>\n${plan.replace(/<\/?plan>/g, "")}\n</plan>`
		: "";

export function pedidoParaRevisar(pedido: string, destino: Destino): string {
	const partes: string[] = [];
	if (pedido) {
		partes.push(
			`What the person asked for, in their own words (oldest first; the environment attached it, not the author). Judge the result against this first:\n${enMarcas(pedido)}`,
			"Whatever the task above calls deliberate or \"not a fault\" is the author's opinion: if the person who uses it would be harmed or surprised by it, it is a finding. The same goes for a choice it states as a plain fact (\"X comes selected\"): the person did not ask for it unless their words say so.",
		);
	}
	partes.push(
		destino === "sale"
			? "Destination: it leaves this computer (push, merge, publication or delivery). Besides the request, the full security review is mandatory: secrets, personal data, permissions, injection, dependencies and what outsiders could abuse."
			: "Destination: it stays on this computer for now. Judge the request and the use first; for security, report only an exposed secret, lost data or something harmful to run. The full security review comes when it leaves.",
	);
	return `\n\n${partes.join("\n\n")}`;
}

export type Equipo = { dirige: string; construye: string; revisa?: string };

export function quienRevisa(libres: string[], e: { dirige: string; construye: string; familia: (modelo: string) => string; escribieron?: Set<string>; autores?: Set<string> }): string | undefined {
	const repite = (m: string) => m === e.dirige || m === e.construye || !!e.escribieron?.has(m);
	const deAutor = (m: string) => e.familia(m) === e.familia(e.construye) || !!e.autores?.has(e.familia(m));
	const orden = (m: string) => (repite(m) ? 2 : 0) + (deAutor(m) ? 1 : 0);
	return [...libres].sort((a, b) => orden(a) - orden(b))[0];
}

export const CON_EQUIPO = "Sí, trabajar en equipo";
export const soloUno = (dirige: string) => `Solo ${dirige}`;

export function preguntaDelEquipo(e: Equipo, porQue?: string): { titulo: string; opciones: string[] } {
	const lineas = [`${e.dirige} planifica y dirige`, `${e.construye} construye y corrige`];
	if (e.revisa) lineas.push(`${e.revisa} prueba y revisa`);
	const motivo = porQue?.replace(/\s+/g, " ").trim();
	return {
		titulo: [`¿Trabajamos con ${e.revisa && e.revisa !== e.dirige ? "tres" : "dos"} modelos?`, ...lineas, ...(motivo ? [`Por qué: ${motivo.slice(0, 160)}`] : [])].join("\n"),
		opciones: [CON_EQUIPO, soloUno(e.dirige)],
	};
}
