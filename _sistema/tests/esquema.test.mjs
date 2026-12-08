// Coherencia del esquema único (ADR-0006, FEAT-012): `_sistema/esquema.json` define valores, rangos y umbrales.
// Lo que no puede leer JSON (consultas DQL, textos de ayuda) es un espejo y estos tests comprueban que coincide.
// Ejecutar desde la raíz del repo: node --test _sistema/tests/esquema.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const leer = (ruta) => fs.readFileSync(path.join(RAIZ, ruta), "utf8");
const ESQUEMA = JSON.parse(leer("_sistema/esquema.json"));
const U = ESQUEMA.umbrales_dias;

for (const ruta of ["00 Panel.md", "_sistema/plantillas/Revisión semanal.md"]) {
  test(`los umbrales de ${ruta} coinciden con el esquema`, () => {
    const t = leer(ruta);
    const comprobar = (re, esperado, que) => {
      const n = [...t.matchAll(re)].map((m) => Number(m[1]));
      assert.ok(n.length, `${que}: no aparece`);
      assert.deepEqual(n, n.map(() => esperado), que);
    };
    comprobar(/ultima_revision > dur\((\d+) days\)/g, U.estancado, "estancado");
    comprobar(/estancado \(\+(\d+) días\)/g, U.estancado, "etiqueta de estancado");
    comprobar(/ultima_actividad > dur\((\d+) days\)/g, U.sin_actividad, "sin actividad");
    comprobar(/sin actividad \(\+(\d+) días\)/g, U.sin_actividad, "etiqueta de sin actividad");
    comprobar(/ultimo_push > dur\((\d+) days\)/g, U.sin_push, "sin push");
    comprobar(/sin push \(\+(\d+) días\)/g, U.sin_push, "etiqueta de sin push");
    comprobar(/fecha_limite - date\(today\) < dur\((\d+) days\)/g, U.limite_cercano, "límite cercano");
  });
}

test("la plantilla con preguntas ofrece exactamente los valores del esquema", () => {
  const t = leer("_sistema/plantillas/Proyecto con preguntas.md");
  for (const [campo, etiqueta] of [["categoria", "Categoría"], ["estado", "Estado"], ["prioridad", "Prioridad"]]) {
    const m = t.match(new RegExp(`elegir\\((\\[[^\\]]*\\]), "${etiqueta}"\\)`));
    assert.ok(m, campo);
    assert.deepEqual(JSON.parse(m[1]).sort(), [...ESQUEMA.proyecto.valores[campo]].sort(), campo);
  }
});

// Textos de ayuda: nombran todos los valores, para que un valor nuevo del esquema no se quede sin documentar.
const ESPEJOS = {
  "_sistema/plantillas/Proyecto.md": ["proyecto", ["categoria", "estado", "prioridad"]],
  "_sistema/plantillas/Herramienta.md": ["herramienta", ["clase", "uso"]],
  ".claude/agents/gestor-proyectos.md": ["herramienta", ["clase", "uso"]],
  "_sistema/scripts/escanear.mjs": ["herramienta", ["uso"]],
};

test("los textos de ayuda nombran todos los valores del esquema", () => {
  for (const [ruta, [tipo, campos]] of Object.entries(ESPEJOS)) {
    const t = leer(ruta);
    for (const c of campos) for (const v of ESQUEMA[tipo].valores[c]) assert.match(t, new RegExp(`\\b${v}\\b`), `${ruta}: falta \`${v}\` (${c})`);
  }
});

// AUD-030: fuera del esquema y de sus espejos comprobados, nadie repite una lista completa de valores.
test("las listas de valores solo están en el esquema y en sus espejos", () => {
  const permitidos = new Set(["_sistema/esquema.json", "_sistema/plantillas/Proyecto con preguntas.md", ...Object.keys(ESPEJOS)]);
  const listas = Object.values(ESQUEMA).flatMap((t) => Object.values(t.valores ?? {}))
    .map((vals) => new RegExp(vals.map((v) => `\\b${v}\\b`).join("(?:\\W|\\b[oy]\\b)+")));
  const archivos = execFileSync("git", ["-C", RAIZ, "ls-files", "-z"], { encoding: "utf8" }).split("\0")
    .filter((f) => /\.(md|mjs|js|json|yml)$/.test(f) && !f.startsWith("docs/") && !permitidos.has(f));
  const repetidos = archivos.filter((f) => fs.existsSync(path.join(RAIZ, f)) && listas.some((re) => re.test(leer(f))));
  assert.deepEqual(repetidos, []);
});

test("el validador, estado.mjs y el Diagnóstico leen el esquema", () => {
  for (const ruta of ["_sistema/tests/validar-vault.mjs", "_sistema/scripts/estado.mjs", "_sistema/Diagnóstico.md"]) {
    assert.match(leer(ruta), /esquema\.json/, ruta);
  }
  assert.doesNotMatch(leer("_sistema/scripts/estado.mjs"), /[<>] (14|30)\b/, "estado.mjs no fija umbrales propios");
  assert.match(leer("_sistema/Diagnóstico.md"), /05 Herramientas/, "el Diagnóstico valida también las herramientas");
});
