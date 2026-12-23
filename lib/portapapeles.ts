import { writeFileSync } from "node:fs";
import { copyToClipboard } from "@earendil-works/pi-coding-agent";

export async function alPortapapeles(texto: string): Promise<void> {
	const simulado = process.env.OA_PORTAPAPELES;
	if (simulado) writeFileSync(simulado, texto);
	else await copyToClipboard(texto);
}
