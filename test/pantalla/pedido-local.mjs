export function pedidoPermitido({ cabeceras, url, puerto, clave }) {
	const host = String(cabeceras.host ?? "").toLowerCase();
	if (host !== `127.0.0.1:${puerto}` && host !== `localhost:${puerto}`) return false;
	if (cabeceras.origin) return false;
	const sitio = cabeceras["sec-fetch-site"];
	if (sitio && sitio !== "none" && sitio !== "same-origin") return false;
	return new URL(url, `http://127.0.0.1:${puerto}`).searchParams.get("k") === clave;
}
