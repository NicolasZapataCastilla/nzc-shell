export type Etapa = "explorando" | "implementando" | "revisando";

export const NOMBRE_ETAPA: Record<Etapa, string> = { explorando: "Explorando", implementando: "Implementando", revisando: "Revisando" };

export function esComprobacion(comando: string): boolean {
	return comando
		.split(/&&|\|\||;|\|/)
		.map((s) => s.trim().replace(/^(cd\s+("[^"]*"|\S+)\s*)$/, ""))
		.filter(Boolean)
		.some((s) => {
			if (/(^|\s)(--fix|--write|-w|--watch|-u|--updateSnapshot)(\s|$)/.test(s)) return false;
			return (
				/^(npm|pnpm|yarn)\s+(test|t)(\s|$)/.test(s) ||
				/^(npm|pnpm|yarn)\s+run\s+(test|lint|typecheck|check)/.test(s) ||
				/^(npx|pnpx)\s+(vitest|jest|eslint|playwright\s+test)(\s|$)/.test(s) ||
				/^(npx|pnpx)\s+tsc\b.*--noEmit/.test(s) ||
				/^(pytest|ruff\s+check|mypy)(\s|$)/.test(s) ||
				/^(go|cargo)\s+test(\s|$)/.test(s) ||
				/^node\s+--test(\s|$)/.test(s) ||
				/^node\s+\S*test\/pantalla\/correr\.mjs/.test(s)
			);
		});
}

export function etapaTras(actual: Etapa, herramienta: string, argumentos: unknown): Etapa {
	const a = (argumentos ?? {}) as { command?: unknown; motivo?: unknown };
	if (herramienta === "write" || herramienta === "edit") return "implementando";
	if (herramienta === "bash" && typeof a.command === "string" && esComprobacion(a.command)) return "revisando";
	if (herramienta === "delegar") {
		if (a.motivo === "verificar") return "revisando";
		if (a.motivo === "escribir_en_paralelo" || a.motivo === "construir") return "implementando";
	}
	return actual;
}

export const textoDeEtapa = (e: Etapa, nivel?: string) => (nivel && e !== "explorando" ? `${NOMBRE_ETAPA[e]} · ${nivel}` : NOMBRE_ETAPA[e]);
