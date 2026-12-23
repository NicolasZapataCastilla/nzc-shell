export const SI = "Sí, guardarlo";
export const NO = "No";

export const REGLA = [
	"<ofrecer_guardar>",
	"When the work for this request produced something worth keeping across sessions (a decision with its reason, a preference the person stated, a real constraint or a non-obvious cause) and the person did not ask to save it, call ofrecer_guardar once, at the end, instead of asking in plain text. Never for routine progress, for facts that can be looked up again in the code or the documents, or for secrets. If the person already asked to save it, just save it.",
	"</ofrecer_guardar>",
].join("\n");

export type Oferta = { nuevoPedido(): void; tomar(): boolean };

export function crearOferta(): Oferta {
	let ofrecida = false;
	return {
		nuevoPedido: () => {
			ofrecida = false;
		},
		tomar: () => {
			if (ofrecida) return false;
			ofrecida = true;
			return true;
		},
	};
}

export const YA_OFRECIDA = "Saving was already offered once in this request. Do not offer it again; finish your answer.";
export const SIN_PANTALLA = "This session has no screen to ask. Do not save it and do not ask in text.";

export function respuestaDe(eleccion: string | undefined): string {
	if (eleccion === SI) return "The person said yes. Save it now with mem_save, following the memory protocol (search first and update the existing memory if it is the same topic), and then say in one line that it was saved.";
	if (eleccion === NO) return "The person said no. Do not save it and do not offer it again in this conversation unless they ask.";
	return "The person closed the question without answering. Do not save it.";
}
