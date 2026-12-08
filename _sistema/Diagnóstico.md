---
tipo: sistema
---

# Diagnóstico

Ábrela después de clonar o si algo del [[00 Panel|Panel]] no se ve bien. Nada debería salir en ❌; ⚪ indica algo aún sin configurar u opcional.

```dataviewjs
const filas = [];
const ok = (nombre, bien, detalle = "") => filas.push([bien === null ? "⚪" : bien ? "✅" : "❌", nombre, detalle]);

// 1. Plugins
const plugins = app.plugins.enabledPlugins;
for (const [id, nombre] of [["dataview", "Dataview"], ["obsidian-git", "Obsidian Git"], ["obsidian-full-calendar", "Full Calendar"], ["templater-obsidian", "Templater"]]) {
  ok(`Plugin ${nombre}`, plugins.has(id), plugins.has(id) ? "activado" : "Ajustes → Community plugins → actívalo");
}
ok("DataviewJS", true, "si lees esta tabla, funciona");

// 2. requestUrl (necesario para descargar Google Calendar sin bloqueo CORS)
let req = null;
if (typeof globalThis.requestUrl === "function") req = globalThis.requestUrl;
else { try { req = require("obsidian").requestUrl; } catch (e) {} }
ok("requestUrl de Obsidian", typeof req === "function", typeof req === "function" ? "disponible" : "no disponible: la agenda no podrá descargar calendarios");

// 3. Calendarios
let fuentes = [];
try {
  const cfg = JSON.parse(await app.vault.adapter.read(".obsidian/plugins/obsidian-full-calendar/data.json"));
  fuentes = (cfg.calendarSources || []).filter((s) => s.type === "ical" && s.url);
} catch (e) {}
ok("Calendarios iCal configurados", fuentes.length > 0 ? true : null, fuentes.length ? `${fuentes.length}` : "ninguno todavía (README, paso 4)");
for (const [i, f] of fuentes.entries()) {
  try {
    const r = await req({ url: f.url.replace(/^webcal:/i, "https:") });
    const n = (r.text.match(/BEGIN:VEVENT/g) || []).length;
    ok(`Descarga del calendario ${i + 1}`, /BEGIN:VCALENDAR/.test(r.text), `${n} eventos en el archivo`);
  } catch (e) {
    ok(`Descarga del calendario ${i + 1}`, false, String(e.message || e));
  }
}

// 4. Git
const gitIgnora = (await app.vault.adapter.read(".gitignore").catch(() => "")).includes("obsidian-full-calendar/data.json");
ok("URL del calendario fuera de Git", gitIgnora, gitIgnora ? ".gitignore correcto" : "¡añade la línea a .gitignore!");

// 5. Escáner
let cfg = null;
try { cfg = JSON.parse(await app.vault.adapter.read("_sistema/config/escaner.local.json")); } catch (e) {}
ok("Escáner configurado", cfg?.carpetas?.length ? true : null, cfg?.carpetas?.length ? cfg.carpetas.join(" · ") : "aún no: ejecuta escanear.bat");
const ultimoEscaneo = dv.pages('"01 Proyectos"').where((p) => p.escaneado).array().map((p) => String(p.escaneado).slice(0, 10)).sort().pop();
if (ultimoEscaneo) ok("Último escaneo", true, ultimoEscaneo);

// 6. Copia de seguridad (ADR-0001: tus notas no están en GitHub)
let resp = null;
try { resp = JSON.parse(await app.vault.adapter.read("_sistema/config/respaldo.local.json")); } catch (e) {}
if (!resp?.ultimo) ok("Copia de seguridad", null, "nunca: ejecuta respaldar.bat");
else {
  const dias = Math.floor((Date.now() - Date.parse(resp.ultimo)) / 86400000);
  ok("Copia de seguridad", dias <= 14, `hace ${dias} días${dias > 14 ? " — ejecuta respaldar.bat" : ""}`);
}

// 7. Proyectos y herramientas, contra el esquema único (_sistema/esquema.json)
let esquema = null;
try { esquema = JSON.parse(await app.vault.adapter.read("_sistema/esquema.json")); } catch (e) {}
ok("Esquema de metadatos", !!esquema, esquema ? "_sistema/esquema.json" : "no se puede leer _sistema/esquema.json");
const vacio = (x) => x === undefined || x === null || x === "";
const fallos = (p, reglas) => [
  ...Object.entries(reglas.valores).filter(([k, vals]) => vacio(p[k]) ? !reglas.pueden_estar_vacios.includes(k) : !vals.includes(p[k])).map(([k]) => k),
  ...Object.entries(reglas.rangos).filter(([k, [min, max]]) => vacio(p[k]) ? reglas.obligatorios.includes(k) : !(Number.isInteger(p[k]) && p[k] >= min && p[k] <= max)).map(([k]) => k),
].map((k) => `${p.file.name}: ${k} = ${p[k] ?? "(vacío)"}`);
const ps = dv.pages('"01 Proyectos"').where((p) => p.tipo === "proyecto");
if (esquema) for (const [tipo, carpeta, nombre] of [["proyecto", "01 Proyectos", "proyectos"], ["herramienta", "05 Herramientas", "herramientas"]]) {
  const notas = dv.pages(`"${carpeta}"`).where((p) => p.tipo === tipo);
  const malos = notas.array().flatMap((p) => fallos(p, esquema[tipo]));
  ok(`Frontmatter de ${notas.length} ${nombre}`, notas.length === 0 ? null : malos.length === 0, notas.length === 0 ? `todavía no hay ${nombre} (escanear.bat)` : malos.length ? malos.join("<br>") : "todos válidos");
}
const pendientes = ps.where((p) => (p.etiquetas || []).includes("revisar")).length;
ok("Proyectos por confirmar (`revisar`)", pendientes === 0 ? true : null, pendientes ? `${pendientes} pendientes: revísalos en la revisión semanal` : "ninguno");

// 8. Node.js: lo usan escanear.bat, repos.bat, respaldar.bat y restaurar.bat (el de Obsidian es otro)
let versionNode = null;
try {
  const { execFile } = require("child_process");
  versionNode = await new Promise((resolver) => execFile("node", ["--version"], { timeout: 5000, windowsHide: true }, (e, salida) => resolver(e ? null : String(salida).trim())));
} catch (e) {}
const mayorNode = versionNode ? parseInt(versionNode.replace(/^v/, ""), 10) : NaN;
ok("Node.js para los scripts", Number.isNaN(mayorNode) ? null : mayorNode >= 22, Number.isNaN(mayorNode) ? "no se pudo comprobar: instálalo desde nodejs.org (22 o superior)" : mayorNode >= 22 ? versionNode : `${versionNode}: hace falta la 22 o superior`);

// 9. CLI de GitHub (opcional: la usan repos.bat, la tarea programada y los comandos /estado, /proyecto, /fase, /implementar y /seguimiento)
const ghEstado = await new Promise((resolver) => {
  try {
    require("child_process").execFile("gh", ["auth", "status"], { timeout: 8000, windowsHide: true }, (e) => resolver(e ? (e.code === "ENOENT" ? "no instalado" : "sin sesión") : "ok"));
  } catch (e) { resolver("no instalado"); }
});
ok("GitHub CLI (`gh`) con sesión", ghEstado === "ok" ? true : null,
  ghEstado === "ok" ? "sesión iniciada" : ghEstado === "sin sesión" ? "sin sesión: ejecuta `gh auth login` (opcional, README paso 7)" : "no instalado o no se pudo comprobar (opcional, README paso 7)");

// 10. Última ejecución de repos.mjs (repos.bat o la tarea programada diaria), guardada por el propio script
let textoRepos = null, repos = null;
try { textoRepos = await app.vault.adapter.read("_sistema/config/repos.local.json"); } catch (e) { /* aún no existe */ }
try { repos = textoRepos === null ? null : JSON.parse(textoRepos); } catch (e) { repos = { ilegible: e.message }; }
if (repos?.ilegible) ok("Estado de repos (`repos.bat`)", false, `_sistema/config/repos.local.json no se puede leer (${repos.ilegible}): vuelve a ejecutar repos.bat`);
else if (!repos?.ultimo) ok("Estado de repos (`repos.bat`)", null, "nunca: ejecuta repos.bat (opcional, README paso 7)");
else {
  const dias = Math.floor((Date.now() - Date.parse(repos.ultimo)) / 86400000);
  const cuando = dias === 0 ? "hoy" : dias === 1 ? "hace 1 día" : `hace ${dias} días`;
  if (!repos.ok) ok("Estado de repos (`repos.bat`)", false, `${cuando} falló: ${repos.error}`);
  else ok("Estado de repos (`repos.bat`)", dias <= 8 ? true : null, dias <= 8 ? `${cuando}, sin errores` : `${cuando}: ¿sigue activa la tarea programada? (README paso 7)`);
}

dv.table(["", "Comprobación", "Detalle"], filas);
```
