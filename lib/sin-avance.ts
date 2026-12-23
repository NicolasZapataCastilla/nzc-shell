import { createHash } from "node:crypto";

const CICLO_MAYOR = 4;
const VUELTAS_PARA_AVISAR = 3;
const VUELTAS_PARA_FRENAR = 5;

const FRENADO = "Blocked: this same action already ran five times";
const huella = (...partes: unknown[]) => createHash("sha256").update(partes.map((p) => JSON.stringify(p) ?? "").join("\u0000")).digest("base64url");

export const frenado = (resultado: unknown) => !!JSON.stringify(resultado)?.includes(FRENADO);

export type SinAvance = {
	frenar(herramienta: string, entrada: unknown): string | undefined;
	anotar(herramienta: string, entrada: unknown, resultado: unknown): string | undefined;
};

const INFORME = "Try something different, or answer now with your final report and its RESULT block, saying what stopped you.";

export function vigilarSinAvance(cierre = INFORME): SinAvance {
	const historia: { pedido: string; todo: string }[] = [];

	const vueltas = (ciclo: number): number => {
		const n = historia.length;
		let iguales = ciclo;
		while (iguales < n && historia[n - 1 - iguales]!.todo === historia[n - 1 - iguales + ciclo]!.todo) iguales++;
		return Math.floor(iguales / ciclo);
	};
	const cicloConVueltas = (minimo: number): number | undefined => {
		for (let ciclo = 1; ciclo <= CICLO_MAYOR; ciclo++) if (historia.length >= ciclo * minimo && vueltas(ciclo) >= minimo) return ciclo;
		return undefined;
	};

	return {
		frenar(herramienta, entrada) {
			const ciclo = cicloConVueltas(VUELTAS_PARA_FRENAR);
			if (!ciclo || !historia.slice(-ciclo).some((h) => h.pedido === huella(herramienta, entrada))) return undefined;
			return `${FRENADO} in a row with exactly the same result, so repeating it changes nothing. ${cierre}`;
		},
		anotar(herramienta, entrada, resultado) {
			if (frenado(resultado)) return undefined;
			historia.push({ pedido: huella(herramienta, entrada), todo: huella(herramienta, entrada, resultado) });
			if (historia.length > CICLO_MAYOR * VUELTAS_PARA_FRENAR) historia.shift();
			if (!cicloConVueltas(VUELTAS_PARA_AVISAR)) return undefined;
			return "\n\n[Environment] You are repeating the same actions with the same results. Change your approach, or stop here and say what stopped you.";
		},
	};
}
