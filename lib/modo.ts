import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { escribirSeguro } from "./escribir.ts";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import type { ExtensionContext } from "@earendil-works/pi-coding-agent";
import { elegirConMouse } from "./selector.ts";

export type Modo = "normal" | "yolo" | "plan";

type Estado = { modo: Modo; avisos: (() => void)[] };
const ESPACIO = Symbol.for("organizacion-agentica.modo");
const global = globalThis as typeof globalThis & { [ESPACIO]?: Estado };
const ARCHIVO = join(process.env.PI_CODING_AGENT_DIR ?? join(homedir(), ".pi", "agent"), "modo.json");
const SUBAGENTE = process.env.OA_MODO_INICIAL === "plan";
function guardado(): Modo {
	try {
		const m = (JSON.parse(readFileSync(ARCHIVO, "utf8")) as { modo?: string }).modo;
		return m === "yolo" || m === "plan" ? m : "normal";
	} catch {
		return "normal";
	}
}
const estado = (): Estado => (global[ESPACIO] ??= { modo: SUBAGENTE ? "plan" : guardado(), avisos: [] });

export const NOMBRE_MODO: Record<Modo, string> = {
	normal: "Normal: pregunta antes de lo peligroso",
	yolo: "YOLO: no pregunta lo recuperable",
	plan: "Plan: solo lee y te propone; nada cambia hasta que apruebas",
};

export const modo = (): Modo => estado().modo;

export function ponerModo(m: Modo, guardar = true): void {
	estado().modo = m;
	if (guardar && !SUBAGENTE) {
		try {
			mkdirSync(dirname(ARCHIVO), { recursive: true });
			escribirSeguro(ARCHIVO, JSON.stringify({ modo: m }) + "\n");
		} catch {  }
	}
	for (const f of estado().avisos) {
		try { f(); } catch {  }
	}
}

export function retomarModoGuardado(): void {
	if (SUBAGENTE) return;
	const m = guardado();
	if (m === estado().modo) return;
	ponerModo(m, false);
}

export function alCambiarModo(f: () => void): () => void {
	estado().avisos.push(f);
	return () => { estado().avisos = estado().avisos.filter((x) => x !== f); };
}

export const modoElegido = (): boolean => existsSync(ARCHIVO);

const PREGUNTA_INICIAL = [
	"¿Qué hace la IA antes de algo peligroso?",
	"En los dos, lo grave pregunta cada vez, lo catastrófico nunca se permite y tus archivos de claves siguen cerrados.",
	"Lo cambias cuando quieras con un clic en Normal o YOLO, en la barra de abajo.",
	"",
].join("\n");
const INICIAL_NORMAL = "Normal: te pregunta antes (recomendado para empezar)";
const INICIAL_YOLO = "YOLO: solo pregunta lo grave; lo que se puede deshacer, lo hace";

export async function preguntarModoSiFalta(elegir: (titulo: string, opciones: string[], actual?: string) => Promise<string | undefined>): Promise<void> {
	if (modoElegido()) return;
	ponerModo((await elegir(PREGUNTA_INICIAL, [INICIAL_NORMAL, INICIAL_YOLO], INICIAL_NORMAL)) === INICIAL_YOLO ? "yolo" : "normal");
}

export async function elegirModo(ctx: ExtensionContext): Promise<void> {
	const opciones = [NOMBRE_MODO.normal, NOMBRE_MODO.yolo, NOMBRE_MODO.plan];
	const elegido = await elegirConMouse(ctx, "¿Cuánto te pregunta la IA?", opciones, NOMBRE_MODO[modo()], {
		ancho: 62,
		detalle: ["En todos: lo grave pregunta cada vez, lo catastrófico", "nunca se permite y los archivos de claves siguen cerrados."],
	});
	if (!elegido) return;
	const nuevo: Modo = elegido === NOMBRE_MODO.yolo ? "yolo" : elegido === NOMBRE_MODO.plan ? "plan" : "normal";
	if (nuevo === modo()) return;
	ponerModo(nuevo);
	ctx.ui.notify(
		nuevo === "yolo"
			? "Modo YOLO encendido: lo peligroso pero recuperable ya no pregunta. Queda así también en las conversaciones siguientes, hasta que elijas otro modo."
			: nuevo === "plan"
				? "Modo Plan: la IA solo lee e investiga y te presenta un plan. Nada cambia hasta que lo apruebes."
				: "Modo Normal: vuelve a preguntar antes de lo peligroso.",
		nuevo === "yolo" ? "warning" : "info",
	);
}
