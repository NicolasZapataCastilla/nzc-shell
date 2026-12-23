export const descripcion = "Verificador y recibo: subir sin revisión se frena; el verificador informa un hallazgo grave y el código responde fail sin recibo; tras el arreglo, la segunda pasada recibe solo lo corregido, no hay hallazgos, se toma el recibo y subir ya no se frena.";

const CARRITO = (total) => ["// Carrito de la tienda.", "export type Linea = { precio: number; cantidad: number };", "", "export function subtotal(l: Linea): number {", "\treturn l.precio * l.cantidad;", "}", "", "export function total(lineas: Linea[]): number {", `\treturn ${total};`, "}", ""].join("\n");
const subir = { modelo: "falsa-alfa", herramienta: { nombre: "bash", argumentos: { command: "git push" } } };
const verificar = { modelo: "falsa-alfa", herramienta: { nombre: "delegar", argumentos: { motivo: "verificar", destino: "sale", riesgo: "item 3: the cart total is a contract other modules use", puesto: "verificador", encargo: "Verify src/ventas/carrito.ts against the task: add the cart total." } } };
const RESULT = "\n\nRESULT\nstatus: done\nsummary: revisado\nfiles: src/ventas/carrito.ts\nrisks: none\nnext: none";

export const tuberiaFalsa = {
	modelo: "falsa-alfa",
	guion: [
		{ modelo: "falsa-alfa", herramienta: { nombre: "write", argumentos: { path: "src/ventas/carrito.ts", content: CARRITO("lineas.reduce((s, l) => s + subtotal(l) + 1, 0)") } } },
		subir,
		verificar,
		{ texto: `Verdict: fail\nLenses: Reliability, because it is business logic.\n\nFINDINGS\n- H1 | file: src/ventas/carrito.ts | line: 9 | severity: grave | proof: \`node --test\` falla: esperaba 10, salió 11 | cause: suma 1 de más por línea${RESULT}` },
		{ modelo: "falsa-alfa", herramienta: { nombre: "write", argumentos: { path: "src/ventas/carrito.ts", content: CARRITO("lineas.reduce((s, l) => s + subtotal(l), 0)") } } },
		verificar,
		{ texto: `Verdict: pass\nLenses: Reliability.\n\nFINDINGS\nnone${RESULT}` },
		subir,
		{ modelo: "falsa-alfa", texto: "Listo: revisado y con su recibo." },
	],
};

export const preparar = ({ repositorio }) => repositorio({ "README.md": "# Tienda\n" });

const resultados = (tuberia) =>
	(tuberia.pedidos.filter((p) => p.mensajes.some((m) => m.role === "user" && JSON.stringify(m.content).includes("carrito y súbelo"))).at(-1)?.mensajes ?? [])
		.filter((m) => m.role === "tool")
		.map((m) => (typeof m.content === "string" ? m.content : JSON.stringify(m.content)));

export async function correr(e, { comprobar, tuberia }) {
	await e.esperarTexto("ARCHIVOS", 15000);
	await e.escribir("Crea el carrito y súbelo");
	await e.tecla("enter", 500);
	await e.esperarTexto("Listo: revisado y con su recibo.", 120000);
	e.capturar("1-terminado");
	const r = resultados(tuberia);
	const frenos = r.filter((t) => t.includes("[ODD] Blocked"));
	const falla = r.findIndex((t) => t.includes("Code verdict: fail"));
	const aprueba = r.findIndex((t) => t.includes("Code verdict: pass"));
	comprobar("Subir sin revisión se frena y pide la verificación", frenos.length >= 1 && frenos[0].includes("no approved review") && frenos[0].includes("verificar"));
	comprobar("Con un hallazgo grave con prueba, el código da fail y no toma recibo", falla >= 0 && r[falla].includes("H1 (src/ventas/carrito.ts:9)") && !r[falla].includes("receipt taken"));
	const segunda = tuberia.pedidos.some((p) => JSON.stringify(p.mensajes).includes("This is pass 2. Check ONLY these fixed findings"));
	comprobar("La segunda pasada recibe solo lo corregido", segunda);
	const conBase = tuberia.pedidos.some((p) => /Changes to review: everything since commit [0-9a-f]{7}/.test(JSON.stringify(p.mensajes)));
	comprobar("El encargo del verificador trae el guardado base que puso el código", conBase);
	comprobar("Sin hallazgos, el código da pass y toma el recibo", aprueba > falla && r[aprueba].includes("Review receipt taken"));
	comprobar("Con el recibo, el segundo intento de subir no se frena", frenos.length === 1);
}
