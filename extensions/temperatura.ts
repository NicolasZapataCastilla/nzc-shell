import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { conTemperatura } from "../lib/temperatura.ts";

export default function temperatura(pi: ExtensionAPI): void {
	const valor = process.env.OA_TEMPERATURA;
	if (valor === undefined) return;
	pi.on("before_provider_request", (evento) => conTemperatura((evento as { payload?: unknown }).payload, valor));
}
