import { readFileSync } from "node:fs";
import { join } from "node:path";

export const descripcion = "Configuración inicial con dos cuentas: las cuentas conectadas, cuánto gastar (Equilibrado), una tarjeta por puesto con la sugerencia como texto y nada elegido solo (sin elegir no avanza; Usar lo sugerido o elegir a mano), el resumen y Guardar; después, la pregunta de cómo acompañarte y el recorrido.";

export const diseno = { configuracionHecha: false, recorridoVisto: [] };
export const sinPersona = true;

const PRECIOS = { "falsa-alfa": { input: 0.5, output: 2 }, "falsa-beta": { input: 5, output: 25 } };
export const tuberiaFalsa = {
	modelo: "falsa-alfa",
	otros: ["segunda-cuenta"],
	catalogo: (modelos) => {
		for (const proveedor of Object.values(modelos.providers)) for (const m of proveedor.models) m.reasoning = true;
		const segunda = modelos.providers["segunda-cuenta"];
		segunda.baseUrl = "https://cuenta-de-prueba.invalid/v1";
		for (const m of segunda.models) m.cost = { ...PRECIOS[m.id], cacheRead: 0, cacheWrite: 0 };
	},
};

export const preparar = ({ repositorio }) => repositorio({ "notas.md": "notas\n" });

const leer = (ruta) => JSON.parse(readFileSync(ruta, "utf8"));

export async function correr(e, { comprobar }) {
	await e.esperarTexto("Antes de empezar", 15000);
	e.capturar("1-antes-de-empezar");
	const p1 = e.pantalla();
	comprobar("La primera pantalla explica los cuatro pasos y que es gratis", p1.includes("cuatro pasos") && p1.includes("es gratis"));
	comprobar("El recorrido todavía no aparece", !p1.includes("Bienvenido a nzc-shell"));
	comprobar("Pi no invita a actualizarse (versiones fijas)", !p1.includes("New version") && !p1.includes("Update Available"));

	await e.clicEn("Empezar ›");
	await e.esperarTexto("Tus cuentas de IA", 5000);
	e.capturar("2-tus-cuentas");
	const p2 = e.pantalla();
	comprobar("Paso 1 de 4 lista las dos cuentas con su vía y sus modelos", p2.includes("Paso 1 de 4") && p2.includes("✓ tuberia-falsa · local · 2 modelos") && p2.includes("✓ segunda-cuenta · API · 2 modelos"));
	comprobar("Ofrece las tres formas de conectar otra cuenta", p2.includes("+ Una suscripción") && p2.includes("+ Una clave de API") && p2.includes("+ Un modelo en este equipo"));

	await e.clicEn("Seguir ›");
	await e.esperarTexto("¿Cuánto quieres gastar?", 5000);
	e.capturar("3-cuanto-gastar");
	const p3 = e.pantalla();
	comprobar("Paso 2 de 4 pregunta cuánto gastar con las tres formas", p3.includes("Paso 2 de 4") && p3.includes("[ Ahorro ]") && p3.includes("[ Equilibrado ]") && p3.includes("[ Sin límite ]"));
	await e.clicEn("[ Equilibrado ]");

	await e.esperarTexto("Puesto 1 de", 5000);
	e.capturar("4-principal-sin-elegir");
	const p4 = e.pantalla();
	comprobar("La tarjeta del Principal dice su nivel, qué hace y qué conviene", p4.includes("Dirección") && p4.includes("Conversa contigo") && p4.includes("Conviene: El mejor criterio."));
	comprobar("Nada queda elegido solo: el modelo dice elegir y la sugerencia va como texto", p4.includes("Modelo: [ elegir ▾ ]") && p4.includes("Sugerido: falsa-alfa · segunda-cuenta · alto."));
	comprobar("Con Equilibrado no sugiere el más caro para decidir, y lo dice", e.contiene("de mejor criterio entre tus modelos sin contar el más caro") && !p4.includes("Sugerido: falsa-beta"));
	await e.clicEn("Confirmar ›");
	await e.esperarTexto("Elige el modelo de este puesto", 5000);
	comprobar("Sin elegir no avanza y lo avisa", e.pantalla().includes("Puesto 1 de") && e.pantalla().includes("Elige el modelo de este puesto"));
	await e.clicEn("Usar lo sugerido");
	await e.esperarTexto("Modelo: [ falsa-alfa · segunda-cuenta ▾ ]", 5000);
	comprobar("Usar lo sugerido pone el modelo y el esfuerzo sugeridos", e.pantalla().includes("Esfuerzo: [ alto ▾ ]"));

	await e.clicEn("Confirmar ›");
	await e.esperarTexto("Verificador", 5000);
	comprobar("El Verificador tampoco viene elegido", e.pantalla().includes("Modelo: [ elegir ▾ ]"));
	await e.clicEn("Modelo: [");
	await e.esperarTexto("Verificador: ¿qué modelo?", 5000);
	e.capturar("5-lista-de-modelos");
	await e.clicEn("falsa-alfa · tuberia-falsa");
	await e.esperarTexto("Modelo: [ falsa-alfa · tuberia-falsa ▾ ]", 5000);
	comprobar("Elegido el modelo a mano, el esfuerzo también se elige", e.pantalla().includes("Esfuerzo: [ elegir ▾ ]"));
	await e.clicEn("Confirmar ›");
	await e.esperarTexto("Elige el esfuerzo de este puesto", 5000);
	comprobar("Sin esfuerzo no avanza y lo avisa", e.pantalla().includes("Verificador") && e.pantalla().includes("Elige el esfuerzo de este puesto"));
	await e.clicEn("Esfuerzo: [");
	await e.esperarTexto("Esfuerzo de falsa-alfa", 5000);
	await e.clicEn("medio");
	await e.esperarTexto("Esfuerzo: [ medio ▾ ]", 5000);
	e.capturar("6-verificador-elegido");

	await e.clicEn("Confirmar ›");
	await e.esperarTexto("Explorador", 5000);
	comprobar("Para explorar sugiere el más barato que no es local sin medir", e.pantalla().includes("Sugerido: falsa-alfa · segunda-cuenta · bajo."));
	await e.clicEn("Usar lo sugerido");
	await e.esperarTexto("Esfuerzo: [ bajo ▾ ]", 5000);
	await e.clicEn("Confirmar ›");
	await e.esperarTexto("Trabajador", 5000);
	await e.clicEn("Usar lo sugerido");
	await e.esperarTexto("Esfuerzo: [ bajo ▾ ]", 5000);
	await e.clicEn("Confirmar ›");
	await e.esperarTexto("Tareas pequeñas", 5000);
	e.capturar("7-servicio");
	await e.clicEn("Usar lo sugerido");
	await e.esperarTexto("Esfuerzo: [ bajo ▾ ]", 5000);
	await e.clicEn("Confirmar ›");
	await e.esperarTexto("Tu reparto", 5000);
	e.capturar("8-tu-reparto");
	const p8 = e.pantalla();
	comprobar("El resumen tiene una fila por puesto con su modelo, su cuenta y su esfuerzo", /Verificador\s+falsa-alfa · tuberia-falsa\s+medio/.test(p8) && /Principal\s+falsa-alfa · segunda-cuenta\s+alto/.test(p8) && /Servicio\s+falsa-alfa · segunda-cuenta\s+bajo/.test(p8));
	comprobar("Dice dónde se guarda", p8.includes("«Diario»") && p8.includes("Paso 4 de 4"));

	await e.clicEn("Guardar");
	await e.esperarTexto("¿Cómo quieres que te acompañe nzc-shell?", 10000);
	e.capturar("9-como-acompanarte");
	const p9 = e.pantalla();
	comprobar("Al guardar, una sola pregunta: nuevo o con experiencia", p9.includes("Soy nuevo en esto") && p9.includes("Ya tengo experiencia"));
	comprobar("El recorrido espera a la respuesta", !p9.includes("Bienvenido a nzc-shell"));
	await e.clicEn("Soy nuevo en esto");
	await e.esperarTexto("Bienvenido a nzc-shell", 10000);
	comprobar("Queda guardado cómo acompañar a la persona", leer(join(e.agente, "persona.json")).acompanar === "nuevo");
	e.capturar("10-despues-el-recorrido");
	const reparto = leer(join(e.agente, "reparto.json"));
	const d = reparto.repartos?.Diario ?? {};
	comprobar("Se guardó el reparto «Diario» activo con lo elegido", reparto.activo === "Diario" && d.verificador?.ocupa === "tuberia-falsa/falsa-alfa" && d.verificador?.esfuerzo === "medium" && d.explorador?.ocupa === "segunda-cuenta/falsa-alfa" && d.explorador?.esfuerzo === "low");
	comprobar("Servicio llenó sus tres puestos y el Redactor quedó sin esfuerzo", d.nombrador?.ocupa === "segunda-cuenta/falsa-alfa" && d.consulta?.ocupa === "segunda-cuenta/falsa-alfa" && d.redactor?.ocupa === "segunda-cuenta/falsa-alfa" && !d.redactor?.esfuerzo);
	comprobar("El Principal no tiene fila: es el modelo de la barra", !d.principal);
	const ajustes = leer(join(e.agente, "settings.json"));
	comprobar("El Principal quedó como modelo de las sesiones nuevas", ajustes.defaultProvider === "segunda-cuenta" && ajustes.defaultModel === "falsa-alfa");
	comprobar("Queda anotado que la configuración se hizo", leer(join(e.agente, "diseno-pantalla.json")).configuracionHecha === true);
	comprobar("Después de guardar aparece el recorrido de bienvenida", e.pantalla().includes("Bienvenido a nzc-shell"));
}
