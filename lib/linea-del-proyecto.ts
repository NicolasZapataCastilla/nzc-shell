export type ProyectoCabecera = { proyecto?: string; parte?: string; proposito?: string };

export function lineaDelProyecto(c: ProyectoCabecera): string {
	if (!c.proyecto) return "👤 Sin proyecto (clic para asociar)";
	return `👤 ${c.proyecto}${c.parte ? ` › ${c.parte}` : ""} · ${c.proposito || "sin propósito (clic para elegirlo)"}`;
}
