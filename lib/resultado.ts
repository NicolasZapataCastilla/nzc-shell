const escapar = (t: string) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const patronDe = (ruta: string) =>
	ruta
		.replace(/[\\/]+$/, "")
		.split(/[\\/]+/)
		.map(escapar)
		.join("[\\\\/]");

export function resultadoTrasUnir(texto: string, parte: string, carpetaRama: string): string {
	const re = new RegExp(`${patronDe(parte)}[\\\\/]worktrees[\\\\/]${escapar(carpetaRama)}(?: \\d+)?(?=[\\\\/]|[\\s).,;:]|$)`, "gi");
	return texto.replace(re, parte.replace(/[\\/]+$/, ""));
}
