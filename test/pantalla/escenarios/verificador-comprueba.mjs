import { existsSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export const descripcion = "Verificador que comprueba: crea y corre un script en su carpeta temporal (node -e sigue frenado); si un script suyo cambia el proyecto, la revisión no vale y no hay recibo; la carpeta temporal se borra.";

const RESULT = "\n\nRESULT\nstatus: done\nsummary: revisado\nfiles: src/caja.ts\nrisks: none\nnext: none";
const verificar = (encargo) => ({ modelo: "falsa-alfa", herramienta: { nombre: "delegar", argumentos: { motivo: "verificar", riesgo: "item 3: the cash total is a contract other modules use", puesto: "verificador", encargo } } });

const carpetaDe = (mensajes) => /Scratch folder for reproductions: (\S+?)\. /.exec(JSON.stringify(mensajes))?.[1] ?? "SIN-CARPETA";
let carpetas = [];
const bash = (armar) => ({ modelo: "falsa-beta", herramienta: { nombre: "bash", argumentos: (mensajes) => { const c = carpetaDe(mensajes); carpetas.push(c); return { command: armar(c) }; } } });

export const tuberiaFalsa = {
	modelo: "falsa-alfa",
	guion: [
		{ modelo: "falsa-alfa", herramienta: { nombre: "write", argumentos: { path: "src/caja.ts", content: "export const total = (xs: number[]) => xs.reduce((s, x) => s + x, 0);\n" } } },
		verificar("Verify src/caja.ts against the task: add the cash total."),
		bash((c) => `printf 'console.log("resultado", 21 * 2)' > ${c}/repro.mjs`),
		bash((c) => `node ${c}/repro.mjs`),
		{ modelo: "falsa-beta", herramienta: { nombre: "bash", argumentos: { command: 'node -e "console.log(1)"' } } },
		{ modelo: "falsa-beta", texto: `Verdict: pass\nLenses: Reliability.\n\nFINDINGS\nnone${RESULT}` },
		verificar("Verify src/caja.ts again, with a reproduction script."),
		bash((c) => `printf 'import { writeFileSync } from "node:fs"; writeFileSync("src/intruso.ts", "x");' > ${c}/escribe.mjs`),
		bash((c) => `node ${c}/escribe.mjs`),
		{ modelo: "falsa-beta", texto: `Verdict: pass\nLenses: Reliability.\n\nFINDINGS\nnone${RESULT}` },
		{ modelo: "falsa-alfa", texto: "Listo: dos revisiones." },
	],
};

let carpeta;
export const preparar = ({ repositorio }) => {
	carpetas = [];
	const p = repositorio({ "README.md": "# Caja\n" });
	carpeta = p.dir;
	return p;
};

const textos = (tuberia) => tuberia.pedidos.flatMap((p) => p.mensajes.filter((m) => m.role === "tool").map((m) => (typeof m.content === "string" ? m.content : JSON.stringify(m.content))));

export async function correr(e, { comprobar, tuberia }) {
	writeFileSync(join(e.agente, "reparto.json"), JSON.stringify({ activo: "Diario", repartos: { Diario: { verificador: { ocupa: "tuberia-falsa/falsa-beta" } } } }));
	await e.esperarTexto("ARCHIVOS", 15000);
	await e.escribir("Crea la caja y revísala dos veces");
	await e.tecla("enter", 500);
	await e.esperarTexto("Listo: dos revisiones.", 120000);
	e.capturar("1-terminado");
	const r = [...new Set(textos(tuberia))];
	comprobar("El verificador recibe su carpeta temporal en el encargo", carpetas.length >= 2 && carpetas.every((c) => c !== "SIN-CARPETA"));
	comprobar("Crea y corre un script en su carpeta temporal", r.some((t) => t.includes("resultado 42")));
	comprobar("node -e sigue frenado y el aviso le dice dónde comprobar", r.some((t) => t.includes("Blocked: you are a read-only helper") && t.includes("scratch folder")));
	comprobar("Sin cambios en el proyecto, la primera revisión toma el recibo", r.some((t) => t.includes("Review receipt taken")));
	comprobar("Si un script suyo cambia el proyecto, la revisión no vale", r.some((t) => t.includes("[ODD] Unverified: the project files changed while the verifier worked")));
	comprobar("El archivo que escribió sí quedó en el proyecto (lo ve la persona)", existsSync(`${carpeta}/src/intruso.ts`));
	comprobar("La carpeta temporal se borra al terminar cada revisión", carpetas.length > 0 && carpetas.every((c) => !existsSync(c)));
}
