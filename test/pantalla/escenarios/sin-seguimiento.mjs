import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export const descripcion = "Con 1.200 archivos nuevos que Git no sigue, al abrir ofrece dejar fuera su carpeta: «Sí» la anota en .gitignore; en otro proyecto, «No» lo recuerda y al volver a abrir no pregunta.";

function conBajados(r) {
	for (let i = 0; i < 1200; i++) {
		const c = join(r.dir, "bajado", `p${Math.floor(i / 100)}`);
		if (i % 100 === 0) mkdirSync(c, { recursive: true });
		writeFileSync(join(c, `f${i}.js`), `module.exports = ${i};\n`);
	}
	return r;
}

export function preparar({ repositorio }) {
	const uno = conBajados(repositorio({ "app.ts": "export const total = 1;\n" }));
	const otro = conBajados(repositorio({ "app.ts": "export const total = 2;\n" }, "otro"));
	return { ...uno, otro, borrar: () => { uno.borrar(); otro.borrar(); } };
}

const TITULO = "Miles de archivos que Git no sigue";

export async function correr(e, { comprobar, preparado, abrirOtra }) {
	await e.esperarTexto(TITULO, 40000);
	e.capturar("aviso");
	comprobar("Dice cuántos son y en qué carpeta", e.contiene("Hay 1.200 archivos nuevos") && e.contiene("bajado/ · 1.200 archivos"));
	await e.clicEn("Sí, dejarla fuera de Git");
	await e.esperarTexto("quedó fuera de Git", 15000);
	e.capturar("aceptado");
	const ignorar = readFileSync(join(preparado.dir, ".gitignore"), "utf8");
	comprobar("La carpeta quedó anotada en .gitignore desde la raíz", /^\/bajado\/$/m.test(ignorar), ignorar);
	comprobar("Git ya no la ve como nueva", !preparado.git("status", "--porcelain").includes("bajado/"));

	const otra = await abrirOtra(preparado.otro.dir);
	await otra.esperarTexto(TITULO, 40000);
	await otra.clicEn("No, que Git la siga");
	await otra.esperarTexto("no vuelvo a preguntar", 15000);
	otra.capturar("no-preguntar");
	comprobar("«No» queda recordado en el repositorio", preparado.otro.git("config", "--local", "--get", "nzc.avisoSinSeguimiento").trim() === "no");
	const ignorarOtro = join(preparado.otro.dir, ".gitignore");
	comprobar("«No» no toca .gitignore", !existsSync(ignorarOtro) || !readFileSync(ignorarOtro, "utf8").includes("bajado"));
	await otra.cerrar();

	const deNuevo = await abrirOtra(preparado.otro.dir);
	await deNuevo.esperarTexto("GIT", 40000);
	await new Promise((r) => setTimeout(r, 6000));
	deNuevo.capturar("sin-aviso");
	comprobar("Al volver a abrir ese proyecto no pregunta", !deNuevo.contiene(TITULO));
}
