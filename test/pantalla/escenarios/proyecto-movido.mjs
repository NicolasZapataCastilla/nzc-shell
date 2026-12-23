import { execFileSync } from "node:child_process";
import { borrarCarpeta } from "../../borrar-carpeta.mjs";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { claveDeConversaciones } from "../../../lib/mudanza.ts";

export const descripcion = "Proyecto movido: al abrirlo en su lugar nuevo aparece la pregunta \"El proyecto cambió de lugar\"; con \"Sí, traer y reparar\" avisa cuántos chats trajo y ☰ Historial muestra la conversación del lugar anterior.";

const raiz = mkdtempSync(join(tmpdir(), "nzc-movido-"));
const espacio = join(raiz, "espacio-nuevo");
const proyecto = join(espacio, "26_11_N01 Prueba");
const principal = join(proyecto, "1 Principal");
const anterior = join(raiz, "lugar-viejo", "26_11_N01 Prueba");

export const entorno = { USERPROFILE: join(raiz, "casa"), OA_PROYECTOS: espacio };

export function preparar() {
	mkdirSync(principal, { recursive: true });
	writeFileSync(join(proyecto, "proyecto.json"), JSON.stringify({ nombre: "26_11_N01 Prueba", codigo: "26_11_N01", creado: Date.now(), ubicacion: anterior }));
	const git = (...a) => execFileSync("git", ["-c", "user.name=Prueba", "-c", "user.email=prueba@local", "-c", "core.hooksPath=", ...a], { cwd: principal, encoding: "utf8" });
	git("init", "-q", "-b", "main");
	writeFileSync(join(principal, "precios.md"), "arroz 4.50\n");
	git("add", "-A");
	git("commit", "-q", "-m", "Inicio");
	return { dir: principal, borrar: () => borrarCarpeta(raiz, { reintentos: 5, espera: 300 }) };
}

function conversacionAnterior(agente) {
	const cwd = join(anterior, "1 Principal");
	const carpeta = join(agente, "sessions", claveDeConversaciones(cwd));
	mkdirSync(carpeta, { recursive: true });
	const ts = new Date(Date.now() - 3600_000).toISOString();
	const lineas = [
		{ type: "session", version: 3, id: "01a1f558-49c8-7496-8ec3-01906ac856cb", timestamp: ts, cwd },
		{ type: "message", id: "m1", parentId: null, timestamp: ts, message: { role: "user", content: [{ type: "text", text: "Arma la lista de precios del mes" }], timestamp: 1 } },
		{ type: "message", id: "m2", parentId: "m1", timestamp: ts, message: { role: "assistant", content: [{ type: "text", text: "Listo, quedó en precios.md." }], api: "x", provider: "prueba", model: "modelo-prueba", usage: { input: 10, output: 5, cacheRead: 0, cacheWrite: 0, totalTokens: 15, cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 } }, stopReason: "stop", timestamp: 2 } },
	];
	writeFileSync(join(carpeta, `${ts.replace(/[:.]/g, "-")}_01a1f558-49c8-7496-8ec3-01906ac856cb.jsonl`), lineas.map((l) => JSON.stringify(l)).join("\n") + "\n");
}

export async function correr(e, { comprobar }) {
	conversacionAnterior(e.agente);
	await e.esperarTexto("El proyecto cambió de lugar", 15000);
	e.capturar("1-pregunta");
	const p1 = e.pantalla();
	comprobar("Pregunta si trae el historial y dice dónde estaba", p1.includes("Este proyecto estaba en") && p1.includes("viejo") && p1.includes("¿Traigo su historial de chats"));
	comprobar("Ofrece las dos opciones con clic", p1.includes("Sí, traer y reparar") && p1.includes("Ahora no"));

	await e.clicEn("Sí, traer y reparar");
	await e.esperarTexto("Proyecto listo en su lugar nuevo", 10000);
	e.capturar("2-listo");
	comprobar("Avisa que trajo 1 chat", e.pantalla().includes("1 chat traído,"));

	await e.clicEn("Historial");
	await e.esperarTexto("Arma la lista de precios del mes", 8000);
	e.capturar("3-historial");
	comprobar("☰ Historial muestra la conversación del lugar anterior", e.pantalla().includes("Arma la lista de precios del mes"));
	await e.tecla("esc", 800);
}
