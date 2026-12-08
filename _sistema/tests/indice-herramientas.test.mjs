// Las estrellas del índice de herramientas no rompen la vista con valores fuera de rango (AUD-022).
// Ejecutar desde la raíz del repo: node --test _sistema/tests/indice-herramientas.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const indice = fs.readFileSync(new URL("../../05 Herramientas/_Índice de herramientas.md", import.meta.url), "utf8");
const estrellas = new Function(`${indice.match(/^const estrellas = .*$/m)[0]}\nreturn estrellas;`)();

test("una valoración de 1 a 5 se pinta con estrellas y una vacía con un guion", () => {
  assert.equal(estrellas(3), "★★★☆☆");
  assert.equal(estrellas(5), "★★★★★");
  for (const v of [null, undefined, ""]) assert.equal(estrellas(v), "—");
});

test("una valoración fuera de rango o no numérica no rompe el índice y queda marcada", () => {
  for (const v of [7, -1, 0, "abc", 3.5]) assert.equal(estrellas(v), `⚠ ${v}`);
});
