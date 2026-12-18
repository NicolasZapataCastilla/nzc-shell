import test from "node:test";
import assert from "node:assert/strict";
import { resultadoTrasUnir } from "../lib/resultado.ts";

const parte = "E:\\Proyectos\\26_11_N01 Ejemplo\\1 Principal";

test("cambia la ruta de la carpeta de la rama por la de la parte (con espacios en el nombre)", () => {
  const texto = "Archivo: E:\\Proyectos\\26_11_N01 Ejemplo\\1 Principal\\worktrees\\Precios de productos\\precios.md (unido)";
  assert.equal(resultadoTrasUnir(texto, parte, "Precios de productos"), "Archivo: E:\\Proyectos\\26_11_N01 Ejemplo\\1 Principal\\precios.md (unido)");
});

test("también con barras normales, la carpeta sola y con número", () => {
  assert.equal(resultadoTrasUnir("en E:/Proyectos/26_11_N01 Ejemplo/1 Principal/worktrees/Precios 2.", parte, "Precios"), "en E:\\Proyectos\\26_11_N01 Ejemplo\\1 Principal.");
});

test("no toca otras rutas ni texto sin rutas", () => {
  const otro = "Creado precios.md en E:\\Proyectos\\26_11_N01 Ejemplo\\1 Principal\\precios.md; ver E:\\Otro\\worktrees\\x";
  assert.equal(resultadoTrasUnir(otro, parte, "x"), otro);
});
