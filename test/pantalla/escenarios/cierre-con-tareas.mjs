import { mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { borrarCarpeta } from "../../borrar-carpeta.mjs";
import { tmpdir } from "node:os";
import { join } from "node:path";

export const descripcion = "Cierre del propósito: marcar la última casilla trae el aviso de pedir la revisión (nivel caro) y cerrar; con la revisión aprobada y una tarea sin marcar, proyectos → culminado se frena con \"[ODD] Blocked\" y el número de la tarea; al marcarla, el aviso ya no pide revisión y el mismo cierre pasa, con la nota culminada.";

const casa = mkdtempSync(join(tmpdir(), "nzc-cierre-"));
mkdirSync(join(casa, ".organizacion-agentica"), { recursive: true });
writeFileSync(join(casa, ".organizacion-agentica", "espacios.json"), JSON.stringify({}));

export const entorno = { USERPROFILE: casa, OA_PROYECTOS: "" };
export const limpiar = () => borrarCarpeta(casa, { reintentos: 5, espera: 300 });

const NOTA = ".memoriam/propositos/caja/nota.md";
const RESULT = "\n\nRESULT\nstatus: done\nsummary: revisado\nfiles: none\nrisks: none\nnext: none";
const T2 = "- [ ] 2. Mostrarlo en el cierre. Prueba: captura.";
const T3 = "- [ ] 3. Anotar el total del día. Prueba: captura.";
const hecha = (t) => t.replace("- [ ]", "- [x]");
const editar = (oldText, newText) => ({ modelo: "falsa-alfa", herramienta: { nombre: "edit", argumentos: { path: NOTA, edits: [{ oldText, newText }] } } });
const cerrar = { modelo: "falsa-alfa", herramienta: { nombre: "proyectos", argumentos: { accion: "estado", estado: "culminado", resultado: "La caja suma el total; está en src/caja.ts." } } };

export const tuberiaFalsa = {
	modelo: "falsa-alfa",
	guion: [
		{ modelo: "falsa-alfa", herramienta: { nombre: "proyectos", argumentos: { accion: "asociar", proyecto: "mi-trabajo", proposito: "Caja", crear: true } } },
		{ modelo: "falsa-alfa", herramienta: { nombre: "bash", argumentos: { command: `sed -i 's/^## Lista$/## Lista\\n- [x] 1. Sumar el total. Prueba: su prueba pasa.\\n${T2}/' ${NOTA}` } } },
		editar(T2, hecha(T2)),
		{ modelo: "falsa-alfa", herramienta: { nombre: "delegar", argumentos: { motivo: "verificar", riesgo: "item 1: closing the purpose", puesto: "verificador", encargo: "Verify the purpose before closing it." } } },
		{ modelo: "falsa-beta", texto: `Verdict: pass\nLenses: Reliability.\n\nFINDINGS\nnone${RESULT}` },
		editar(hecha(T2), `${hecha(T2)}\n${T3}`),
		cerrar,
		editar(T3, hecha(T3)),
		cerrar,
		{ modelo: "falsa-alfa", texto: "Listo: propósito cerrado." },
	],
};

let carpeta;
export const preparar = ({ repositorio }) => {
	const p = repositorio({ "README.md": "# Caja\n" }, "mi-trabajo");
	carpeta = p.dir;
	return p;
};

const resultados = (tuberia) =>
	(tuberia.pedidos.at(-1)?.mensajes ?? []).filter((m) => m.role === "tool").map((m) => (typeof m.content === "string" ? m.content : JSON.stringify(m.content)));

function laNota() {
	const madre = join(carpeta, ".memoriam", "propositos");
	try {
		const id = readdirSync(madre)[0];
		return id ? readFileSync(join(madre, id, "nota.md"), "utf8") : "";
	} catch {
		return "";
	}
}

export async function correr(e, { comprobar, tuberia }) {
	writeFileSync(join(e.agente, "reparto.json"), JSON.stringify({ activo: "Diario", repartos: { Diario: { verificador: { ocupa: "tuberia-falsa/falsa-beta" } } } }));
	await e.esperarTexto("Sin proyecto", 15000);
	await e.clicEn("Sin proyecto");
	await e.esperarTexto("Crear proyecto", 8000);
	await e.clicEn("Crear proyecto");
	await e.esperarTexto("¿Para qué vas a usar esta carpeta?", 8000);
	await e.clicEn("Monolítico · un solo trabajo");
	await e.esperarTexto("mi-trabajo · sin", 20000);
	await e.escribir("Haz la caja y cierra el propósito");
	await e.tecla("enter", 500);
	await e.esperarTexto("Listo: propósito cerrado.", 120000);
	e.capturar("1-terminado");
	const r = resultados(tuberia);
	const avisos = r.filter((t) => t.includes("[ODD] Every task in the Lista"));
	comprobar("Hubo un aviso por cada vez que se marcó la última casilla (dos), y ninguno al sumar una tarea", avisos.length === 2, avisos.join(" ||| "));
	comprobar("El primer aviso pide la revisión (nivel caro, sin recibo) y cerrar con proyectos", !!avisos[0] && avisos[0].includes('delegar with motivo "verificar"') && avisos[0].includes("estado culminado"), avisos[0]);
	comprobar("Con el recibo vigente, el segundo aviso ya no pide revisión", !!avisos[1] && !avisos[1].includes("verificar") && avisos[1].includes("estado culminado"), avisos[1]);
	comprobar("La revisión aprobada toma el recibo", r.some((t) => t.includes("Review receipt taken")));
	const freno = r.find((t) => t.includes("[ODD] Blocked"));
	comprobar("Con la tarea 3 sin marcar, cerrar se frena y dice cuál falta", !!freno && freno.includes("closing the purpose") && freno.includes(": 3."), freno);
	comprobar("Hubo un solo freno", r.filter((t) => t.includes("[ODD] Blocked")).length === 1);
	const nota = laNota();
	comprobar("Con todo marcado, el mismo cierre pasa y la nota queda culminada", /estado: culminado/.test(nota), nota.split("\n").slice(0, 6).join(" | "));
	const cerrado = r.find((t) => t.includes("without a purpose"));
	comprobar("Al culminar, la respuesta le recuerda ofrecer dejar en la wiki lo aprendido", !!cerrado && cerrado.includes("offer to keep them in the wiki"), cerrado);
}
