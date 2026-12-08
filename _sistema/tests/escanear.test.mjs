// Tests del escáner con proyectos ficticios creados en una carpeta temporal.
// Ejecutar: node --test _sistema/tests/escanear.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync, spawnSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const ESCANER = path.join(RAIZ, "_sistema", "scripts", "escanear.mjs");
const VALIDADOR = path.join(RAIZ, "_sistema", "tests", "validar-vault.mjs");

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "cerebro-"));
const madre = path.join(tmp, "proyectos");
const vault = path.join(tmp, "vault");
const escribir = (rel, txt) => {
  const f = path.join(madre, rel);
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, txt);
};
const gitEn = (dir, ...a) => execFileSync("git", ["-C", dir, "-c", "user.name=Test", "-c", "user.email=t@example.com", ...a], { stdio: "ignore" });
const escanear = (...extra) =>
  execFileSync(process.execPath, [ESCANER, "--vault", vault, "--carpetas", madre, "--hoy", "2026-11-18", ...extra], { encoding: "utf8" });
const nota = (rel) => fs.readFileSync(path.join(vault, rel), "utf8");

// --- Proyectos ficticios ---
// app-web: Git con remoto SSH, Next.js, skills con lock, MCP, agentes, tests
escribir("app-web/README.md", "# App Web\n\n![badge](https://x/y.svg)\n\nGestor de tareas de prueba para comprobar el escáner del cerebro digital.\n");
escribir("app-web/package.json", JSON.stringify({ scripts: { test: "vitest run" }, dependencies: { next: "15", react: "19" }, devDependencies: { typescript: "5" } }));
escribir("app-web/ROADMAP.md", "# Roadmap\n");
escribir("app-web/CLAUDE.md", "# Reglas\n");
escribir("app-web/skills-lock.json", JSON.stringify({ skills: { "writing-plans": { source: "autor/pack-skills" }, "tdd": { source: "autor/pack-skills" } } }));
escribir("app-web/.claude/skills/writing-plans/SKILL.md", "---\nname: writing-plans\ndescription: Escribe planes antes de tocar código\n---\n");
escribir("app-web/.claude/skills/revisar/SKILL.md", "---\nname: revisar\ndescription: Revisión previa al merge. (kitpro)\n---\n");
escribir("app-web/.mcp.json", JSON.stringify({ mcpServers: { docs: { type: "http", url: "https://docs.example.com/mcp" }, navegador: { command: "npx", args: ["@acme/browser-mcp@latest", "--headless"] } } }));
escribir("app-web/.claude/agents/auditor.md", "# auditor\n");
fs.mkdirSync(path.join(madre, "app-web", "tests"), { recursive: true });
gitEn(path.join(madre, "app-web"), "init", "-q");
gitEn(path.join(madre, "app-web"), "remote", "add", "origin", "git@github.com:usuario/app-web.git");
gitEn(path.join(madre, "app-web"), "add", ".");
gitEn(path.join(madre, "app-web"), "commit", "-q", "-m", "inicio", "--date", "2026-11-10T10:00:00");
execFileSync("git", ["-C", path.join(madre, "app-web"), "-c", "user.name=T", "-c", "user.email=t@e.com", "commit", "--amend", "-q", "--no-edit"],
  { env: { ...process.env, GIT_COMMITTER_DATE: "2026-11-10T10:00:00" }, stdio: "ignore" });

// script-py: sin Git, Python, comparte la skill del mismo pack
escribir("script-py/main.py", "print('hola')\n");
escribir("script-py/skills-lock.json", JSON.stringify({ skills: { "tdd": { source: "autor/pack-skills" } } }));
// carpetas que deben ignorarse
escribir(".oculta/x.txt", "x");
escribir("node_modules/x/index.js", "");

test("primer escaneo crea notas de proyecto y herramientas", () => {
  const out = escanear();
  assert.match(out, /2 proyectos escaneados: 2 nuevos/);
  const p = nota("01 Proyectos/app-web.md");
  assert.match(p, /^tipo: proyecto$/m);
  assert.match(p, /^estado: activo$/m, "último commit hace 8 días → activo");
  assert.match(p, /^repo: "https:\/\/github.com\/usuario\/app-web"$/m, "remoto SSH normalizado");
  assert.match(p, /^ultimo_commit: 2026-11-10$/m);
  assert.match(p, /Gestor de tareas de prueba/);
  assert.match(p, /Stack:\*\* Next\.js, React, TypeScript\n/);
  assert.match(p, /ROADMAP\.md · CLAUDE\.md · tests/);
  assert.ok(!fs.existsSync(path.join(vault, "01 Proyectos", ".oculta.md")));
  assert.ok(!fs.existsSync(path.join(vault, "01 Proyectos", "node_modules.md")));
  assert.match(nota("01 Proyectos/script-py.md"), /Python/);
});

test("las herramientas se agrupan por paquete y enlazan a los proyectos", () => {
  const pack = nota("05 Herramientas/pack-skills.md");
  assert.match(pack, /^clase: skill$/m);
  assert.match(pack, /^origen: "https:\/\/github.com\/autor\/pack-skills"$/m);
  assert.match(pack, /npx skills add autor\/pack-skills/);
  assert.match(pack, /\[\[app-web\]\], \[\[script-py\]\]/);
  assert.match(pack, /`writing-plans`: Escribe planes/);
  assert.match(nota("05 Herramientas/kitpro.md"), /`revisar`/, "agrupada por la etiqueta (kitpro) de su descripción");
  assert.match(nota("05 Herramientas/docs (MCP).md"), /^origen: "https:\/\/docs.example.com\/mcp"$/m);
  assert.match(nota("05 Herramientas/navegador (MCP).md"), /npmjs.com\/package\/@acme\/browser-mcp"/);
  assert.match(nota("05 Herramientas/Agentes de app-web.md"), /`auditor`/);
});

test("lo generado pasa el validador del vault", () => {
  const out = execFileSync(process.execPath, [VALIDADOR, vault], { encoding: "utf8" });
  assert.match(out, /2 proyectos y 5 herramientas válidos/);
});

test("reescanear no pisa lo escrito a mano y es idempotente", () => {
  const f = path.join(vault, "01 Proyectos", "app-web.md");
  let t = fs.readFileSync(f, "utf8")
    .replace(/^estado: .*$/m, "estado: pausado")
    .replace(/^proxima_accion: .*$/m, 'proxima_accion: "Publicar la beta"')
    .replace("## Objetivo\n", "## Objetivo\nMi texto personal.\n");
  fs.writeFileSync(f, t);
  const h = path.join(vault, "05 Herramientas", "pack-skills.md");
  fs.writeFileSync(h, fs.readFileSync(h, "utf8").replace(/^uso:$/m, "uso: frecuente").replace(/^valoracion:$/m, "valoracion: 5"));

  escribir("app-web/README.md", "# App Web\n\nDescripción nueva tras cambiar el README del proyecto de prueba.\n");
  escanear();
  t = fs.readFileSync(f, "utf8");
  assert.match(t, /^estado: pausado$/m);
  assert.match(t, /^proxima_accion: "Publicar la beta"$/m);
  assert.match(t, /Mi texto personal\./);
  assert.match(t, /Descripción nueva tras cambiar el README/, "el bloque automático sí se actualiza");
  assert.equal(t.split("<!-- escaner:inicio -->").length, 2, "un solo bloque automático");
  const ht = fs.readFileSync(h, "utf8");
  assert.match(ht, /^uso: frecuente$/m);
  assert.match(ht, /^valoracion: 5$/m);

  const out = escanear();
  assert.match(out, /0 nuevos, 0 actualizados/, "un segundo escaneo sin cambios no modifica nada");
});

test("una carpeta que desaparece se avisa pero su nota no se borra", () => {
  fs.rmSync(path.join(madre, "script-py"), { recursive: true });
  const out = escanear();
  assert.match(out, /Notas sin carpeta en este escaneo \(no se tocan\): script-py/);
  assert.ok(fs.existsSync(path.join(vault, "01 Proyectos", "script-py.md")));
});

test("crea la Bandeja de entrada si falta (ya no está en Git) y no la toca si existe", () => {
  const bandeja = path.join(vault, "02 Notas", "Bandeja de entrada.md");
  assert.ok(fs.existsSync(bandeja), "el primer escaneo la creó");
  assert.match(fs.readFileSync(bandeja, "utf8"), /^---\ntipo: nota\n---/);
  fs.writeFileSync(bandeja, "---\ntipo: nota\n---\n- mi idea\n");
  escanear();
  assert.match(fs.readFileSync(bandeja, "utf8"), /mi idea/);
});

test("un escaner.local.json mal formado se rechaza con un error claro y no se toca", () => {
  const cfg = path.join(vault, "_sistema", "config", "escaner.local.json");
  fs.mkdirSync(path.dirname(cfg), { recursive: true });
  fs.writeFileSync(cfg, '{ "carpetas": [');
  assert.throws(
    () => execFileSync(process.execPath, [ESCANER, "--vault", vault, "--hoy", "2026-11-18"], { encoding: "utf8", stdio: "pipe" }),
    (e) => e.status === 2 && /no es JSON válido/.test(String(e.stderr)),
  );
  assert.equal(fs.readFileSync(cfg, "utf8"), '{ "carpetas": [');
});

// --- Robustez (auditoría 2026-11-20): cada caso usa su propio vault temporal ---
const ZONAS = ["Pacific/Kiritimati", "Pacific/Pago_Pago"]; // UTC+14 y UTC-11: en cualquier instante una de las dos cae en otro día que UTC
const diaEn = (zona) => new Intl.DateTimeFormat("sv-SE", { timeZone: zona }).format(new Date());
const escanearEn = (v, carpetas, extra = [], env = {}) =>
  execFileSync(process.execPath, [ESCANER, "--vault", v, "--carpetas", carpetas, ...extra], { encoding: "utf8", env: { ...process.env, ...env } });
const vaultNuevo = () => fs.mkdtempSync(path.join(tmp, "vault-"));

test("las notas nuevas llevan el campo entregable, como la plantilla", () => {
  const v = vaultNuevo();
  escanearEn(v, madre, ["--hoy", "2026-11-18"]);
  assert.match(fs.readFileSync(path.join(v, "01 Proyectos", "app-web.md"), "utf8"), /^proxima_accion: ""\nentregable: ""\nrepo: /m);
});

test("«hoy» es la fecha local del equipo, no la de UTC", () => {
  for (const zona of ZONAS) {
    const v = vaultNuevo();
    escanearEn(v, madre, [], { TZ: zona });
    assert.match(fs.readFileSync(path.join(v, "01 Proyectos", "app-web.md"), "utf8"), new RegExp(`^escaneado: ${diaEn(zona)}$`, "m"), zona);
  }
});

test("una nota con finales de línea CRLF sigue siendo CRLF tras reescanear", () => {
  const v = vaultNuevo();
  escanearEn(v, madre, ["--hoy", "2026-11-18"]);
  const f = path.join(v, "01 Proyectos", "app-web.md");
  fs.writeFileSync(f, fs.readFileSync(f, "utf8").replace(/\r?\n/g, "\r\n"));
  escanearEn(v, madre, ["--hoy", "2026-11-19"]);
  const t = fs.readFileSync(f, "utf8");
  assert.match(t, /^escaneado: 2026-11-19\r$/m);
  assert.ok(!/(?<!\r)\n/.test(t), "hay saltos de línea LF sueltos");
});

test("una nota con BOM UTF-8 se actualiza sin duplicar el frontmatter", () => {
  const v = vaultNuevo();
  escanearEn(v, madre, ["--hoy", "2026-11-18"]);
  const f = path.join(v, "01 Proyectos", "app-web.md");
  const BOM = String.fromCharCode(0xfeff);
  fs.writeFileSync(f, BOM + fs.readFileSync(f, "utf8"));
  escanearEn(v, madre, ["--hoy", "2026-11-19"]);
  const t = fs.readFileSync(f, "utf8");
  assert.ok(t.startsWith(BOM + "---\n"), "se conserva el BOM");
  assert.equal(t.match(/^tipo: proyecto$/gm).length, 1);
  assert.match(t, /^escaneado: 2026-11-19$/m);
});

// AUD-001: prepara una nota de proyecto con un campo manual, la transforma y vuelve a escanear.
const reescanearTras = (transformar) => {
  const v = vaultNuevo();
  escanearEn(v, madre, ["--hoy", "2026-11-18"]);
  const f = path.join(v, "01 Proyectos", "app-web.md");
  const antes = transformar(fs.readFileSync(f, "utf8").replace(/^estado: .*$/m, "estado: bloqueado"));
  fs.writeFileSync(f, antes);
  const salida = escanearEn(v, madre, ["--hoy", "2026-11-19"]);
  return { antes, salida, despues: fs.readFileSync(f, "utf8") };
};

test("líneas en blanco o espacios antes del frontmatter no lo duplican", () => {
  for (const inicio of ["\n", "\r\n\r\n", "  ", "\t\n  ", String.fromCharCode(0xfeff) + "\n"]) {
    const { despues } = reescanearTras((t) => inicio + t);
    const caso = JSON.stringify(inicio);
    assert.match(despues, /^﻿?---\r?\n/, caso);
    assert.equal(despues.match(/^tipo: proyecto\r?$/gm).length, 1, caso);
    assert.equal(despues.match(/^escaneado: /gm).length, 1, caso);
    assert.match(despues, /^estado: bloqueado\r?$/m, caso);
    assert.match(despues, /^escaneado: 2026-11-19\r?$/m, caso);
  }
});

test("un frontmatter vacío se rellena sin tragarse una línea --- del cuerpo", () => {
  const cuerpo = "# Mía\n\ntexto\n\n---\n\nmás texto\n";
  const { despues } = reescanearTras(() => `---\n---\n${cuerpo}`);
  assert.match(despues, /^---\nrepo: /);
  assert.ok(despues.includes(`\n---\n${cuerpo.trimEnd()}\n`), despues);
});

test("una nota sin frontmatter no se toca y se avisa de que se omite", () => {
  for (const texto of ["# Solo cuerpo\n\n---\n\nfin\n", "---\nsin cierre\n", ""]) {
    const { antes, despues, salida } = reescanearTras(() => texto);
    assert.equal(despues, antes);
    assert.match(salida, /Omitidas por no tener frontmatter \(no se tocan\): app-web/);
    assert.match(salida, /proyectos escaneados: 0 nuevos, 0 actualizados/);
  }
});

test("tres proyectos con el mismo nombre en carpetas madre con el mismo nombre no pisan la misma nota", () => {
  const raiz = fs.mkdtempSync(path.join(tmp, "madres-"));
  const madres = ["a", "b", "c"].map((x) => {
    const m = path.join(raiz, x, "proyectos");
    fs.mkdirSync(path.join(m, "app"), { recursive: true });
    fs.writeFileSync(path.join(m, "app", "main.py"), "print(1)\n");
    return m;
  });
  const v = vaultNuevo();
  assert.match(escanearEn(v, madres.join(";")), /3 proyectos escaneados: 3 nuevos/);
  const rutas = fs.readdirSync(path.join(v, "01 Proyectos")).filter((n) => n.startsWith("app")).sort();
  assert.deepEqual(rutas, ["app (proyectos 2).md", "app (proyectos).md", "app.md"]);
});

test("dos proyectos que solo difieren en mayúsculas no comparten nota (Windows no las distingue)", () => {
  const raiz = fs.mkdtempSync(path.join(tmp, "mayusculas-"));
  const madres = [["uno", "App"], ["dos", "app"]].map(([m, n]) => {
    fs.mkdirSync(path.join(raiz, m, n), { recursive: true });
    fs.writeFileSync(path.join(raiz, m, n, "main.py"), "print(1)\n");
    return path.join(raiz, m);
  });
  const v = vaultNuevo();
  assert.match(escanearEn(v, madres.join(";")), /2 proyectos escaneados: 2 nuevos/);
  assert.deepEqual(fs.readdirSync(path.join(v, "01 Proyectos")).sort(), ["App.md", "app (dos).md"]);
});

test("una carpeta sin stack ni repositorio se registra como proyecto personal", () => {
  const m = fs.mkdtempSync(path.join(tmp, "personal-"));
  fs.mkdirSync(path.join(m, "reforma-casa"));
  fs.writeFileSync(path.join(m, "reforma-casa", "presupuesto.txt"), "pendiente\n");
  const v = vaultNuevo();
  escanearEn(v, m, ["--hoy", "2026-11-18"]);
  assert.match(fs.readFileSync(path.join(v, "01 Proyectos", "reforma-casa.md"), "utf8"), /^categoria: personal$/m);
});

test("dos paquetes con el mismo nombre final no comparten ficha, en cualquier orden", () => {
  const raiz = fs.mkdtempSync(path.join(tmp, "colision-"));
  const [x, y] = ["a", "b"].map((dueño) => {
    const m = path.join(raiz, dueño);
    fs.mkdirSync(path.join(m, `app-${dueño}`), { recursive: true });
    fs.writeFileSync(path.join(m, `app-${dueño}`, "skills-lock.json"), JSON.stringify({ skills: { [`skill-${dueño}`]: { source: `${dueño}/skills` } } }));
    return m;
  });
  for (const orden of [`${x};${y}`, `${y};${x}`]) {
    const v = vaultNuevo();
    const dir = path.join(v, "05 Herramientas");
    for (let vez = 0; vez < 2; vez++) {
      assert.match(escanearEn(v, orden), /2 herramientas/);
      assert.deepEqual(fs.readdirSync(dir).sort(), ["skills (a).md", "skills (b).md"], orden);
      for (const d of ["a", "b"]) {
        const ficha = fs.readFileSync(path.join(dir, `skills (${d}).md`), "utf8");
        assert.match(ficha, new RegExp(`^origen: "https://github.com/${d}/skills"$`, "m"), orden);
        assert.match(ficha, new RegExp(`^uso_en: \\["\\[\\[app-${d}\\]\\]"\\]$`, "m"), orden);
      }
    }
    // La ficha mezclada que dejó el escáner anterior no se toca: se avisa.
    const antigua = path.join(dir, "skills.md");
    fs.writeFileSync(antigua, "escrita a mano\n");
    const r = spawnSync(process.execPath, [ESCANER, "--vault", v, "--carpetas", orden], { encoding: "utf8" });
    assert.match(r.stderr, /skills\.md/);
    assert.equal(fs.readFileSync(antigua, "utf8"), "escrita a mano\n");
  }
});

test("si una nota cambia mientras se escanea, no se pisa, se avisa, se sigue y sale con 1", () => {
  const v = vaultNuevo();
  escanearEn(v, madre, ["--hoy", "2026-11-18"]);
  // Módulo precargado que edita la nota justo después de que el escáner la lea por primera vez.
  const intruso = path.join(tmp, "intruso.mjs");
  fs.writeFileSync(intruso, `
import fs from "node:fs";
const leer = fs.readFileSync;
let hecho = false;
fs.readFileSync = (f, ...a) => {
  const r = leer(f, ...a);
  if (!hecho && String(f) === process.env.NOTA_INTRUSA) { hecho = true; fs.appendFileSync(f, "editado durante el escaneo"); }
  return r;
};
`);
  const f = path.join(v, "01 Proyectos", "app-web.md");
  const original = fs.readFileSync(f, "utf8");
  const r = spawnSync(process.execPath, ["--import", pathToFileURL(intruso).href, ESCANER, "--vault", v, "--carpetas", madre, "--hoy", "2026-11-19"],
    { encoding: "utf8", env: { ...process.env, NOTA_INTRUSA: f } });
  assert.equal(r.status, 1, r.stderr);
  assert.match(r.stderr, /app-web\.md: la nota cambió/);
  assert.equal(fs.readFileSync(f, "utf8"), original + "editado durante el escaneo");
  const fichas = path.join(v, "05 Herramientas"); // se procesan después de los proyectos
  assert.match(fs.readFileSync(path.join(fichas, fs.readdirSync(fichas)[0]), "utf8"), /^escaneado: 2026-11-19$/m);
  assert.ok(!fs.existsSync(f + ".tmp"));
});

test("una carpeta sin permisos se avisa y el escaneo sigue con las demás", () => {
  const m = fs.mkdtempSync(path.join(tmp, "permisos-"));
  for (const n of ["bloqueada", "libre"]) {
    fs.mkdirSync(path.join(m, n));
    fs.writeFileSync(path.join(m, n, "main.py"), "print(1)\n");
  }
  // Módulo precargado que simula un permiso denegado al resolver la carpeta bloqueada.
  const denegar = path.join(tmp, "denegar.mjs");
  fs.writeFileSync(denegar, `
import fs from "node:fs";
const real = fs.realpathSync;
fs.realpathSync = (f, ...a) => {
  if (String(f) === process.env.CARPETA_BLOQUEADA) throw Object.assign(new Error("permiso denegado"), { code: "EACCES" });
  return real(f, ...a);
};
`);
  const v = vaultNuevo();
  const r = spawnSync(process.execPath, ["--import", pathToFileURL(denegar).href, ESCANER, "--vault", v, "--carpetas", m, "--hoy", "2026-11-18"],
    { encoding: "utf8", env: { ...process.env, CARPETA_BLOQUEADA: path.join(m, "bloqueada") } });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stderr, /bloqueada.*EACCES/);
  assert.match(r.stdout, /1 proyectos escaneados: 1 nuevos/);
  assert.deepEqual(fs.readdirSync(path.join(v, "01 Proyectos")), ["libre.md"]);
});

// FEAT-012: al terminar, el escáner valida las notas del vault (también las que no toca) y avisa sin abortar.
test("al terminar valida las notas del vault y muestra los errores", () => {
  const v = vaultNuevo();
  fs.mkdirSync(path.join(v, "01 Proyectos"), { recursive: true });
  fs.writeFileSync(path.join(v, "01 Proyectos", "a-mano.md"),
    "---\ntipo: proyecto\ncategoria: codigo\nestado: inventado\nprioridad: media\nprogreso: 0\nultima_revision: 2026-11-18\nproxima_accion: \"\"\n---\n");
  const r = spawnSync(process.execPath, [ESCANER, "--vault", v, "--carpetas", madre, "--hoy", "2026-11-18"], { encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout + r.stderr, /a-mano\.md: `estado: inventado` no es válido/);
});

test.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
