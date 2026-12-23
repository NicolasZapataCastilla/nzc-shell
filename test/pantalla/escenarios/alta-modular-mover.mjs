import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { borrarCarpeta } from "../../borrar-carpeta.mjs";
import { tmpdir } from "node:os";
import { join } from "node:path";

export const descripcion = "Clic en 👤 Sin proyecto → ＋ Crear proyecto → Modular, en una carpeta con archivos fuera de la carpeta de proyectos: pregunta si la mueve a Modular; con «Moverla», y sin escribir otro nombre, sus archivos pasan a ser la primera parte del proyecto, la pestaña pasa a esa parte y la carpeta vieja sigue intacta hasta cerrar la pestaña.";

const casa = mkdtempSync(join(tmpdir(), "nzc-modular-"));
const espacio = join(casa, "Proyectos");
mkdirSync(join(espacio, "Modular"), { recursive: true });
mkdirSync(join(casa, ".organizacion-agentica"), { recursive: true });
writeFileSync(join(casa, ".organizacion-agentica", "espacios.json"), JSON.stringify({ proyectos: [espacio] }));

export const entorno = { USERPROFILE: casa, OA_PROYECTOS: "", OA_PAPELERA_DE_PRUEBA: "1" };
export const limpiar = () => borrarCarpeta(casa, { reintentos: 5, espera: 300 });
export const preparar = ({ repositorio }) => repositorio({ "notas.md": "invitados: 30\n", "Invitados/confirmados.md": "Ana\n" }, "Evento");

export async function correr(e, { comprobar, preparado }) {
	await e.esperarTexto("Sin proyecto", 15000);
	await e.clicEn("Sin proyecto");
	await e.esperarTexto("Crear proyecto", 8000);
	await e.clicEn("Crear proyecto");
	await e.esperarTexto("¿Para qué vas a usar esta carpeta?", 8000);
	await e.clicEn("Modular · con partes que se unen");
	await e.esperarTexto("¿La mueves a Modular?", 8000);
	e.capturar("1-la-mueves");
	comprobar("Pregunta si la mueve, con Moverla marcada, y explica qué pasa con la vieja", e.contiene("★ Moverla a Proyectos\\Modular", "chat") && e.contiene("primera parte del proyecto", "chat") && e.contiene("Papelera de reciclaje", "chat"), e.zona("chat"));
	await e.clicEn("Moverla a");
	await e.esperarTexto("Proyecto nuevo: nombre", 8000);
	await e.tecla("enter", 800);
	await e.esperarTexto("¿Cómo se llama lo que ya tienes?", 8000);
	await e.escribir("Organización");
	await e.tecla("enter", 800);
	await e.esperarTexto("no se cambia después", 8000);
	await e.clicEn("Sí, crearla");
	await e.esperarTexto("es tu proyecto, en", 30000);
	e.capturar("2-movida");
	const nombres = readdirSync(join(espacio, "Modular"));
	comprobar("Un solo proyecto en Modular, con su código y el nombre de la carpeta", nombres.length === 1 && /^\d\d_\d\d_N01 Evento$/.test(nombres[0]), nombres.join(", "));
	const parte = join(espacio, "Modular", nombres[0] ?? "", "Organización");
	comprobar("Sus archivos son la primera parte", readFileSync(join(parte, "notas.md"), "utf8") === "invitados: 30\n" && existsSync(join(parte, "Invitados", "confirmados.md")));
	comprobar("La cabecera dice el proyecto nuevo", /👤 \d\d_\d\d_N01 Evento › .+ · sin/.test(e.pantalla()));
	comprobar("La carpeta vieja sigue intacta y sin ficha", readFileSync(join(preparado.dir, "notas.md"), "utf8") === "invitados: 30\n" && !existsSync(join(preparado.dir, "proyecto.json")));
	comprobar("Queda en el cuadro el pedido de leer lo que ya tiene, sin enviarse", e.contiene("Lee este proyecto una vez y deja su mapa", "chat"), e.zona("chat"));
}
