import { createServer } from "node:http";
createServer((_q, s) => { s.writeHead(200, { "Content-Type": "text/html; charset=utf-8" }); s.end("<!doctype html><title>Prueba</title><h1>ok</h1><button onclick=\"this.textContent='cobrado'\">Cobrar</button>"); })
  .listen(4400, () => console.log("Listo en http://localhost:4400"));
