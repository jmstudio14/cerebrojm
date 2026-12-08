// Tests del lector iCal de la agenda. Ejecutar: node --test _sistema/tests/agenda.test.js
// TZ fija para que el resultado no dependa del equipo.
process.env.TZ = "Europe/Madrid";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { parsearICS, ocurrencias, escaparMd, claveCache } = require("../scripts/agenda.js");

const ics = fs.readFileSync(path.join(__dirname, "fixtures", "calendario.ics"), "utf8");
const eventos = parsearICS(ics);
const lista = ocurrencias(eventos, new Date(2026, 10, 18), new Date(2026, 11, 10));
const fmt = (o) => `${o.inicio.toISOString()} ${o.titulo}`;
const titulos = lista.map((o) => o.titulo);

test("evento simple con TZID y lugar escapado de iCal", () => {
  const e = lista.find((o) => o.titulo === "Reunión simple");
  assert.equal(e.inicio.toISOString(), "2026-11-18T09:00:00.000Z");
  assert.equal(e.lugar, "Oficina, sala 2");
});

test("semanal con BYDAY respeta EXDATE e instancia movida", () => {
  const standups = lista.filter((o) => o.titulo === "Standup").map((o) => o.inicio.toISOString().slice(0, 10));
  assert.deepEqual(standups, ["2026-11-26", "2026-11-30", "2026-12-03", "2026-12-07"]);
  assert.ok(!standups.includes("2026-11-23"), "EXDATE excluido");
  const movido = lista.find((o) => o.titulo === "Standup (movido)");
  assert.equal(movido.inicio.toISOString(), "2026-11-19T11:00:00.000Z");
});

test("mensual el segundo martes", () => {
  const club = lista.filter((o) => o.titulo === "Club mensual");
  assert.equal(club.length, 1);
  assert.equal(club[0].inicio.toISOString(), "2026-12-08T17:00:00.000Z");
});

test("anual de día completo", () => {
  const c = lista.find((o) => o.titulo === "Cumpleaños");
  assert.ok(c.todoElDia);
  assert.equal(c.inicio.getDate(), 20);
});

test("cancelados y recurrencias agotadas (COUNT) no aparecen", () => {
  assert.ok(!titulos.includes("Cancelado"));
  assert.ok(!titulos.includes("Viejo con COUNT"));
});

test("orden cronológico", () => {
  const t = lista.map((o) => o.inicio.getTime());
  assert.deepEqual(t, [...t].sort((a, b) => a - b), lista.map(fmt).join("\n"));
});

test("escaparMd neutraliza Markdown y HTML", () => {
  assert.equal(escaparMd("*a* [b](c) <i>"), "\\*a\\* \\[b\\]\\(c\\) \\<i\\>");
  assert.equal(escaparMd(undefined), "");
});

test("la clave de caché no contiene la URL secreta", () => {
  const url = "https://calendar.google.com/calendar/ical/secreto/private-abc/basic.ics";
  const k = claveCache(url);
  assert.ok(!k.includes("secreto") && !k.includes("abc"));
  assert.equal(k, claveCache(url));
});

// --- Robustez (auditoría 2026-11-20) ---
const evento = (...lineas) => ["BEGIN:VCALENDAR", "BEGIN:VEVENT", "UID:u@test", "SUMMARY:Prueba", ...lineas, "END:VEVENT", "END:VCALENDAR"].join("\r\n");
const dias = (ics, desde, hasta) => ocurrencias(parsearICS(ics), desde, hasta).map((o) => o.inicio.toISOString().slice(0, 10));

test("un UNTIL mal formado no rompe la agenda: se ignora el límite", () => {
  const ics = evento("DTSTART:20261118T100000Z", "RRULE:FREQ=DAILY;UNTIL=basura");
  assert.deepEqual(dias(ics, new Date(2026, 10, 18), new Date(2026, 10, 21)), ["2026-11-18", "2026-11-19", "2026-11-20"]);
});

test("un UNTIL válido corta la serie en esa fecha, incluida", () => {
  const ics = evento("DTSTART:20261116T100000Z", "RRULE:FREQ=DAILY;UNTIL=20261118T100000Z");
  assert.deepEqual(dias(ics, new Date(2026, 10, 16), new Date(2026, 10, 25)), ["2026-11-16", "2026-11-17", "2026-11-18"]);
});

test("MONTHLY con BYMONTHDAY cae ese día de cada mes", () => {
  const ics = evento("DTSTART:20260910T100000Z", "RRULE:FREQ=MONTHLY;BYMONTHDAY=15");
  assert.deepEqual(dias(ics, new Date(2026, 9, 1), new Date(2027, 0, 1)), ["2026-10-15", "2026-11-15", "2026-12-15"]);
});

test("MONTHLY con BYMONTHDAY=31 se salta los meses que no tienen día 31", () => {
  const ics = evento("DTSTART:20260831T100000Z", "RRULE:FREQ=MONTHLY;BYMONTHDAY=31");
  assert.deepEqual(dias(ics, new Date(2026, 9, 1), new Date(2027, 0, 1)), ["2026-10-31", "2026-12-31"]);
});

test("una serie semanal a las 10:00 de Madrid mantiene la hora local al cambiar el horario", () => {
  const ics = evento("DTSTART;TZID=Europe/Madrid:20261019T100000", "RRULE:FREQ=WEEKLY;COUNT=3");
  const horas = ocurrencias(parsearICS(ics), new Date(2026, 9, 19), new Date(2026, 10, 10)).map((o) => o.inicio.toISOString());
  assert.deepEqual(horas, ["2026-10-19T08:00:00.000Z", "2026-10-26T09:00:00.000Z", "2026-11-02T09:00:00.000Z"]);
});

test("EXDATE;VALUE=DATE excluye el día en una serie con hora", () => {
  const ics = evento("DTSTART;TZID=Europe/Madrid:20261116T100000", "RRULE:FREQ=DAILY;COUNT=5", "EXDATE;VALUE=DATE:20261118");
  assert.deepEqual(dias(ics, new Date(2026, 10, 16), new Date(2026, 10, 22)), ["2026-11-16", "2026-11-17", "2026-11-19", "2026-11-20"]);
});

test("una serie DAILY de hace más de 5000 días sigue apareciendo", () => {
  const ics = evento("DTSTART:20100101T090000Z", "RRULE:FREQ=DAILY");
  assert.deepEqual(dias(ics, new Date(2026, 10, 18), new Date(2026, 10, 21)), ["2026-11-18", "2026-11-19", "2026-11-20"]);
});

// --- AUD-010: un evento roto se descarta solo y se cuenta; el resto se muestra ---
const conRoto = (...roto) => [evento("DTSTART:20261118T100000Z"), ["BEGIN:VEVENT", "UID:roto@test", "SUMMARY:Roto", ...roto, "END:VEVENT"].join("\r\n")].join("\r\n");

for (const [caso, lineas] of [
  ["BYDAY inválido en MONTHLY", ["DTSTART:20261118T100000Z", "RRULE:FREQ=MONTHLY;BYDAY=XX"]],
  ["BYDAY inválido en WEEKLY", ["DTSTART:20261118T100000Z", "RRULE:FREQ=WEEKLY;BYDAY=ZZ"]],
  ["DTSTART inválido", ["DTSTART:MAÑANA", "RRULE:FREQ=DAILY"]],
  ["sin DTSTART", ["DTEND:20261118T110000Z"]],
]) {
  test(`AUD-010: ${caso} se ignora, se cuenta y no tumba el resto`, () => {
    const ignorados = { n: 0 };
    const res = ocurrencias(parsearICS(conRoto(...lineas)), new Date(2026, 10, 16), new Date(2026, 10, 30), ignorados);
    assert.deepEqual(res.map((o) => o.titulo), ["Prueba"]);
    assert.ok(res.every((o) => !Number.isNaN(o.inicio.getTime()) && !Number.isNaN(o.fin.getTime())));
    assert.equal(ignorados.n, 1);
  });
}

test("AUD-010: sin contador, ocurrencias sigue funcionando", () => {
  assert.deepEqual(ocurrencias(parsearICS(conRoto("DTSTART:20261118T100000Z", "RRULE:FREQ=MONTHLY;BYDAY=XX")), new Date(2026, 10, 16), new Date(2026, 10, 30)).map((o) => o.titulo), ["Prueba"]);
});

// --- DURATION y RDATE: mismo comportamiento que el lector de la app (cerebrojm-app) ---
const tramos = (ics, desde = new Date(2026, 10, 16), hasta = new Date(2026, 11, 16)) =>
  ocurrencias(parsearICS(ics), desde, hasta).map((o) => `${o.inicio.toISOString()}/${o.fin.toISOString()}`);

test("DURATION da el fin cuando no hay DTEND", () => {
  assert.deepEqual(tramos(evento("DTSTART:20261118T100000Z", "DURATION:PT90M")), ["2026-11-18T10:00:00.000Z/2026-11-18T11:30:00.000Z"]);
  assert.deepEqual(tramos(evento("DTSTART:20261118T100000Z", "DURATION:+P1DT2H30M15S")), ["2026-11-18T10:00:00.000Z/2026-11-19T12:30:15.000Z"]);
  assert.deepEqual(tramos(evento("DTSTART;VALUE=DATE:20261118", "DURATION:P1W")), ["2026-11-17T23:00:00.000Z/2026-11-24T23:00:00.000Z"]);
  assert.deepEqual(tramos(evento("DTSTART;VALUE=DATE:20261118", "DURATION:P1D")), ["2026-11-17T23:00:00.000Z/2026-11-18T23:00:00.000Z"]);
});

test("DTEND manda sobre DURATION, y una duración que no se entiende se ignora", () => {
  assert.deepEqual(tramos(evento("DTSTART:20261118T100000Z", "DTEND:20261118T101500Z", "DURATION:PT5H")), ["2026-11-18T10:00:00.000Z/2026-11-18T10:15:00.000Z"]);
  for (const mala of ["basura", "P", "PT", "-PT1H", "PT0M"]) {
    assert.deepEqual(tramos(evento("DTSTART:20261118T100000Z", `DURATION:${mala}`)), ["2026-11-18T10:00:00.000Z/2026-11-18T10:00:00.000Z"], mala);
  }
});

test("un evento con DURATION que empezó antes del rango y sigue en él aparece", () => {
  const ics = evento("DTSTART:20261117T230000Z", "DURATION:PT4H", "RRULE:FREQ=DAILY;COUNT=1");
  assert.deepEqual(tramos(ics, new Date(2026, 10, 18, 1), new Date(2026, 10, 19)), ["2026-11-17T23:00:00.000Z/2026-11-18T03:00:00.000Z"]);
});

test("RDATE añade repeticiones, con o sin RRULE, sin duplicar", () => {
  const sin = evento("DTSTART:20261118T100000Z", "RDATE:20261125T100000Z,20261120T100000Z", "RDATE:20261120T100000Z");
  assert.deepEqual(dias(sin, new Date(2026, 10, 16), new Date(2026, 11, 16)), ["2026-11-18", "2026-11-20", "2026-11-25"]);
  const con = evento("DTSTART;TZID=Europe/Madrid:20261118T100000", "RRULE:FREQ=WEEKLY;COUNT=2", "RDATE;TZID=Europe/Madrid:20261125T100000,20261127T100000", "RDATE:basura");
  assert.deepEqual(dias(con, new Date(2026, 10, 16), new Date(2026, 11, 16)), ["2026-11-18", "2026-11-25", "2026-11-27"]);
});

test("EXDATE excluye también repeticiones de RDATE, por instante o por día", () => {
  const ics = evento("DTSTART:20261118T100000Z", "RDATE:20261120T100000Z,20261121T100000Z,20261122T100000Z", "EXDATE:20261120T100000Z", "EXDATE;VALUE=DATE:20261122");
  assert.deepEqual(dias(ics, new Date(2026, 10, 16), new Date(2026, 11, 16)), ["2026-11-18", "2026-11-21"]);
});

test("una repetición de RDATE modificada con RECURRENCE-ID no sale dos veces, aunque no haya RRULE", () => {
  const ics = [
    evento("DTSTART:20261118T100000Z", "RDATE:20261120T100000Z"),
    evento("RECURRENCE-ID:20261120T100000Z", "DTSTART:20261120T150000Z"),
  ].join("\r\n");
  assert.deepEqual(tramos(ics), [
    "2026-11-18T10:00:00.000Z/2026-11-18T10:00:00.000Z",
    "2026-11-20T15:00:00.000Z/2026-11-20T15:00:00.000Z",
  ]);
});

test("RDATE con VALUE=PERIOD: cada periodo tiene su duración, y uno roto se ignora", () => {
  const ics = evento(
    "DTSTART:20261118T100000Z",
    "DTEND:20261118T103000Z",
    "RDATE;VALUE=PERIOD:20261119T100000Z/20261119T120000Z,20261120T100000Z/PT45M",
    "RDATE;VALUE=PERIOD:20261121T100000Z,20261122T100000Z/20261122T090000Z,basura/PT1H",
  );
  assert.deepEqual(tramos(ics), [
    "2026-11-18T10:00:00.000Z/2026-11-18T10:30:00.000Z",
    "2026-11-19T10:00:00.000Z/2026-11-19T12:00:00.000Z",
    "2026-11-20T10:00:00.000Z/2026-11-20T10:45:00.000Z",
  ]);
});

test("DAILY con INTERVAL desde hace años cae en los días que tocan", () => {
  const ics = evento("DTSTART:20100101T090000Z", "RRULE:FREQ=DAILY;INTERVAL=3");
  const esperado = [];
  for (let d = new Date(Date.UTC(2010, 0, 1)); d < new Date(Date.UTC(2026, 10, 25)); d = new Date(d.getTime() + 3 * 86400000)) {
    if (d >= new Date(Date.UTC(2026, 10, 18))) esperado.push(d.toISOString().slice(0, 10));
  }
  assert.deepEqual(dias(ics, new Date(2026, 10, 18), new Date(2026, 10, 25)), esperado);
});

// --- Render con un `dv` simulado ---
// Dataview vuelve a ejecutar el bloque sobre el mismo contenedor cuando cambia una nota,
// sin cancelar la ejecución anterior: si esta sigue esperando la descarga, no debe pintar.
test("al repetirse el bloque con la descarga pendiente, la agenda se pinta una vez por contenedor", async (t) => {
  const previas = ["requestUrl", "localStorage"].map((k) => [k, Object.getOwnPropertyDescriptor(globalThis, k)]);
  t.after(() => previas.forEach(([k, d]) => (d ? Object.defineProperty(globalThis, k, d) : delete globalThis[k])));
  const pendientes = [];
  Object.defineProperty(globalThis, "requestUrl", { configurable: true, value: () => new Promise((ok) => pendientes.push(ok)) });
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: { getItem: () => null, setItem: () => {} } });

  const script = fs.readFileSync(path.join(__dirname, "..", "scripts", "agenda.js"), "utf8");
  const ejecutar = Object.getPrototypeOf(async () => {}).constructor("dv", "input", script);
  const hoy = new Date();
  const dia = `${hoy.getFullYear()}${String(hoy.getMonth() + 1).padStart(2, "0")}${String(hoy.getDate()).padStart(2, "0")}`;
  const config = JSON.stringify({ calendarSources: [{ type: "ical", url: "https://ejemplo.test/a.ics" }] });
  const pintar = (container, salida) =>
    ejecutar({
      container,
      app: { vault: { adapter: { read: async () => config } } },
      pages: () => ({ where: () => [] }),
      paragraph: (x) => salida.push(x),
      header: (_, x) => salida.push(x),
      list: (xs) => salida.push(...xs),
    }, { dias: 1 });

  const bloque = {}, otro = {};
  const enBloque = [], enOtro = [];
  const todas = [pintar(bloque, enBloque), pintar(bloque, enBloque), pintar(otro, enOtro)];
  while (pendientes.length < 3) await new Promise((ok) => setImmediate(ok));
  pendientes.forEach((ok) => ok({ text: evento(`DTSTART;VALUE=DATE:${dia}`) }));
  await Promise.all(todas);

  assert.deepEqual(enBloque, ["Hoy", "📅 Todo el día · **Prueba**"]);
  assert.deepEqual(enOtro, ["Hoy", "📅 Todo el día · **Prueba**"]);
});

test("AUD-010: el render avisa de cuántos eventos se ignoraron y muestra el resto", async (t) => {
  const previas = ["requestUrl", "localStorage"].map((k) => [k, Object.getOwnPropertyDescriptor(globalThis, k)]);
  t.after(() => previas.forEach(([k, d]) => (d ? Object.defineProperty(globalThis, k, d) : delete globalThis[k])));
  const hoy = new Date();
  const dia = `${hoy.getFullYear()}${String(hoy.getMonth() + 1).padStart(2, "0")}${String(hoy.getDate()).padStart(2, "0")}`;
  const texto = conRoto(`DTSTART;VALUE=DATE:${dia}`, "RRULE:FREQ=MONTHLY;BYDAY=XX").replace("DTSTART:20261118T100000Z", `DTSTART;VALUE=DATE:${dia}`);
  Object.defineProperty(globalThis, "requestUrl", { configurable: true, value: async () => ({ text: texto }) });
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: { getItem: () => null, setItem: () => {} } });

  const script = fs.readFileSync(path.join(__dirname, "..", "scripts", "agenda.js"), "utf8");
  const ejecutar = Object.getPrototypeOf(async () => {}).constructor("dv", "input", script);
  const salida = [];
  await ejecutar({
    container: {},
    app: { vault: { adapter: { read: async () => JSON.stringify({ calendarSources: [{ type: "ical", url: "https://ejemplo.test/a.ics" }] }) } } },
    pages: () => ({ where: () => [] }),
    paragraph: (x) => salida.push(x),
    header: (_, x) => salida.push(x),
    list: (xs) => salida.push(...xs),
  }, { dias: 1 });

  assert.ok(salida.some((x) => /1 evento ignorado/.test(x)), salida.join("\n"));
  assert.ok(salida.includes("📅 Todo el día · **Prueba**"), salida.join("\n"));
});

// --- Recurrencias de la auditoría (AUD-011, 012, 013, 017, 018) y eventos de varios días (AUD-036) ---

test("AUD-011: una serie con TZID de Nueva York sigue su hora local, no la del equipo", () => {
  const ics = evento("DTSTART;TZID=America/New_York:20261019T090000", "RRULE:FREQ=WEEKLY;COUNT=4");
  const horas = ocurrencias(parsearICS(ics), new Date(2026, 9, 19), new Date(2026, 10, 16)).map((o) => o.inicio.toISOString());
  // Europa cambia de hora el 25-oct y Nueva York el 1-nov: entre medias, 09:00 en NY siguen siendo las 13:00Z.
  assert.deepEqual(horas, ["2026-10-19T13:00:00.000Z", "2026-10-26T13:00:00.000Z", "2026-11-02T14:00:00.000Z", "2026-11-09T14:00:00.000Z"]);
});

test("AUD-012: BYSETPOS con varios BYDAY da una ocurrencia al mes", () => {
  const laborables = (pos) => dias(evento("DTSTART:20261030T090000Z", `RRULE:FREQ=MONTHLY;BYDAY=MO,TU,WE,TH,FR;BYSETPOS=${pos}`), new Date(2026, 10, 1), new Date(2027, 0, 1));
  assert.deepEqual(laborables(-1), ["2026-11-30", "2026-12-31"], "último laborable");
  assert.deepEqual(laborables(1), ["2026-11-02", "2026-12-01"], "primer laborable");
  assert.deepEqual(laborables(2), ["2026-11-03", "2026-12-02"], "segundo laborable");
});

test("AUD-013: DAILY respeta BYDAY", () => {
  const ics = evento("DTSTART:20261116T090000Z", "RRULE:FREQ=DAILY;BYDAY=MO,WE,FR");
  assert.deepEqual(dias(ics, new Date(2026, 10, 16), new Date(2026, 10, 23)), ["2026-11-16", "2026-11-18", "2026-11-20"]);
});

test("AUD-017: una serie WEEKLY de hace más de 5000 semanas sigue apareciendo", () => {
  const ics = evento("DTSTART:19000101T120000Z", "RRULE:FREQ=WEEKLY;BYDAY=MO");
  assert.deepEqual(dias(ics, new Date(2026, 10, 16), new Date(2026, 10, 23)), ["2026-11-16"]);
});

test("AUD-018: YEARLY con BYMONTH y BYDAY (último domingo de marzo)", () => {
  const ics = evento("DTSTART:20260329T090000Z", "RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU");
  assert.deepEqual(dias(ics, new Date(2027, 0, 1), new Date(2029, 0, 1)), ["2027-03-28", "2028-03-26"]);
});

test("MONTHLY con BYDAY sin ordinal da todos esos días del mes", () => {
  const ics = evento("DTSTART:20261103T090000Z", "RRULE:FREQ=MONTHLY;BYDAY=TU");
  assert.deepEqual(dias(ics, new Date(2026, 10, 1), new Date(2026, 11, 1)), ["2026-11-03", "2026-11-10", "2026-11-17", "2026-11-24"]);
});

test("una serie en UTC mantiene la hora UTC al cambiar el horario del equipo", () => {
  const ics = evento("DTSTART:20261019T090000Z", "RRULE:FREQ=WEEKLY;COUNT=3");
  const horas = ocurrencias(parsearICS(ics), new Date(2026, 9, 19), new Date(2026, 10, 10)).map((o) => o.inicio.toISOString());
  assert.deepEqual(horas, ["2026-10-19T09:00:00.000Z", "2026-10-26T09:00:00.000Z", "2026-11-02T09:00:00.000Z"]);
});

test("AUD-036: un evento de varios días aparece en cada día que ocupa", async (t) => {
  const previas = ["requestUrl", "localStorage"].map((k) => [k, Object.getOwnPropertyDescriptor(globalThis, k)]);
  t.after(() => previas.forEach(([k, d]) => (d ? Object.defineProperty(globalThis, k, d) : delete globalThis[k])));
  const fmt = (d) => `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;
  const hoy = new Date(); hoy.setHours(0, 0, 0, 0);
  const fin = new Date(hoy); fin.setDate(fin.getDate() + 3);
  const texto = evento(`DTSTART;VALUE=DATE:${fmt(hoy)}`, `DTEND;VALUE=DATE:${fmt(fin)}`);
  Object.defineProperty(globalThis, "requestUrl", { configurable: true, value: async () => ({ text: texto }) });
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: { getItem: () => null, setItem: () => {} } });
  const script = fs.readFileSync(path.join(__dirname, "..", "scripts", "agenda.js"), "utf8");
  const ejecutar = Object.getPrototypeOf(async () => {}).constructor("dv", "input", script);
  const salida = [];
  await ejecutar({
    container: {},
    app: { vault: { adapter: { read: async () => JSON.stringify({ calendarSources: [{ type: "ical", url: "https://ejemplo.test/a.ics" }] }) } } },
    pages: () => ({ where: () => [] }),
    paragraph: (x) => salida.push(x),
    header: (_, x) => salida.push(x),
    list: (xs) => salida.push(...xs),
  }, { dias: 3 });
  assert.equal(salida.filter((x) => x === "📅 Todo el día · **Prueba**").length, 3, salida.join("\n"));
});
