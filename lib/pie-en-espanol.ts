const PALABRAS: [RegExp, string][] = [
	[/ submit(?=\x1b|\s|$)/, " aceptar"],
	[/ newline(?=\x1b|\s|$)/, " otra línea"],
	[/ external editor(?=\x1b|\s|$)/, " abrir en otro editor"],
	[/ cancel(?=\x1b|\s|$)/, " cancelar"],
];

export function pieEnEspanol(texto: string): string {
	if (!/ submit(?=\x1b|\s|$)/.test(texto) || !/ cancel(?=\x1b|\s|$)/.test(texto)) return texto;
	return PALABRAS.reduce((s, [ingles, espanol]) => s.replace(ingles, espanol), texto);
}
