import { ExtensionEditorComponent, ExtensionInputComponent } from "@earendil-works/pi-coding-agent";
import { pieEnEspanol } from "./pie-en-espanol.ts";

type Hijo = { text?: unknown; setText?: (texto: string) => void };
type Molde = { children: Hijo[]; render(ancho: number): string[] };

let envueltas = false;

export function ventanasDeTextoEnEspanol(): void {
	if (envueltas) return;
	envueltas = true;
	for (const clase of [ExtensionInputComponent, ExtensionEditorComponent]) {
		const molde = clase?.prototype as unknown as Molde | undefined;
		if (!molde) continue;
		const original = molde.render;
		molde.render = function (this: Molde, ancho: number): string[] {
			const pie = this.children.findLast((h) => typeof h.text === "string" && pieEnEspanol(h.text) !== h.text);
			if (pie) pie.setText?.(pieEnEspanol(pie.text as string));
			return original.call(this, ancho);
		};
	}
}
