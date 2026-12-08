// Agenda para el Panel: eventos de Google Calendar (iCal) + fechas límite de proyectos.
// Uso en una nota:  ```dataviewjs
//                   await dv.view("_sistema/scripts/agenda", { dias: 7 })
//                   ```
// La URL secreta iCal NO está en el repo: se lee de la configuración local del
// plugin Full Calendar (.obsidian/plugins/obsidian-full-calendar/data.json, ignorado por Git).

const CONFIG_FC = ".obsidian/plugins/obsidian-full-calendar/data.json";
const CARPETA_PROYECTOS = "01 Proyectos";

// ---------- Parser iCal mínimo (con recurrencias habituales) ----------

function desplegarLineas(texto) {
  return texto.replace(/\r\n/g, "\n").replace(/\n[ \t]/g, "").split("\n");
}

function parsearPropiedad(linea) {
  const i = linea.indexOf(":");
  if (i < 0) return null;
  const cabecera = linea.slice(0, i);
  const valor = linea.slice(i + 1);
  const [nombre, ...ps] = cabecera.split(";");
  const params = {};
  for (const p of ps) {
    const [k, v] = p.split("=");
    params[k.toUpperCase()] = (v || "").replace(/"/g, "");
  }
  return { nombre: nombre.toUpperCase(), params, valor };
}

function desescapar(s) {
  return (s || "").replace(/\\n/gi, " ").replace(/\\([,;\\])/g, "$1").trim();
}

// Desfase (ms) de una zona horaria IANA en un instante dado.
// Un formateador por zona: crearlo es caro y ahora se llama una vez por ocurrencia.
const formateadores = new Map();
function desfaseZona(tz, instante) {
  try {
    if (!formateadores.has(tz)) formateadores.set(tz, new Intl.DateTimeFormat("en-US", {
      timeZone: tz, hourCycle: "h23",
      year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", second: "2-digit",
    }));
    const f = formateadores.get(tz);
    const p = Object.fromEntries(f.formatToParts(new Date(instante)).map((x) => [x.type, x.value]));
    const comoUTC = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second);
    return comoUTC - instante;
  } catch (e) {
    return -new Date(instante).getTimezoneOffset() * 60000;
  }
}

// «Hora de pared»: los campos de fecha y hora tal como se escriben, guardados como si fueran UTC.
// `zona` es "Z" (UTC), una zona IANA (TZID) o null (hora flotante o día entero: la del equipo).
function aInstante(pared, zona) {
  if (zona === "Z") return new Date(pared);
  if (zona) {
    let t = pared - desfaseZona(zona, pared);
    t = pared - desfaseZona(zona, t); // segunda pasada por cambios de horario
    return new Date(t);
  }
  const d = new Date(pared);
  return new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), d.getUTCHours(), d.getUTCMinutes(), d.getUTCSeconds());
}

function parsearFecha(prop) {
  if (!prop) return null;
  const v = prop.valor.trim();
  const m = v.match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})(Z)?)?$/);
  if (!m) return null;
  const [, Y, M, D, h = 0, mi = 0, s = 0, z] = m;
  const pared = Date.UTC(+Y, +M - 1, +D, +h, +mi, +s);
  const zona = z ? "Z" : (m[4] && prop.params.TZID) || null;
  return { fecha: aInstante(pared, zona), todoElDia: !m[4], pared, zona };
}

const claveDia = (d) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;

// `P1W`, `P1DT2H30M`, `PT45M`… en ms. Null si no es una duración válida y positiva.
function parsearDuracion(v) {
  const m = v.trim().match(/^\+?P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/);
  if (!m || m.slice(1).every((x) => x === undefined)) return null;
  const [w, d, h, mi, sg] = m.slice(1).map((x) => Number(x ?? 0));
  const ms = (((w * 7 + d) * 24 + h) * 60 + mi) * 60e3 + sg * 1e3;
  return ms > 0 ? ms : null;
}

function parsearICS(texto) {
  const eventos = [];
  let actual = null;
  for (const linea of desplegarLineas(texto)) {
    if (linea === "BEGIN:VEVENT") { actual = { exdates: [], exdias: [], rdates: [] }; continue; }
    if (linea === "END:VEVENT") { if (actual) eventos.push(actual); actual = null; continue; }
    if (!actual) continue;
    const p = parsearPropiedad(linea);
    if (!p) continue;
    switch (p.nombre) {
      case "UID": actual.uid = p.valor; break;
      case "SUMMARY": actual.titulo = desescapar(p.valor); break;
      case "LOCATION": actual.lugar = desescapar(p.valor); break;
      case "STATUS": actual.estado = p.valor.toUpperCase(); break;
      case "DTSTART": actual.inicio = parsearFecha(p); break;
      case "DTEND": actual.fin = parsearFecha(p); break;
      case "DURATION": actual.duracionMs = parsearDuracion(p.valor); break;
      case "RDATE": {
        // Un PERIOD es `inicio/fin` o `inicio/duración`; sin él, cada valor es solo un inicio.
        const periodo = p.params.VALUE?.toUpperCase() === "PERIOD";
        for (const v of p.valor.split(",")) {
          const [desde, hasta = ""] = periodo ? v.split("/") : [v];
          const f = parsearFecha({ params: p.params, valor: desde });
          if (!f) continue;
          const t = f.fecha.getTime();
          if (periodo) {
            const fin = parsearFecha({ params: p.params, valor: hasta });
            const dura = fin ? fin.fecha.getTime() - t : parsearDuracion(hasta);
            if (dura === null || dura <= 0) continue;
            (actual.periodos ??= new Map()).set(t, dura);
          }
          actual.rdates.push(t);
        }
        break;
      }
      case "RRULE": actual.rrule = p.valor; break;
      case "RECURRENCE-ID": actual.recurrenceId = parsearFecha(p); break;
      case "EXDATE":
        for (const v of p.valor.split(",")) {
          const f = parsearFecha({ params: p.params, valor: v });
          // EXDATE;VALUE=DATE excluye el día entero, también en series con hora.
          if (f) (f.todoElDia ? actual.exdias.push(claveDia(f.fecha)) : actual.exdates.push(f.fecha.getTime()));
        }
        break;
    }
  }
  // Un VEVENT sin DTSTART válido se queda: `ocurrencias` lo descarta y lo cuenta (AUD-010).
  return eventos;
}

const DIAS_ICS = { SU: 0, MO: 1, TU: 2, WE: 3, TH: 4, FR: 5, SA: 6 };
const RE_BYDAY = /^([+-]?\d+)?(SU|MO|TU|WE|TH|FR|SA)$/;
const DIA_MS = 86400000;
const enteros = (v) => (v ? v.split(",").map((x) => parseInt(x, 10)).filter((x) => x) : null);

const sinExcluidos = (ev, xs) => xs.filter((d) => !ev.exdates.includes(d.getTime()) && !ev.exdias.includes(claveDia(d)));

// Inicios de las ocurrencias: los de la regla (RRULE) más los RDATE, sin los EXDATE.
function expandir(ev, desde, hasta) {
  const base = expandirRegla(ev, desde, hasta);
  if (!ev.rdates.length) return base;
  const todos = [...base.map(Number), ...ev.rdates.filter((t) => t < hasta.getTime())];
  return sinExcluidos(ev, [...new Set(todos)].sort((a, b) => a - b).map((t) => new Date(t)));
}

// Días (1-31) de un mes que cumplen BYDAY (con o sin ordinal) y BYMONTHDAY; sin ninguno, `diaBase`.
function diasDelMes(Y, M, byday, bymonthday, diaBase) {
  const nDias = new Date(Date.UTC(Y, M + 1, 0)).getUTCDate();
  const delMes = bymonthday?.map((d) => (d < 0 ? nDias + 1 + d : d)).filter((d) => d >= 1 && d <= nDias);
  if (!byday) return delMes ?? (diaBase <= nDias ? [diaBase] : []);
  const dias = [];
  for (const b of byday) {
    const [, ord, dd] = b.match(RE_BYDAY);
    const todos = [];
    for (let d = 1; d <= nDias; d++) if (new Date(Date.UTC(Y, M, d)).getUTCDay() === DIAS_ICS[dd]) todos.push(d);
    if (!ord) dias.push(...todos);
    else { const x = +ord > 0 ? todos[+ord - 1] : todos[todos.length + +ord]; if (x) dias.push(x); }
  }
  return delMes ? dias.filter((d) => delMes.includes(d)) : dias;
}

// Inicios (Date) de las ocurrencias de la regla en [desde, hasta). La serie se calcula en la hora de
// pared de DTSTART y cada ocurrencia se pasa a instante con su zona (AUD-011: TZID distinta del equipo).
function expandirRegla(ev, desde, hasta) {
  const inicio = ev.inicio.fecha;
  if (!ev.rrule) return inicio < hasta ? [inicio] : [];
  const r = Object.fromEntries(ev.rrule.split(";").map((x) => x.split("=")));
  const freq = r.FREQ;
  if (!["DAILY", "WEEKLY", "MONTHLY", "YEARLY"].includes(freq)) return inicio >= desde && inicio < hasta ? [inicio] : [];
  const intervalo = parseInt(r.INTERVAL || "1", 10);
  const cuenta = r.COUNT ? parseInt(r.COUNT, 10) : Infinity;
  // Un UNTIL mal formado se ignora (la serie sigue): lanzar aquí rompería toda la agenda.
  const hastaRegla = r.UNTIL ? (parsearFecha({ params: {}, valor: r.UNTIL })?.fecha ?? null) : null;
  const byday = r.BYDAY ? r.BYDAY.split(",") : null;
  if (byday?.some((b) => !RE_BYDAY.test(b))) throw new Error(`BYDAY no válido: ${r.BYDAY}`);
  const diasSemana = byday?.map((b) => DIAS_ICS[b.slice(-2)]);
  const bymonth = enteros(r.BYMONTH)?.map((m) => m - 1);
  const bymonthday = enteros(r.BYMONTHDAY);
  const bysetpos = enteros(r.BYSETPOS);
  const limite = hastaRegla && hastaRegla < hasta ? new Date(hastaRegla.getTime() + 1) : hasta;

  const p0 = new Date(ev.inicio.pared);
  const [Y0, M0, D0] = [p0.getUTCFullYear(), p0.getUTCMonth(), p0.getUTCDate()];
  const hora = ((ev.inicio.pared % DIA_MS) + DIA_MS) % DIA_MS;
  const dia = (Y, M, D) => Date.UTC(Y, M, D);

  // Los días (en hora de pared, a las 00:00) del periodo número `paso` de la serie.
  const periodo = (paso) => {
    if (freq === "DAILY") {
      const d = new Date(dia(Y0, M0, D0 + paso * intervalo));
      const vale = (!diasSemana || diasSemana.includes(d.getUTCDay()))
        && (!bymonth || bymonth.includes(d.getUTCMonth()))
        && (!bymonthday || diasDelMes(d.getUTCFullYear(), d.getUTCMonth(), null, bymonthday).includes(d.getUTCDate()));
      return vale ? [d.getTime()] : [];
    }
    if (freq === "WEEKLY") {
      const lunes = D0 - ((p0.getUTCDay() + 6) % 7) + paso * 7 * intervalo;
      return (diasSemana ?? [p0.getUTCDay()])
        .map((dw) => dia(Y0, M0, lunes + ((dw + 6) % 7)))
        .filter((t) => !bymonth || bymonth.includes(new Date(t).getUTCMonth()));
    }
    if (freq === "MONTHLY") {
      const m = new Date(dia(Y0, M0 + paso * intervalo, 1));
      if (bymonth && !bymonth.includes(m.getUTCMonth())) return [];
      return diasDelMes(m.getUTCFullYear(), m.getUTCMonth(), byday, bymonthday, D0).map((d) => dia(m.getUTCFullYear(), m.getUTCMonth(), d));
    }
    // YEARLY. shortcut: sin BYMONTH, BYDAY y BYMONTHDAY se aplican al mes de DTSTART, no al año entero; ampliar si aparece un caso real.
    const Y = Y0 + paso * intervalo;
    return (bymonth ?? [M0]).flatMap((M) => diasDelMes(Y, M, byday, bymonthday, D0).map((d) => dia(Y, M, d)));
  };

  // Sin COUNT se empieza cerca de `desde`: con el tope de periodos, una serie de hace años desaparecería (AUD-017).
  let pasoIni = 0;
  if (cuenta === Infinity) {
    const d = new Date(desde.getTime());
    const meses = (d.getUTCFullYear() - Y0) * 12 + d.getUTCMonth() - M0;
    const transcurrido = { DAILY: (desde - inicio) / DIA_MS, WEEKLY: (desde - inicio) / (7 * DIA_MS), MONTHLY: meses, YEARLY: meses / 12 }[freq];
    pasoIni = Math.max(0, Math.floor(transcurrido / intervalo) - 2);
  }

  const out = [];
  let n = 0;
  for (let paso = pasoIni; paso < pasoIni + 5000; paso++) {
    let dias = [...new Set(periodo(paso))].sort((a, b) => a - b);
    if (bysetpos) dias = bysetpos.map((i) => (i > 0 ? dias[i - 1] : dias[dias.length + i])).filter((t) => t !== undefined).sort((a, b) => a - b);
    for (const t of dias) {
      const d = aInstante(t + hora, ev.inicio.zona);
      if (d < inicio) continue;
      if (d >= limite || n >= cuenta) return sinExcluidos(ev, out);
      n++;
      if (d >= desde) out.push(d);
    }
  }
  return sinExcluidos(ev, out);
}

// AUD-010: un evento que no se puede leer se descarta sin tumbar el resto; `ignorados.n` cuenta cuántos.
function ocurrencias(eventos, desde, hasta, ignorados = { n: 0 }) {
  const reemplazos = new Set(
    eventos.filter((e) => e.recurrenceId).map((e) => `${e.uid}|${e.recurrenceId.fecha.getTime()}`)
  );
  const res = [];
  for (const ev of eventos) {
    if (ev.estado === "CANCELLED") continue;
    try {
      if (!ev.inicio) throw new Error("sin DTSTART válido");
      const propias = [];
      const dur = ev.fin ? ev.fin.fecha - ev.inicio.fecha : ev.duracionMs ?? (ev.inicio.todoElDia ? 86400000 : 0);
      const inicios = ev.recurrenceId ? [ev.inicio.fecha] : expandir(ev, new Date(desde.getTime() - dur), hasta);
      for (const ini of inicios) {
        if (!ev.recurrenceId && (ev.rrule || ev.rdates.length) && reemplazos.has(`${ev.uid}|${ini.getTime()}`)) continue;
        const fin = new Date(ini.getTime() + (ev.periodos?.get(ini.getTime()) ?? dur));
        if (Number.isNaN(fin.getTime())) throw new Error("fecha no válida");
        const solapa = ev.inicio.todoElDia ? fin > desde && ini < hasta : (fin > desde || ini >= desde) && ini < hasta;
        if (solapa) propias.push({ titulo: ev.titulo || "(sin título)", lugar: ev.lugar, inicio: ini, fin, todoElDia: ev.inicio.todoElDia });
      }
      res.push(...propias);
    } catch (e) {
      ignorados.n++;
    }
  }
  return res.sort((a, b) => a.inicio - b.inicio);
}

// ---------- Utilidades ----------

// Escapa caracteres con significado en Markdown/HTML para que un título de
// evento no pueda alterar el formato de la nota.
function escaparMd(texto) {
  return String(texto ?? "")
    .replace(/[\\`*_{}\[\]()#+!|<>~=]/g, (c) => "\\" + c)
    .replace(/\s+/g, " ")
    .trim();
}

// requestUrl de Obsidian evita el bloqueo CORS de Google. Puede estar como
// global o solo en el módulo "obsidian"; si no aparece, se devuelve null.
function obtenerRequestUrl() {
  if (typeof globalThis.requestUrl === "function") return globalThis.requestUrl;
  try {
    const r = (typeof require === "function" ? require : globalThis.require)("obsidian").requestUrl;
    if (typeof r === "function") return r;
  } catch (e) { /* no disponible */ }
  return null;
}

// Clave de caché sin guardar la URL secreta en claro.
function claveCache(url) {
  let h = 5381;
  for (let i = 0; i < url.length; i++) h = ((h * 33) ^ url.charCodeAt(i)) >>> 0;
  return "cerebrojm-ical-" + h.toString(36);
}

// ---------- Exportación para pruebas fuera de Obsidian ----------
if (typeof module !== "undefined" && typeof dv === "undefined") {
  module.exports = { parsearICS, ocurrencias, escaparMd, obtenerRequestUrl, claveCache };
}

// ---------- Render en Obsidian ----------
if (typeof dv !== "undefined") {
  return (async () => {
    // Dataview vuelve a ejecutar el bloque sobre el mismo contenedor sin cancelar la ejecución anterior.
    const turno = {};
    dv.container.cerebroTurno = turno;
    const dias = (typeof input !== "undefined" && input && input.dias) || 7;
    const hoy = new Date(); hoy.setHours(0, 0, 0, 0);
    const hasta = new Date(hoy); hasta.setDate(hasta.getDate() + dias);

    // 1) URLs iCal desde la config local de Full Calendar
    const items = [];
    const avisos = [];
    const ignorados = { n: 0 };
    let fuentes = [];
    let textoCfg = null;
    let cfgIlegible = false;
    try { textoCfg = await dv.app.vault.adapter.read(CONFIG_FC); } catch (e) { /* sin configurar todavía */ }
    if (textoCfg !== null) {
      try { fuentes = (JSON.parse(textoCfg).calendarSources || []).filter((s) => s.type === "ical" && s.url); }
      catch (e) {
        cfgIlegible = true;
        avisos.push(`> [!warning] La configuración de Full Calendar (\`${CONFIG_FC}\`) no es un JSON válido y no se puede leer: ${escaparMd(e.message)}`);
      }
    }

    const req = obtenerRequestUrl();
    if (fuentes.length && !req) {
      avisos.push("> [!warning] `requestUrl` de Obsidian no está disponible: no se puede descargar el calendario. Abre [[Diagnóstico]].");
    }
    for (const f of fuentes) {
      const url = f.url.replace(/^webcal:/i, "https:");
      const clave = claveCache(url);
      let texto = null;
      try {
        if (!req) throw new Error("requestUrl no disponible");
        texto = (await req({ url })).text;
        if (!/BEGIN:VCALENDAR/.test(texto)) throw new Error("la respuesta no es un calendario iCal");
        try { localStorage.setItem(clave, JSON.stringify({ t: Date.now(), texto })); } catch (e) { /* caché llena */ }
      } catch (e) {
        let copia = null;
        try { copia = JSON.parse(localStorage.getItem(clave) || "null"); } catch (e2) { /* sin caché */ }
        if (copia && copia.texto) {
          texto = copia.texto;
          const cuando = new Date(copia.t).toLocaleString("es-ES", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
          avisos.push(`> [!info] Sin conexión con un calendario: se muestran los datos guardados del ${cuando}.`);
        } else {
          avisos.push(`> [!warning] No se pudo leer un calendario: ${escaparMd(e.message || String(e))}`);
        }
      }
      if (texto) {
        for (const o of ocurrencias(parsearICS(texto), hoy, hasta, ignorados)) items.push({ ...o, color: f.color, tipo: "evento" });
      }
    }
    if (ignorados.n) {
      avisos.push(`> [!warning] ${ignorados.n} ${ignorados.n === 1 ? "evento ignorado" : "eventos ignorados"}: el calendario tiene datos que no se pueden leer. El resto se muestra.`);
    }
    // Mientras se descargaba, otra ejecución ha tomado el bloque: pinta ella.
    if (dv.container.cerebroTurno !== turno) return;

    // 2) Fechas límite de proyectos abiertos
    for (const p of dv.pages(`"${CARPETA_PROYECTOS}"`).where((p) => p.tipo === "proyecto" && p.fecha_limite && !["completado", "archivado"].includes(p.estado))) {
      const d = new Date(p.fecha_limite.toJSDate ? p.fecha_limite.toJSDate() : p.fecha_limite);
      d.setHours(0, 0, 0, 0);
      // «Vencido» solo cuenta en activo y bloqueado, como en el Panel (00 Panel.md) y estado.mjs.
      if (d < hoy && !["activo", "bloqueado"].includes(p.estado)) continue;
      if (d < hasta) items.push({ titulo: p.file.link, inicio: d < hoy ? hoy : d, todoElDia: true, tipo: "limite", vencido: d < hoy, fechaReal: d });
    }

    if (!fuentes.length && !cfgIlegible) {
      dv.paragraph("> [!info] Calendario sin conectar\n> Ajustes → Full Calendar → *Add calendar* → **iCal** y pega la *dirección secreta en formato iCal* de Google Calendar. Ver `README.md`.");
    }
    for (const a of avisos) dv.paragraph(a);
    if (!items.length) { dv.paragraph(`*Nada en los próximos ${dias} días.*`); return; }

    const fmtHora = (d) => d.toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" });
    const claveDia = (d) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x.getTime(); };
    const nombreDia = (t) => {
      const diff = Math.round((t - hoy.getTime()) / 86400000);
      if (diff === 0) return "Hoy";
      if (diff === 1) return "Mañana";
      const s = new Date(t).toLocaleDateString("es-ES", { weekday: "long", day: "numeric", month: "short" });
      return s.charAt(0).toUpperCase() + s.slice(1);
    };

    // Un evento de varios días sale en cada día que ocupa dentro del rango (AUD-036).
    const grupos = new Map();
    for (const it of items) {
      const ultimo = it.fin ? claveDia(Math.max(it.fin - 1, it.inicio)) : 0;
      const d = new Date(Math.max(claveDia(it.inicio), hoy.getTime()));
      do {
        if (!grupos.has(d.getTime())) grupos.set(d.getTime(), []);
        grupos.get(d.getTime()).push(it);
        d.setDate(d.getDate() + 1);
      } while (d.getTime() <= ultimo && d < hasta);
    }
    for (const k of [...grupos.keys()].sort((a, b) => a - b)) {
      const lista = grupos.get(k).sort((a, b) => (b.todoElDia - a.todoElDia) || (a.inicio - b.inicio));
      dv.header(4, nombreDia(k));
      dv.list(lista.map((it) => {
        if (it.tipo === "limite") {
          return it.vencido
            ? `⚠️ **Vencido** (${it.fechaReal.toLocaleDateString("es-ES")}): ${it.titulo}`
            : `🎯 Fecha límite: ${it.titulo}`;
        }
        const hora = it.todoElDia ? "Todo el día" : `${fmtHora(it.inicio)}–${fmtHora(it.fin)}`;
        return `📅 ${hora} · **${escaparMd(it.titulo)}**${it.lugar ? ` · _${escaparMd(it.lugar)}_` : ""}`;
      }));
    }
  })();
}
