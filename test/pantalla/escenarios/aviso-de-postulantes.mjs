import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export const descripcion = "El aviso de postulantes nuevos se ve al recargar con /reload, con los recientes: Pi muestra su \"Reloaded…\" en la misma línea de estado, así que el aviso va después y la ocupa.";

const CLAUDE = ["claude-opus-5-5", "claude-opus-5", "claude-opus-4-8", "claude-sonnet-5-5"];

export const tuberiaFalsa = {
	modelo: "falsa-alfa",
	otros: ["claude-bridge"],
	catalogo: (modelos) => {
		const claude = modelos.providers["claude-bridge"];
		const base = claude.models[0];
		claude.models = CLAUDE.map((id) => ({ ...base, id, name: id }));
	},
};

export const preparar = ({ repositorio }) => repositorio({ "notas.md": "notas\n" });

const olvidarClaude = async (e) => {
	const vistos = join(e.agente, "postulantes.json");
	const fin = Date.now() + 8000;
	while (!existsSync(vistos) && Date.now() < fin) await new Promise((r) => setTimeout(r, 200));
	const observado = JSON.parse(readFileSync(vistos, "utf8"));
	writeFileSync(vistos, JSON.stringify({ ...observado, vistos: observado.vistos.filter((m) => !m.startsWith("claude-bridge/")) }));
};

export async function correr(e, { comprobar }) {
	await e.esperarTexto("falsa-alfa", 15000);
	await olvidarClaude(e);
	await e.escribir("/reload", 400);
	await e.tecla("enter", 4000);
	await e.esperarTexto("postulantes nuevos", 15000).catch(() => {});
	e.capturar("1-al-recargar");
	comprobar("Al recargar se ve el aviso, con los recientes, después de que Pi termina de recargar", e.contiene("Hay 4 postulantes nuevos", "chat") && e.contiene("claude-bridge/claude-opus-5-5", "chat") && !e.contiene("claude-opus-4-8", "chat"));
}
