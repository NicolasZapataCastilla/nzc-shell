export type UsoDelContexto = { tokens: number | null; contextWindow?: number | null } | undefined;
export type Motivado = { motivo: string; pidio?: string; riesgo?: string; destino?: "local" | "sale" };
export type Situacion = { palabras: string; uso?: UsoDelContexto };

const TOPE_DE_CONTEXTO = 150_000;
const PISO_DE_CONTEXTO = 40_000;
const PARTE_DE_LA_VENTANA = 0.15;
const LARGO_DE_UN_RIESGO = 12;

const plano = (t: string) =>
	t
		.normalize("NFD")
		.replace(/\p{M}/gu, "")
		.toLowerCase()
		.replace(/[^\p{L}\p{N}]+/gu, " ")
		.trim();

const NOMBRA_UN_MODELO = /(?<!\b(?:sobre|acerca de|de|del|para|contra|about|of|for|on)(?: (?:el|la|los|las|un|una|the|a))? )\b(chatgpt|gpt|codex|openai|claude|opus|sonnet|deepseek|gemini|qwen|kimi|glm|llama|mistral)\b/;
const PIDE_VARIOS = /\b(equipo|modelos?|ayudantes?|subagentes?|agentes?|deleg\w*|trabajador(?:es)?|verificador(?:es)?|explorador(?:es)?|revisor(?:es)?|revis\w*|verifi\w*|paralelo|team|models?|agents?|helpers?|review\w*|workers?|parallel)\b/;

const NIEGA = /\b(no|ni|nunca|jamas|tampoco|sin|not|never|without|dont|don t)\b/;
const PARTE_LAS_IDEAS = /[.,;:!?¡¿()\n]+|\s(?:y|e|pero|sino|mejor|and|but)\s/i;
const ideas = (t: string) => t.split(PARTE_LAS_IDEAS).map(plano).filter(Boolean);

function pide(cita: string, palabras: string, busca: RegExp): boolean {
	const dichas = ideas(palabras);
	return ideas(cita).some((idea) => {
		const donde = busca.exec(idea)?.index;
		if (donde === undefined) return false;
		const enteras = dichas.filter((d) => ` ${d} `.includes(` ${idea} `));
		return (enteras.length ? enteras : [idea]).some((d) => !NIEGA.test(d.slice(0, Math.max(0, d.indexOf(idea)) + donde)));
	});
}

const nombra = (cita: string, palabras: string, lista: RegExp) => pide(cita, palabras, lista) || pide(cita, palabras, NOMBRA_UN_MODELO);

export function loPidioLaPersona(cita: string | undefined, palabras: string): boolean {
	const c = plano(cita ?? "");
	return c.length >= 4 && ` ${plano(palabras)} `.includes(` ${c} `) && nombra(cita!, palabras, PIDE_VARIOS);
}

const NOMBRA_A_OTRO = /\b(trabajador(?:es)?|ayudantes?|subagentes?|deleg\w*|otr[oa]s? (?:modelos?|agentes?|ia)|workers?|helpers?|subagents?|(?:an)?other (?:models?|agents?))\b/;

export function nombraAOtro(cita: string | undefined, palabras: string): boolean {
	return loPidioLaPersona(cita, palabras) && nombra(cita!, palabras, NOMBRA_A_OTRO);
}

export type Nombrado = { familia: string; palabra: string };
const FAMILIA_DE_LA_PALABRA: Readonly<Record<string, string>> = { chatgpt: "gpt", codex: "gpt", openai: "gpt", opus: "claude", sonnet: "claude" };
const HACE = /\b(ha[gc]\w*|haz\w*|constru\w*|escrib\w*|program\w*|cre[ae]\w*|arm[ae]\w*|desarroll\w*|do|does|build\w*|writ\w*|mak\w*|cod\w*)\b/;
const REVISA = /\b(revis\w*|verifi\w*|comprueb\w*|comprob\w*|review\w*|check\w*|verify\w*)\b/;
const PLANEA = /\b(planifi\w*|plane\w*|dirij\w*|dirig\w*|plan\w*)\b/;

export function modeloNombrado(cita: string | undefined, palabras: string, papel: "hace" | "revisa"): Nombrado | undefined {
	if (!loPidioLaPersona(cita, palabras)) return undefined;
	const nombradas = ideas(cita!)
		.filter((idea) => pide(idea, palabras, NOMBRA_UN_MODELO))
		.map((idea) => ({ idea, palabra: NOMBRA_UN_MODELO.exec(idea)![1]! }));
	const posibles = papel === "revisa" ? nombradas.filter((n) => REVISA.test(n.idea)) : nombradas.filter((n) => !REVISA.test(n.idea) && !PLANEA.test(n.idea));
	const seguras = papel === "hace" && posibles.some((n) => HACE.test(n.idea)) ? posibles.filter((n) => HACE.test(n.idea)) : posibles;
	const distintas = [...new Set(seguras.map((n) => n.palabra))];
	return distintas.length === 1 ? { familia: FAMILIA_DE_LA_PALABRA[distintas[0]!] ?? distintas[0]!, palabra: distintas[0]! } : undefined;
}

export function topeDelContexto(ventana?: number | null): number {
	if (!ventana || ventana <= 0) return TOPE_DE_CONTEXTO;
	return Math.min(TOPE_DE_CONTEXTO, Math.max(PISO_DE_CONTEXTO, Math.floor(ventana * PARTE_DE_LA_VENTANA)));
}

export const contextoLleno = (uso: UsoDelContexto) => typeof uso?.tokens === "number" && uso.tokens >= topeDelContexto(uso.contextWindow);

const HAZLO_TU = "Do it yourself in this conversation, now; do not retry and do not ask the person about it.";

export function motivoSinSustento(p: Motivado, s: Situacion): string | undefined {
	const pedido = loPidioLaPersona(p.pidio, s.palabras);
	if (pedido) return undefined;
	const citaMala = p.pidio?.trim() ? " pidio must be the person's exact words from this conversation asking for helpers, several models or a review; what you gave is not that." : "";
	if (p.motivo === "construir") return `a helper builds only when the person asked for it: you have the context and the judgment, and a cheaper builder comes out worse and costs more.${citaMala} ${HAZLO_TU}`;
	if (p.motivo === "contexto" && !contextoLleno(s.uso)) {
		const van = typeof s.uso?.tokens === "number" ? `it has ${s.uso.tokens} tokens and the limit is ${topeDelContexto(s.uso.contextWindow)}` : "its size is not known yet";
		return `this conversation is not full: ${van}.${citaMala} ${HAZLO_TU}`;
	}
	if (p.motivo === "verificar" && p.destino !== "sale" && plano(p.riesgo ?? "").length < LARGO_DE_UN_RIESGO)
		return `an independent review needs a reason: name in riesgo the one serious thing that could be wrong and that your own checks cannot show (lost data, security, money, a contract others use, concurrency), or use destino sale when the work is about to leave this computer.${citaMala} Otherwise check it yourself against the request, using it as its user would, and deliver.`;
	return undefined;
}
