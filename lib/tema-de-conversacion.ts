const MAX_LETRAS = 60;

export function temaDeConversacion(nombre: string | undefined, primerMensaje: string | undefined, proyecto?: string): string {
	const limpio = (t: string | undefined) => (t ?? "").replace(/\s+/g, " ").trim();
	const n = limpio(nombre);
	const p = limpio(proyecto);
	const propio = p && n === p ? "" : p && n.startsWith(`${p} · `) ? n.slice(p.length + 3) : n;
	const tema = propio || limpio(primerMensaje) || n || "(sin texto)";
	return tema.length > MAX_LETRAS ? tema.slice(0, MAX_LETRAS - 1) + "…" : tema;
}
