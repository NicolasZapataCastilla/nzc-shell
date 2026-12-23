import { existsSync } from "node:fs";
import { join } from "node:path";

export const descripcion = "Guarda del plan: tras fijarse irreversible, escribir src/caja-cierre.ts se frena con \"[ODD] Blocked\" y lo que falta; escribir la nota del propósito con el plan pasa; el mismo cambio, repetido, pasa.";

const NOTA = [
	"---",
	"estado: en proceso",
	"---",
	"# Cobro con tarjeta",
	"",
	"## Intención",
	'**Pedido de la persona (textual):** "quiero cobrar con tarjeta en la caja".',
	"",
	"**Resumen:** la caja cobra con tarjeta y el cierre lo muestra; lo demás queda igual.",
	"",
	"**Objetivo:** la caja registra el cobro con tarjeta y lo muestra en el cierre.",
	"",
	"## Alcance",
	"**Entra:** la caja y el cierre. **Fuera de alcance:** devoluciones.",
	"",
	"## Lista",
	"- [ ] 1. Registrar el cobro. Prueba: la prueba del cobro pasa.",
	"- [ ] 2. Mostrarlo en el cierre. Prueba: captura del cierre.",
	"",
].join("\n");

const cierre = { herramienta: { nombre: "write", argumentos: { path: "src/caja-cierre.ts", content: "export const cierre = () => 0;\n" } } };

export const tuberiaFalsa = {
	modelo: "falsa-alfa",
	guion: [
		{ herramienta: { nombre: "write", argumentos: { path: "src/caja.ts", content: "import Stripe from 'stripe';\n" } } },
		cierre,
		{ herramienta: { nombre: "write", argumentos: { path: ".memoriam/propositos/cobro-tarjeta/nota.md", content: NOTA } } },
		cierre,
		{ texto: "Listo: caja y cierre, con su plan." },
	],
};

let carpeta;
export const preparar = ({ repositorio }) => {
	const p = repositorio({ "README.md": "# Tienda\n" });
	carpeta = p.dir;
	return p;
};

const resultados = (tuberia) =>
	(tuberia.pedidos.at(-1)?.mensajes ?? [])
		.filter((m) => m.role === "tool")
		.map((m) => (typeof m.content === "string" ? m.content : JSON.stringify(m.content)));

export async function correr(e, { comprobar, tuberia }) {
	await e.esperarTexto("ARCHIVOS", 15000);
	await e.escribir("Agrega el cobro con tarjeta a la caja");
	await e.tecla("enter", 500);
	await e.esperarTexto("Listo: caja y cierre, con su plan.", 40000);
	e.capturar("1-terminado");
	const r = resultados(tuberia);
	const freno = r.find((t) => t.includes("[ODD] Blocked"));
	comprobar("Sin plan, el segundo cambio se frena y dice que no hay nota", !!freno && freno.includes("irreversible") && freno.includes("no status note"));
	comprobar("Escribir la nota con el plan pasa", r.some((t) => /Successfully wrote|wrote/i.test(t) && t.includes("nota.md")) || existsSync(join(carpeta, ".memoriam", "propositos", "cobro-tarjeta", "nota.md")));
	comprobar("Con el plan completo, el mismo cambio pasa", existsSync(join(carpeta, "src", "caja-cierre.ts")));
	comprobar("Hubo un solo freno", r.filter((t) => t.includes("[ODD] Blocked")).length === 1);
}
