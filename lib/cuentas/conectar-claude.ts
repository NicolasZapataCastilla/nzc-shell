import type { ExtensionContext } from "@earendil-works/pi-coding-agent";
import { pedirTexto } from "../selector.ts";
import { ambienteParaEntrar, chromeParaEntrar, entrarEnClaude, estadoDeClaude, programaDeClaude, salirDeClaude, ultimaLinea } from "./sesion-claude.ts";

const ESPERA_MS = 10 * 60_000;

export const OPCION_CLAUDE = "Claude, con tu suscripción";

export const hayClaudePropio = (): boolean => Boolean(programaDeClaude());

const describir = (e: { suscripcion?: string; correo?: string }) => [e.correo, e.suscripcion && `suscripción ${e.suscripcion}`].filter(Boolean).join(", ");

export async function conectarClaude(ctx: ExtensionContext): Promise<boolean> {
	const programa = programaDeClaude();
	if (!programa) {
		ctx.ui.notify("Claude no está en esta instalación: vuelve a correr el instalador de nzc-shell (instalar.ps1) y elige la suscripción de Claude.", "warning");
		return false;
	}
	const antes = estadoDeClaude(programa);
	if (antes.conectada) {
		ctx.ui.notify(`Claude ya está conectado${describir(antes) ? ` (${describir(antes)})` : ""}. Para cambiar de cuenta, desconéctala primero.`, "info");
		return true;
	}
	const chrome = chromeParaEntrar();
	const entrada = entrarEnClaude(programa, ambienteParaEntrar(process.env, chrome));
	const reloj = setTimeout(() => entrada.detener(), ESPERA_MS);
	reloj.unref?.();
	const cerrar = new AbortController();
	void entrada.terminado.then(() => cerrar.abort());
	const codigo = await pedirTexto(
		ctx,
		"Conectar Claude",
		`Se abrió la página de Claude en ${chrome ? "Chrome" : "tu navegador"}: entra con tu cuenta y esta ventana se cierra sola al terminar. Si la página te muestra un código, cópialo, pégalo aquí y presiona Enter.`,
		{ signal: cerrar.signal },
	);
	const cancelado = !codigo?.trim() && !cerrar.signal.aborted;
	if (codigo?.trim()) {
		entrada.pegarCodigo(codigo);
		ctx.ui.notify("Comprobando el código…", "info");
		setTimeout(() => entrada.detener(), 60_000).unref?.();
	} else if (cancelado) entrada.detener();
	const fin = await entrada.terminado;
	clearTimeout(reloj);
	const despues = estadoDeClaude(programa);
	if (despues.conectada) {
		ctx.ui.notify(`Claude conectado${describir(despues) ? `: ${describir(despues)}` : ""}.`, "info");
		return true;
	}
	const motivo = cancelado ? "lo cancelaste" : ultimaLinea(fin.salida) || `Claude Code salió con ${fin.codigo}`;
	ctx.ui.notify(`Claude no quedó conectado (${motivo}).`, "warning");
	return false;
}

export function desconectarClaude(ctx: ExtensionContext): void {
	const programa = programaDeClaude();
	if (!programa) return;
	if (!estadoDeClaude(programa).conectada) {
		ctx.ui.notify("Claude no estaba conectado.", "info");
		return;
	}
	if (salirDeClaude(programa)) ctx.ui.notify("Claude desconectado.", "info");
	else ctx.ui.notify("No se pudo desconectar Claude.", "error");
}
