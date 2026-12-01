// supabase/functions/agenda-alertas/index.ts
//
// Avisos al celular de la agenda personal (reuniones, tareas y
// recordatorios con alerta). La invoca pg_cron cada 5 minutos (ver
// supabase/migrations/20261201130000_cron_agenda_alertas.sql).
//
// En cada corrida busca los avisos que tocaban en los últimos 15 minutos
// (hora de Argentina) y todavía no salieron, y los manda al autor y a los
// invitados. Lo que ya salió queda en agenda_avisos (ítem, día, persona):
// correr de más o con atraso no duplica nada.
//
// La regla del momento del aviso es la misma de src/utils/agendaPersonal.js
// (momentoDeAlerta): con hora, `alerta_min` antes; sin hora, a las 9 del día
// (o del anterior si la alerta es de un día o más).
//
// Despliegue: supabase functions deploy agenda-alertas
// Usa los mismos secretos que smart-service (VAPID_* y CRON_SECRET).

import { createClient } from "npm:@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const VAPID_PUBLIC_KEY = Deno.env.get("VAPID_PUBLIC_KEY");
const VAPID_PRIVATE_KEY = Deno.env.get("VAPID_PRIVATE_KEY");
const VAPID_SUBJECT = Deno.env.get("VAPID_SUBJECT") || "mailto:soporte@virtualstats.com";
const CRON_SECRET = Deno.env.get("CRON_SECRET");

const OFFSET_AR_MIN = -180;        // Argentina, UTC-3 todo el año
const MIRAR_ATRAS_MIN = 15;        // tolera corridas atrasadas sin mandar repetido
const HORA_SIN_HORA = "09:00";
const JSON_H = { "Content-Type": "application/json" };

const faltan = ["VAPID_PUBLIC_KEY", "VAPID_PRIVATE_KEY", "SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY"]
  .filter((k) => !Deno.env.get(k));
if (!faltan.length) webpush.setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC_KEY!, VAPID_PRIVATE_KEY!);
const supabase = createClient(SUPABASE_URL, SERVICE_ROLE_KEY);

const pad = (n: number) => String(n).padStart(2, "0");
const aISO = (d: Date) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
const deISO = (s: string) => { const [a, m, d] = s.slice(0, 10).split("-").map(Number); return new Date(Date.UTC(a, m - 1, d)); };
const sumarDias = (s: string, n: number) => { const d = deISO(s); d.setUTCDate(d.getUTCDate() + n); return aISO(d); };
const local = (msUtc: number) => { const d = new Date(msUtc + OFFSET_AR_MIN * 60000); return `${aISO(d)}T${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`; };

function ocurrencias(it: any, desde: string, hasta: string): string[] {
  if (!it.fecha) return [];
  const inicio = String(it.fecha).slice(0, 10);
  const tope = it.repetir_hasta && it.repetir_hasta < hasta ? it.repetir_hasta : hasta;
  if (it.repeticion === "semanal") {
    const out: string[] = []; let f = inicio;
    if (f < desde) f = sumarDias(f, Math.ceil((deISO(desde).getTime() - deISO(f).getTime()) / (7 * 86400000)) * 7);
    for (; f <= tope; f = sumarDias(f, 7)) if (f >= desde) out.push(f);
    return out;
  }
  if (it.repeticion === "mensual") {
    const out: string[] = []; const b = deISO(inicio); const dia = b.getUTCDate();
    for (let k = 0; k < 600; k++) {
      const d = new Date(Date.UTC(b.getUTCFullYear(), b.getUTCMonth() + k, dia));
      if (d.getUTCDate() !== dia) continue;
      const f = aISO(d); if (f > tope) break; if (f >= desde) out.push(f);
    }
    return out;
  }
  return inicio >= desde && inicio <= hasta ? [inicio] : [];
}

function momento(it: any, fecha: string): string | null {
  if (it.alerta_min == null) return null;
  const [h, m] = String(it.hora || HORA_SIN_HORA).slice(0, 5).split(":").map(Number);
  const d = deISO(fecha); d.setUTCHours(h, m, 0, 0);
  d.setUTCMinutes(d.getUTCMinutes() - (it.hora ? Number(it.alerta_min) : (Number(it.alerta_min) >= 1440 ? 1440 : 0)));
  return `${aISO(d)}T${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
}

const TIPO = { reunion: "📅 Reunión", tarea: "✅ Tarea", recordatorio: "🔔 Recordatorio" } as Record<string, string>;
function texto(it: any, fecha: string, ahora: string) {
  const hoy = ahora.slice(0, 10);
  const cuando = fecha === hoy ? "Hoy" : fecha === sumarDias(hoy, 1) ? "Mañana" : `${fecha.slice(8, 10)}/${fecha.slice(5, 7)}`;
  const hora = it.hora ? ` · ${String(it.hora).slice(0, 5)}` : "";
  const lugar = it.lugar ? ` · ${it.lugar}` : "";
  return { title: `${TIPO[it.tipo] || "📅"}: ${it.titulo}`, body: `${cuando}${hora}${lugar}`.trim() };
}

Deno.serve(async (req) => {
  if (faltan.length) return new Response(JSON.stringify({ ok: false, error: `Faltan secretos: ${faltan.join(", ")}` }), { status: 500, headers: JSON_H });
  if (!CRON_SECRET) return new Response(JSON.stringify({ ok: false, error: "Falta el secreto CRON_SECRET (el mismo de smart-service)." }), { status: 500, headers: JSON_H });
  if (req.headers.get("x-cron-secret") !== CRON_SECRET) return new Response(JSON.stringify({ ok: false, error: "x-cron-secret no coincide." }), { status: 401, headers: JSON_H });

  const ahoraMs = Date.now();
  const hasta = local(ahoraMs);
  const desde = local(ahoraMs - MIRAR_ATRAS_MIN * 60000);
  const d0 = sumarDias(desde.slice(0, 10), -1);
  const d1 = sumarDias(hasta.slice(0, 10), 2);

  const { data: items, error } = await supabase.from("agenda_personal")
    .select("id, club_id, autor, tipo, titulo, fecha, hora, lugar, alerta_min, repeticion, repetir_hasta, invitados, hecho")
    .not("alerta_min", "is", null).eq("hecho", false)
    .or(`repeticion.neq.ninguna,and(fecha.gte.${d0},fecha.lte.${d1})`);
  if (error) return new Response(JSON.stringify({ ok: false, error: error.message }), { status: 500, headers: JSON_H });

  const resumen = { revisados: items?.length || 0, avisos: 0, entregados: 0, sinDispositivo: 0, vencidos: 0, fallados: 0, errores: [] as string[] };

  for (const it of items || []) {
    for (const fecha of ocurrencias(it, d0, d1)) {
      const cuando = momento(it, fecha);
      if (!cuando || cuando <= desde || cuando > hasta) continue;
      const personas = [...new Set([it.autor, ...(it.invitados || [])])];
      const { data: ya } = await supabase.from("agenda_avisos").select("perfil_id").eq("item_id", it.id).eq("fecha", fecha).in("perfil_id", personas);
      const pendientes = personas.filter((p) => !(ya || []).some((x: any) => x.perfil_id === p));
      if (!pendientes.length) continue;
      /* Se marca antes de mandar: si dos corridas se pisan, la segunda choca
         con la clave primaria y no manda de nuevo. */
      const { error: errMarca } = await supabase.from("agenda_avisos").insert(pendientes.map((p) => ({ item_id: it.id, fecha, perfil_id: p })));
      if (errMarca) { resumen.errores.push(`${it.id}: ${errMarca.message}`); continue; }
      resumen.avisos += pendientes.length;
      const { data: subs } = await supabase.from("push_subscriptions").select("endpoint, p256dh, auth, perfil_id").in("perfil_id", pendientes);
      if (!subs?.length) { resumen.sinDispositivo += pendientes.length; continue; }
      const payload = JSON.stringify({ ...texto(it, fecha, hasta), tag: `agenda-${it.id}-${fecha}`, data: { url: "/agenda" } });
      await Promise.allSettled(subs.map(async (s: any) => {
        try {
          await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload);
          resumen.entregados++;
        } catch (e: any) {
          if (e?.statusCode === 404 || e?.statusCode === 410) {
            await supabase.from("push_subscriptions").delete().eq("endpoint", s.endpoint);
            resumen.vencidos++;
          } else { resumen.fallados++; resumen.errores.push(`${e?.statusCode || "?"} ${e?.message || e}`); }
        }
      }));
    }
  }
  return new Response(JSON.stringify({ ok: true, ventana: [desde, hasta], ...resumen }), { headers: JSON_H });
});
