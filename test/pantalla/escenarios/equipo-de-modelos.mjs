import { writeFileSync } from "node:fs";
import { join } from "node:path";

export const descripcion = "Trabajo en equipo, solo cuando la persona lo pide: sin sus palabras el código lo rechaza; si nombra a otro modelo, va directo; si solo dice «en equipo», pregunta con un clic qué hace cada modelo, también en YOLO; el que construye y el que revisa reciben el pedido textual; el hallazgo grave vuelve al mismo ayudante, que recuerda lo que hizo, la corrección se confirma y no pregunta dos veces. Guardar en el equipo no se frena; subir pide la revisión completa.";

const PEDIDO = "Crea la hoja de pedidos de la tienda, trabajando en equipo";
const RESULT = "\n\nRESULT\nstatus: done\nsummary: listo\nfiles: pedidos.html\nrisks: none\nnext: none";
const delegar = (argumentos) => ({ modelo: "falsa-alfa", herramienta: { nombre: "delegar", argumentos } });
const construir = (encargo, mas = { pidio: "trabajando en equipo" }) => delegar({ ...mas, motivo: "construir", puesto: "trabajador", archivos: ["pedidos.html"], por_que: "es una hoja nueva que usarán los clientes", encargo });
const verificar = delegar({ motivo: "verificar", riesgo: "money: a customer orders something they did not choose", puesto: "verificador", encargo: "Built pedidos.html. The first product comes selected on purpose, not a fault." });
const escribe = (content) => ({ modelo: "falsa-beta", herramienta: { nombre: "write", argumentos: { path: "pedidos.html", content } } });
const bash = (command) => ({ modelo: "falsa-alfa", herramienta: { nombre: "bash", argumentos: { command } } });

export const tuberiaFalsa = {
	modelo: "falsa-alfa",
	guion: [
		construir("Plan: a single sheet with the products.", {}),
		construir("Plan: a single sheet with the products."),
		escribe('<input type="radio" checked> Arroz\n'),
		{ modelo: "falsa-beta", texto: `Built the sheet.${RESULT}` },
		verificar,
		{ modelo: "falsa-alfa", texto: `Verdict: fail\n\nFINDINGS\n- H1 | file: pedidos.html | line: 1 | severity: grave | proof: \`abrir y enviar\` sin elegir pide arroz | cause: viene elegido${RESULT}` },
		construir("Correction: the sheet opens with nothing selected.", { continuar: "trabajador" }),
		escribe('<input type="radio"> Arroz\n'),
		{ modelo: "falsa-beta", texto: `Corrected.${RESULT}` },
		verificar,
		{ modelo: "falsa-alfa", texto: `Verdict: pass\n\nFINDINGS\nnone${RESULT}` },
		bash('git add -A && git commit -q -m "Agrega la hoja de pedidos"'),
		bash("git push origin main"),
		{ modelo: "falsa-alfa", texto: "Listo: la hoja de pedidos." },
	],
};

export const preparar = ({ repositorio }) => repositorio({ "README.md": "# Tienda\n" });

export async function correr(e, { comprobar, tuberia }) {
	writeFileSync(join(e.agente, "reparto.json"), JSON.stringify({ activo: "Varios", repartos: { Varios: { trabajador: { ocupa: "tuberia-falsa/falsa-beta" }, verificador: { ocupa: "tuberia-falsa/falsa-alfa" } } } }));
	await e.esperarTexto("ARCHIVOS", 15000);
	let i = 0;
	while (e.ubicar("Normal", { indice: i + 1 })) i++;
	await e.clicEn("Normal", { indice: i });
	await e.esperarTexto("¿Cuánto te pregunta la IA?", 5000);
	await e.clicEn("YOLO: no pregunta lo recuperable");
	await e.esperarTexto("Modo YOLO encendido", 5000);
	comprobar("La sesión está en YOLO", e.contiene("⚡ YOLO"));
	await e.escribir(PEDIDO);
	await e.tecla("enter", 500);
	await e.esperarTexto("¿Trabajamos con", 30000);
	e.capturar("1-pregunta");
	const pantalla = e.zona("chat");
	comprobar("La pregunta dice quién dirige, quién construye, quién revisa y por qué", ["planifica y dirige", "construye y corrige", "prueba y revisa", "Por qué: es una hoja nueva"].every((t) => e.contiene(t, "chat")), String(pantalla));
	comprobar("Sin las palabras de la persona, el código no deja construir a otro modelo", tuberia.pedidos.some((p) => JSON.stringify(p.mensajes).includes("a helper builds only when the person asked for it")));
	comprobar("Todavía no se construyó nada", !tuberia.pedidos.some((p) => p.modelo === "falsa-beta"));
	await e.clicEn("Sí, trabajar en equipo");
	await e.esperarTexto("Listo: la hoja de pedidos.", 120000);
	e.capturar("2-terminado");
	const cuerpos = tuberia.pedidos.map((p) => ({ modelo: p.modelo, texto: JSON.stringify(p.mensajes) }));
	const deBeta = cuerpos.filter((p) => p.modelo === "falsa-beta");
	const deRevisor = cuerpos.filter((p) => p.modelo === "falsa-alfa" && p.texto.includes("Destination: it stays on this computer"));
	comprobar("El que construye recibe el pedido textual", deBeta.length > 0 && deBeta[0].texto.includes("<person_request>") && deBeta[0].texto.includes(PEDIDO));
	comprobar("El que revisa recibe el pedido textual y sabe que lo «a propósito» es opinión del autor", deRevisor.some((p) => p.texto.includes(PEDIDO) && p.texto.includes("is the author's opinion")));
	comprobar("El que revisa recibe el mismo plan que el que construye", deRevisor.some((p) => p.texto.includes("<plan>") && p.texto.includes("a single sheet with the products")));
	comprobar("El que construye recibe la corrección del que planifica, no el informe del que revisa", deBeta.some((p) => p.texto.includes("opens with nothing selected")) && !deBeta.some((p) => p.texto.includes("viene elegido")));
	comprobar("Quien corrige es el mismo ayudante y recuerda lo que hizo", deBeta.at(-1).texto.includes("a single sheet with the products") && deBeta.at(-1).texto.includes("opens with nothing selected"));
	comprobar("La segunda revisión recibe también la corrección", deRevisor.some((p) => p.texto.includes("Later correction from the planner")));
	comprobar("La segunda revisión mira solo lo corregido", cuerpos.some((p) => p.texto.includes("This is pass 2. Check ONLY these fixed findings")));
	const final = cuerpos.filter((p) => p.modelo === "falsa-alfa").at(-1).texto;
	comprobar("No pregunta otra vez para corregir", final.split("Not delegated").length === 2);
	comprobar("Guardar en el equipo no se frena", !final.includes("so committing needs"));
	comprobar("Subir pide la revisión completa de seguridad", final.includes("so pushing needs") && final.includes("without the full security review"));
}
