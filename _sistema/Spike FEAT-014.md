# Spike FEAT-014 · ical.js en DataviewJS

Nota temporal del spike de ADR-0002 (`docs/architecture/ADR/0002-motor-icalendar.md`). Compara el lector propio de `_sistema/scripts/agenda.js` con `ical.js` 2.2.1 (`_sistema/vendor/`) sobre tus calendarios reales, en los próximos 30 días.

No muestra la URL del calendario ni los títulos de los eventos: solo cuentas, tiempos, zonas horarias y horas de las diferencias.

## Cómo ejecutarlo

1. En la terminal, `git status` debe salir limpio y la rama debe ser `feature/spike-icaljs`.
2. Abre Obsidian y esta nota. Espera a que aparezca la tabla.
3. Copia la tabla y la lista de diferencias en la conversación. Si sale un error en rojo, cópialo tal cual.
4. Cierra Obsidian.

## Resultado

```dataviewjs
const ahora = () => performance.now();
const ms = (t) => `${t.toFixed(1)} ms`;
const leer = (ruta) => dv.app.vault.adapter.read(ruta);
// Carga un script CommonJS del vault sin bundler. Los nombres de «extra» tapan los globales del mismo nombre.
const cargar = async (ruta, extra = {}) => {
  const m = { exports: {} };
  new Function("module", "exports", ...Object.keys(extra), await leer(ruta))(m, m.exports, ...Object.values(extra));
  return m.exports;
};
const mejorDe3 = (f) => {
  let mejor = Infinity, res;
  for (let i = 0; i < 3; i++) { const t = ahora(); res = f(); mejor = Math.min(mejor, ahora() - t); }
  return { res, t: mejor };
};

const filas = [];
let t = ahora();
const ICAL = await cargar("_sistema/vendor/ical.es5.min.cjs");
filas.push(["Carga de ical.js", typeof ICAL.Event === "function" ? `✅ ${ms(ahora() - t)}` : "❌ no expone ICAL.Event"]);
const propio = await cargar("_sistema/scripts/agenda.js", { dv: undefined, input: undefined });

// Misma salida que ocurrencias() de agenda.js, con ical.js. Cada VEVENT se parsea aparte:
// ICAL.parse descarta el calendario entero si una sola propiedad está rota.
function ocurrenciasIcal(texto, desde, hasta, ignorados) {
  texto = texto.replace(/\r\n/g, "\n");
  for (const b of texto.match(/BEGIN:VTIMEZONE[\s\S]*?END:VTIMEZONE/g) ?? []) {
    try { ICAL.TimezoneService.register(new ICAL.Timezone(new ICAL.Component(ICAL.parse(b)))); } catch (e) { ignorados.zonas++; }
  }
  const excepciones = new Map(), maestros = [];
  for (const b of texto.match(/BEGIN:VEVENT[\s\S]*?END:VEVENT/g) ?? []) {
    try {
      const ev = new ICAL.Event(new ICAL.Component(ICAL.parse(b)));
      if (ev.isRecurrenceException()) (excepciones.get(ev.uid) ?? excepciones.set(ev.uid, []).get(ev.uid)).push(ev);
      else maestros.push(ev);
    } catch (e) { ignorados.n++; }
  }
  const res = [];
  for (const ev of maestros) {
    try {
      if (!ev.startDate) throw new Error("sin DTSTART");
      if (ev.component.getFirstPropertyValue("status")?.toUpperCase() === "CANCELLED") continue;
      for (const ex of excepciones.get(ev.uid) ?? []) ev.relateException(ex);
      const propias = [];
      const meter = (ini, fin, todoElDia, titulo) => {
        if (Number.isNaN(ini.getTime()) || Number.isNaN(fin.getTime())) throw new Error("fecha no válida");
        const solapa = todoElDia ? fin > desde && ini < hasta : (fin > desde || ini >= desde) && ini < hasta;
        if (solapa) propias.push({ titulo: titulo || "(sin título)", inicio: ini, fin, todoElDia });
      };
      if (ev.isRecurring()) {
        const it = ev.iterator();
        let next, pasos = 0;
        while ((next = it.next()) && pasos++ < 200000) {
          const det = ev.getOccurrenceDetails(next);
          const ini = det.startDate.toJSDate();
          if (ini >= hasta) break;
          meter(ini, det.endDate.toJSDate(), det.startDate.isDate, det.item.summary);
        }
      } else {
        meter(ev.startDate.toJSDate(), ev.endDate.toJSDate(), ev.startDate.isDate, ev.summary);
      }
      res.push(...propias);
    } catch (e) { ignorados.n++; }
  }
  return res;
}

// Calendarios: la misma configuración local que usa la agenda del Panel.
let fuentes = [];
try { fuentes = (JSON.parse(await leer(".obsidian/plugins/obsidian-full-calendar/data.json")).calendarSources || []).filter((s) => s.type === "ical" && s.url); }
catch (e) { filas.push(["Configuración de Full Calendar", `❌ ${e.message}`]); }
if (!fuentes.length) filas.push(["Calendarios iCal", "❌ ninguno configurado"]);

const req = propio.obtenerRequestUrl();
const desde = new Date(); desde.setHours(0, 0, 0, 0);
const hasta = new Date(desde); hasta.setDate(hasta.getDate() + 30);
const hora = (d) => d.toLocaleString("es-ES", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
const clave = (o) => `${o.inicio.getTime()}|${o.fin.getTime()}|${o.todoElDia}|${o.titulo}`;
const diferencias = [];

for (const [i, f] of fuentes.entries()) {
  const n = `Calendario ${i + 1}`;
  const url = f.url.replace(/^webcal:/i, "https:");
  let texto = null, origen = "descargado";
  try { texto = (await req({ url })).text; }
  catch (e) {
    try { texto = JSON.parse(localStorage.getItem(propio.claveCache(url)) || "null")?.texto ?? null; origen = "caché local"; } catch (e2) { /* sin caché */ }
  }
  if (!texto || !/BEGIN:VCALENDAR/.test(texto)) { filas.push([n, "❌ no se pudo leer (ni red ni caché)"]); continue; }

  const usadas = new Set([...texto.matchAll(/;TZID=("?)([^:;"]+)\1[:;]/g)].map((m) => m[2]));
  const definidas = new Set([...texto.matchAll(/BEGIN:VTIMEZONE[\s\S]*?TZID:([^\r\n]+)/g)].map((m) => m[1].trim()));
  const sinDefinir = [...usadas].filter((z) => !definidas.has(z));
  filas.push([`${n} · origen`, `${origen}, ${(texto.length / 1024).toFixed(0)} KB, ${(texto.match(/BEGIN:VEVENT/g) || []).length} VEVENT`]);
  filas.push([`${n} · zonas TZID usadas`, [...usadas].join(", ") || "ninguna"]);
  filas.push([`${n} · zonas sin VTIMEZONE`, sinDefinir.length ? `⚠️ ${sinDefinir.join(", ")}` : "✅ todas definidas"]);

  let a, b;
  try {
    a = mejorDe3(() => { const ig = { n: 0 }; return { lista: propio.ocurrencias(propio.parsearICS(texto), desde, hasta, ig), ig }; });
    filas.push([`${n} · lector propio`, `${a.res.lista.length} ocurrencias, ${a.res.ig.n} ignorados, ${ms(a.t)}`]);
  } catch (e) { filas.push([`${n} · lector propio`, `❌ ${e.message}`]); }
  try {
    b = mejorDe3(() => { const ig = { n: 0, zonas: 0 }; return { lista: ocurrenciasIcal(texto, desde, hasta, ig), ig }; });
    filas.push([`${n} · ical.js`, `${b.res.lista.length} ocurrencias, ${b.res.ig.n} ignorados, ${b.res.ig.zonas} zonas rotas, ${ms(b.t)}`]);
  } catch (e) { filas.push([`${n} · ical.js`, `❌ ${e.message}`]); }

  if (a && b) {
    const ka = new Set(a.res.lista.map(clave)), kb = new Set(b.res.lista.map(clave));
    const soloA = a.res.lista.filter((o) => !kb.has(clave(o))), soloB = b.res.lista.filter((o) => !ka.has(clave(o)));
    filas.push([`${n} · diferencias`, soloA.length + soloB.length ? `⚠️ ${soloA.length} solo en el propio, ${soloB.length} solo en ical.js` : "✅ ninguna"]);
    for (const o of soloA) diferencias.push(`${n} · solo propio: ${o.todoElDia ? "todo el día " + o.inicio.toLocaleDateString("es-ES") : hora(o.inicio) + " – " + hora(o.fin)}`);
    for (const o of soloB) diferencias.push(`${n} · solo ical.js: ${o.todoElDia ? "todo el día " + o.inicio.toLocaleDateString("es-ES") : hora(o.inicio) + " – " + hora(o.fin)}`);
  }
}

dv.table(["Medida", "Resultado"], filas);
if (diferencias.length) { dv.header(4, "Diferencias (sin títulos)"); dv.list(diferencias.slice(0, 30)); }
```
