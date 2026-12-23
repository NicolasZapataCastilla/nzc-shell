import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export const descripcion = "ORQUESTACIÓN asigna por nivel: PUESTOS muestra Alto, Medio y Bajo; un clic en Bajo y un modelo deja los cinco puestos de ese nivel iguales con respaldo de otro proveedor; Alto cambia el modelo de la barra y cada conversación nueva arranca con él; el nombre de fábrica pasa a «Varios proveedores»; lo fino por puesto queda plegado.";

export const tuberiaFalsa = { modelo: "falsa-alfa" };

export const diseno = { altoAbajo: 6 };

export const preparar = ({ repositorio }) => repositorio({ "notas.md": "notas\n" });

const ALFA = "tuberia-falsa/falsa-alfa";
const BETA = "tuberia-falsa/falsa-beta";
const BAJO = ["explorador", "trabajador", "redactor", "nombrador", "consulta"];

export async function correr(e, { comprobar }) {
	await e.esperarTexto("falsa-alfa", 15000);
	writeFileSync(join(e.agente, "reparto.json"), JSON.stringify({ activo: "Un proveedor", repartos: { "Un proveedor": { verificador: { ocupa: ALFA, respaldo: [] } } } }));
	await e.clicEn("ORQ");
	await e.esperarTexto("Asignación: Un proveedor", 10000);
	await e.esperarTexto("Bajo · ayuda al Alto", 5000);
	e.capturar("1-tres-niveles");
	const p1 = e.zona("panel");
	const entre = (texto, desde, hasta) => (texto.split(desde)[1] ?? "").split(hasta)[0];
	comprobar("PUESTOS muestra los tres niveles con lo que hace cada uno", p1.includes("Alto · decide y hace el trabajo") && p1.includes("Medio · revisa el trabajo") && p1.includes("Bajo · ayuda al Alto"));
	comprobar("El Alto es el modelo de la barra y el Medio, el de su fila", entre(p1, "Alto · decide", "Medio").includes("falsa-alfa") && entre(p1, "Medio · revisa", "Bajo").includes("falsa-alfa"));
	comprobar("El Bajo sin modelo dice que usa el de la conversación", entre(p1, "Bajo · ayuda al Alto", "Ajuste fino").includes("el de la conversación"));
	comprobar("Debajo de cada nivel van sus puestos", entre(p1, "Alto · decide", "Medio").includes("Principal") && entre(p1, "Medio · revisa", "Bajo").includes("Verificador") && e.contiene("Explorador, Trabajador, Redactor,", "panel"));
	comprobar("Lo fino por puesto queda plegado", p1.includes("▸ Ajuste fino por puesto") && !p1.includes("▸ Explorador"));
	await e.clicEn("Ajuste fino por puesto");
	await e.esperarTexto("▸ Verificador", 5000);
	e.capturar("1b-un-proveedor-sin-aviso");
	comprobar("Con un solo proveedor no avisa que el Verificador no cambia de proveedor", !e.zona("panel").includes("solo tiene modelos de un proveedor"));
	await e.clicEn("Ajuste fino por puesto");

	await e.clicEn("Bajo · ayuda al Alto");
	await e.esperarTexto("Nivel bajo: ayuda al Alto", 5000);
	e.capturar("2-elegir-modelo");
	const p2 = e.pantalla();
	comprobar("La lista de modelos usa nombres legibles, sin el proveedor delante", p2.includes("falsa-beta") && !p2.includes(BETA));
	await e.clicEn("falsa-beta", { desdeFila: e.ubicar("Nivel bajo: ayuda al Alto").fila });
	await e.esperarTexto("Si se queda sin cupo, pasa solo a falsa-alfa", 5000);
	const guardado = JSON.parse(readFileSync(join(e.agente, "reparto.json"), "utf8"));
	const r = guardado.repartos["Varios proveedores"] ?? {};
	comprobar("Los cinco puestos del nivel bajo quedan con falsa-beta y respaldo falsa-alfa", BAJO.every((p) => r[p]?.ocupa === BETA && r[p]?.respaldo?.[0]?.ocupa === ALFA));
	comprobar("Al usar dos proveedores, «Un proveedor» pasa a llamarse «Varios proveedores»", guardado.activo === "Varios proveedores" && !guardado.repartos["Un proveedor"]);
	await e.esperarTexto("Asignación: Varios proveedores", 5000);

	await e.clicEn("Alto · decide y hace el trabajo");
	await e.esperarTexto("Nivel alto: decide y hace el trabajo", 5000);
	await e.clicEn("falsa-beta", { desdeFila: e.ubicar("Nivel alto: decide y hace el trabajo").fila });
	await e.esperarTexto("Ya está en la barra", 5000);
	const tras = JSON.parse(readFileSync(join(e.agente, "reparto.json"), "utf8"));
	comprobar("El Alto se guarda en la asignación", tras.repartos["Varios proveedores"]?.principal?.ocupa === BETA);
	const fin = Date.now() + 5000;
	while (!e.lineas().slice(-4).join("\n").includes("falsa-beta") && Date.now() < fin) await new Promise((r) => setTimeout(r, 200));
	comprobar("Elegir el Alto cambia el modelo de la barra", e.lineas().slice(-4).join("\n").includes("falsa-beta"));
	e.capturar("3-niveles-asignados");

	await e.clicEn("Ajuste fino por puesto");
	await e.esperarTexto("▸ Explorador", 5000);
	e.capturar("4-ajuste-fino");
	comprobar("El ajuste fino muestra cada puesto con su modelo", /Explorador\s+falsa-beta \+1/.test(e.zona("panel")));
	comprobar("El Principal muestra el modelo del Alto, no la palabra barra", /Principal\s+falsa-beta/.test(e.zona("panel")));

	const otra = JSON.parse(readFileSync(join(e.agente, "reparto.json"), "utf8"));
	otra.repartos["Varios proveedores"].principal = { ocupa: ALFA, esfuerzo: "medium", respaldo: [] };
	writeFileSync(join(e.agente, "reparto.json"), JSON.stringify(otra));
	await e.escribir("/new");
	await e.tecla("enter", 500);
	const hasta = Date.now() + 8000;
	while (!e.lineas().slice(-4).join("\n").includes("falsa-alfa") && Date.now() < hasta) await new Promise((r) => setTimeout(r, 200));
	e.capturar("5-conversacion-nueva-con-el-alto");
	comprobar("Una conversación nueva arranca con el Alto de la asignación en la barra, aunque la barra tuviera otro", e.lineas().slice(-4).join("\n").includes("falsa-alfa"));
}
