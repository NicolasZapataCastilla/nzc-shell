import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

export const descripcion = "Pegar una clave en el cuadro del chat y enviarla: nzc-shell avisa que la ocultó y la clave no queda en la conversación guardada ni en la pantalla.";

const claveFalsa = () => "sk-" + "Qw7".repeat(11);

export const preparar = ({ repositorio }) => repositorio({ "notas.md": "# Prueba\n" });

function textoDeLasSesiones(carpeta) {
	let todo = "";
	const recorrer = (d) => {
		let lista = [];
		try { lista = readdirSync(d); } catch { return; }
		for (const n of lista) {
			const p = join(d, n);
			if (statSync(p).isDirectory()) recorrer(p);
			else if (n.endsWith(".jsonl")) todo += readFileSync(p, "utf8");
		}
	};
	recorrer(carpeta);
	return todo;
}

export async function correr(e, { comprobar }) {
	await e.escribir(`Guarda esta clave en la conexión de DeepSeek: DEEPSEEK_API_KEY=${claveFalsa()}`, 600);
	e.capturar("clave-escrita");
	await e.tecla("enter", 2500);
	await e.esperarTexto("Ocultaste una clave", 10000);
	e.capturar("clave-oculta");
	comprobar("Avisa que ocultó la clave y que no se mandó a la IA", e.pantalla().includes("no se mandó a la IA"));
	comprobar("La clave ya no se ve en la pantalla", !e.pantalla().includes(claveFalsa()));
	comprobar("La clave no quedó en la conversación guardada", !textoDeLasSesiones(join(e.agente, "sessions")).includes(claveFalsa()));
	await e.tecla("arriba", 800);
	e.capturar("flecha-arriba");
	comprobar("La flecha arriba no vuelve a mostrar la clave", !e.pantalla().includes(claveFalsa()));
}
