process.removeAllListeners("warning");
const { cambiosDeLaCarpeta, clasificar, informeDeRiesgo } = await import("../../lib/riesgo.ts");

try {
	console.log(informeDeRiesgo(clasificar(cambiosDeLaCarpeta(process.cwd(), process.argv[2] ?? "HEAD"))));
} catch (e) {
	console.log(`Sin comprobar: no pude leer los cambios de Git en esta carpeta (${String(e?.message ?? e).split("\n")[0]}).`);
	process.exitCode = 1;
}
