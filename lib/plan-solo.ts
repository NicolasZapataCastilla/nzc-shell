export const TOPE_VUELTAS = 10;

export type Corrida = { activa: boolean; pausada: boolean; vueltas: number; tope: number };
export type Situacion = {
	pendientes: number;
	bloqueadas: number;
	terminaEnPregunta: boolean;
	riesgo?: string;
	abortado: boolean;
	modoPlan: boolean;
	cuentaEnTope: boolean;
};
export type Decision = { sigue: true } | { sigue: false; motivo: string; fin: boolean };

export const corridaNueva = (tope = TOPE_VUELTAS): Corrida => ({ activa: true, pausada: false, vueltas: 0, tope });

export function decidir(c: Corrida, s: Situacion): Decision {
	if (!c.activa || c.pausada) return { sigue: false, motivo: "", fin: false };
	if (s.pendientes === 0) return { sigue: false, motivo: "Plan terminado: no quedan tareas por hacer.", fin: true };
	if (s.abortado) return { sigue: false, motivo: "Plan en pausa: lo detuviste.", fin: false };
	if (s.modoPlan) return { sigue: false, motivo: "Plan en pausa: la sesión volvió a modo Plan.", fin: false };
	if (s.riesgo === "irreversible") return { sigue: false, motivo: "Plan en pausa: lo que sigue es irreversible y necesita tu aprobación.", fin: false };
	if (s.terminaEnPregunta) return { sigue: false, motivo: "Plan en pausa: el agente te hizo una pregunta.", fin: false };
	if (s.bloqueadas >= s.pendientes) return { sigue: false, motivo: "Plan en pausa: lo que queda espera una decisión tuya.", fin: false };
	if (s.cuentaEnTope) return { sigue: false, motivo: "Plan en pausa: la cuenta del modelo llegó a su tope.", fin: false };
	if (c.vueltas >= c.tope) return { sigue: false, motivo: `Plan en pausa: llegó al tope de ${c.tope} vueltas.`, fin: false };
	return { sigue: true };
}

export const terminaEnPregunta = (texto: string): boolean => /[?？]\s*[*_`)"'»\]]*\s*$/.test(texto.trim());

export const MENSAJE_SIGUE =
	"[The plan runs on its own: the person approved it once. Continue with the next pending task of the TAREAS list, mark it as you go, and keep going without asking for approval between tasks. If a decision is the person's to make, ask it with preguntar, or log it with anotar_decision and go on with what does not depend on it; never end your turn with a question in plain text. Stop and ask before an irreversible step.]";
