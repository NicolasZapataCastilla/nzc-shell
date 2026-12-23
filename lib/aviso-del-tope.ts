const DESDE_AVISO = 0.7;
const DESDE_CIERRE = 0.85;
const PARA_TERMINAR = new Set(["edit", "write"]);

const porCiento = (gastados: number, tope: number) => Math.round((gastados / tope) * 100);

export const leerTope = (valor: string | undefined): number | undefined => {
	const n = Number(valor);
	return valor?.trim() && Number.isFinite(n) && n > 0 ? n : undefined;
};

export function avisoDelTope(gastados: number, tope: number): string | undefined {
	if (gastados < tope * DESDE_AVISO) return undefined;
	return `\n\n[Environment] You have used ${porCiento(gastados, tope)}% of the token budget of this task. Stop testing and polishing now: leave the files complete and answer with your final report and its RESULT block. If the budget runs out first, the report is lost.`;
}

export function frenoDelTope(gastados: number, tope: number, herramienta: string): string | undefined {
	if (gastados < tope * DESDE_CIERRE || PARA_TERMINAR.has(herramienta)) return undefined;
	return `Blocked: ${porCiento(gastados, tope)}% of the token budget of this task is used. Only edit and write remain, to leave the files complete. Answer now with your final report and its RESULT block, and say what was left unchecked.`;
}
