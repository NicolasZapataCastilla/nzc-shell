export type Destino = "visible" | "boton" | "ayuda" | "oculto";
export type Entrada = { destino: Destino; origen: string; donde: string };

export const PI_REVISADO = "1.5.0";

const e = (destino: Destino, origen: string, donde: string): Entrada => ({ destino, origen, donde });

export const CATALOGO: Record<string, Entrada> = {
	ayuda: e("visible", "entorno", "al escribir \"/\""),
	btw: e("visible", "entorno", "al escribir \"/\""),
	mcps: e("visible", "entorno", "al escribir \"/\""),
	skills: e("boton", "entorno", "🧩 Skills y hooks, INTEGRACIONES de MAIN (y /ayuda → Skills, hooks y MCP)"),
	historial: e("boton", "entorno", "☰ Historial, en la cabecera del chat"),
	nombrar: e("boton", "entorno", "clic en el nombre de la conversación, en la cabecera"),
	proyecto: e("boton", "entorno", "👤, en la cabecera del chat"),
	contexto: e("boton", "entorno", "clic en \"ctx\" de la barra"),
	compactar: e("boton", "entorno", "clic en \"ctx\" de la barra"),
	guardar: e("boton", "entorno", "💾 Guardar cambios, pestaña GIT"),
	deshacer: e("boton", "entorno", "↶ en PUNTOS, pestaña GIT"),
	"activar-git": e("boton", "entorno", "▶ Activar Git, pestaña GIT"),
	"confiar-git": e("boton", "entorno", "▶ Confiar en esta carpeta, pestaña GIT"),
	"punto-acciones": e("boton", "entorno", "clic en un punto, PUNTOS de la pestaña GIT"),
	"rama-acciones": e("boton", "entorno", "clic en una rama, RAMAS de la pestaña UNIR"),
	asignar: e("boton", "entorno", "⚙ Asignaciones, pestaña ORQUESTACIÓN (y /ayuda → Modelos → Asignaciones)"),

	login: e("ayuda", "pi", "/ayuda → Modelos → Conectar una cuenta"),
	logout: e("ayuda", "pi", "/ayuda → Modelos → Desconectar una cuenta"),
	reload: e("ayuda", "pi", "/ayuda → Ayuda → Recargar nzc-shell"),
	model: e("oculto", "pi", "reemplazado por el clic en el modelo de la barra"),
	thinking: e("oculto", "pi", "reemplazado por el clic en el esfuerzo de la barra"),
	new: e("oculto", "pi", "reemplazado por + Nueva"),
	resume: e("oculto", "pi", "reemplazado por ☰ Historial"),
	name: e("oculto", "pi", "reemplazado por /nombrar"),
	compact: e("oculto", "pi", "reemplazado por /compactar"),
	copy: e("oculto", "pi", "reemplazado por marcar con el mouse"),
	quit: e("oculto", "pi", "reemplazado por la X de la pestaña"),
	hotkeys: e("oculto", "pi", "reemplazado por /ayuda → Ayuda → Atajos de teclado"),
	session: e("oculto", "pi", "sus datos ya están en la barra, Estadísticas y /contexto"),
	settings: e("oculto", "pi", "sin acceso"),
	tree: e("oculto", "pi", "sin acceso"),
	fork: e("oculto", "pi", "sin acceso"),
	clone: e("oculto", "pi", "sin acceso"),
	export: e("oculto", "pi", "sin acceso"),
	import: e("oculto", "pi", "sin acceso"),
	share: e("oculto", "pi", "sin acceso"),
	"scoped-models": e("oculto", "pi", "sin acceso"),
	trust: e("oculto", "pi", "sin acceso"),
	changelog: e("oculto", "pi", "sin acceso"),
	bug: e("oculto", "pi", "sin acceso"),
	debug: e("oculto", "pi", "sin acceso"),

	mcp: e("oculto", "pi (extensión mcp)", "reemplazado por /mcps (se abre al elegir un servidor agregado a mano en mcp.json)"),
	llama: e("oculto", "pi (extensión llama)", "sin acceso"),

	search: e("oculto", "pi-web-access 0.47.0", "sin acceso"),
	websearch: e("oculto", "pi-web-access 0.47.0", "sin acceso"),
	curator: e("oculto", "pi-web-access 0.47.0", "sin acceso"),
	"google-account": e("oculto", "pi-web-access 0.47.0", "sin acceso"),
};

export const VISIBLES = new Set(Object.entries(CATALOGO).filter(([, x]) => x.destino === "visible").map(([n]) => n));

export function sinClasificar(nombres: Iterable<string>): string[] {
	return [...new Set(nombres)].filter((n) => !(n in CATALOGO)).sort();
}

export function avisoDeComandos(nuevos: string[], versionPi?: string): string | undefined {
	const partes: string[] = [];
	if (nuevos.length) {
		partes.push(`${nuevos.length === 1 ? "Hay un comando nuevo" : `Hay ${nuevos.length} comandos nuevos`} sin lugar en nzc-shell: ${nuevos.map((n) => "/" + n).join(", ")}. Queda${nuevos.length === 1 ? "" : "n"} oculto${nuevos.length === 1 ? "" : "s"} hasta decidir si va${nuevos.length === 1 ? "" : "n"} visible${nuevos.length === 1 ? "" : "s"}, en un botón, en /ayuda u oculto${nuevos.length === 1 ? "" : "s"}.`);
	}
	if (versionPi && versionPi !== PI_REVISADO) {
		partes.push(`Pi cambió de versión (${PI_REVISADO} → ${versionPi}): revisa si trae comandos nuevos.`);
	}
	return partes.length ? `${partes.join(" ")} (Lista: lib/comandos-catalogo.ts.)` : undefined;
}
