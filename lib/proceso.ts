import { ToolExecutionComponent } from "@earendil-works/pi-coding-agent";

let ocultas = false;
let envuelto = false;

function envolver(): void {
	if (envuelto) return;
	envuelto = true;
	const molde = ToolExecutionComponent.prototype as unknown as { render(ancho: number): string[] };
	const original = molde.render;
	molde.render = function (this: unknown, ancho: number): string[] {
		return ocultas ? [] : original.call(this, ancho);
	};
}

export function ocultarHerramientas(si: boolean): void {
	envolver();
	ocultas = si;
}

export const herramientasOcultas = () => ocultas;
