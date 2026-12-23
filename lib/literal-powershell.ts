export const literalDePowerShell = (texto: string): string => `'${texto.replace(/['\u2018\u2019\u201A\u201B]/g, "$&$&")}'`;
