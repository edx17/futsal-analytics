// supabase/functions/liga-sync/index.ts
//
// AFA Stats / Otras competencias: baja los partidos de segundopalo.com (las
// mismas consultas que 1ra-scraper.js e inf-scraper.js) y los guarda en
// liga_partidos. No depende de ningún club: la liga es una sola para todos.
//
// Pedido (POST, con la sesión del usuario):
//   { modo: 'previa' | 'aplicar', competencias?: string[] }
//   - previa:  consulta segundopalo y devuelve qué cambiaría, sin guardar.
//   - aplicar: lo mismo, y guarda. Volver a correrlo no duplica nada: cada
//              partido se identifica por su id en segundopalo.
//   Sin `competencias`, van todas las activas.
//
// Quién puede: sólo el superusuario (la liga es una sola para todos los
// clubes). Leer los datos lo puede todo el mundo (ver la migración liga_afa).

import { createClient } from "npm:@supabase/supabase-js@2";
import { consultasDe, planificar, TIPOS_INFERIORES, competenciasDelAnio,
  pendientesDeEdicion, edicionesAProbar, edicionesPorDivision, abrirConEdicion } from "./logica.js";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

/* La clave pública (anon) de la API de segundopalo, la misma que usa su web y
   los scrapers. Si algún día la cambian, se pisa con el secreto. */
const SEGUNDOPALO_URL = "https://api.segundopalo.com/rest/v1/rpc/";
const SEGUNDOPALO_KEY = Deno.env.get("SEGUNDOPALO_ANON_KEY") ||
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImFyaWtxdmt2YW1rd3puY29qenJyIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Mjg1MzE4NTIsImV4cCI6MjA0NDEwNzg1Mn0.N51Fk5my1gPmPfSuL92yQhWEQZCdrjwTCj_dTCn6xdo";

/* Una competencia atrás de la otra con una pausa corta (las de inferiores
   piden sus tipos de torneo juntos): no queremos que segundopalo nos vea
   como un ataque. */
const PAUSA_MS = 150;

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const responder = (cuerpo: unknown, status = 200) =>
  new Response(JSON.stringify(cuerpo), { status, headers: { ...CORS, "Content-Type": "application/json" } });

const dormir = (ms: number) => new Promise((r) => setTimeout(r, ms));

const CABECERAS = {
  apikey: SEGUNDOPALO_KEY,
  Authorization: `Bearer ${SEGUNDOPALO_KEY}`,
  "Content-Type": "application/json",
};

async function consultarUna({ rpc, cuerpo, normalizar }: { rpc: string; cuerpo: unknown; normalizar: (x: unknown) => unknown }) {
  const res = await fetch(SEGUNDOPALO_URL + rpc, { method: "POST", headers: CABECERAS, body: JSON.stringify(cuerpo) });
  if (!res.ok) throw new Error(`la fuente de AFA Futsal respondió ${res.status}`);
  const datos = await res.json();
  if (!Array.isArray(datos)) throw new Error("la fuente de AFA Futsal no devolvió una lista");
  return datos.map(normalizar);
}

/* Los tipos de torneo de inferiores que tiene segundopalo (regular, playoff,
   Copa Futuro, de Oro, de Plata…). Si agregan uno, se consulta solo. */
async function tiposInferiores(): Promise<number[]> {
  try {
    const res = await fetch(SEGUNDOPALO_URL.replace("/rpc/", "/") + "tipo_torneo_inferiores?select=id", { headers: CABECERAS });
    const filas = res.ok ? await res.json() : null;
    const ids = Array.isArray(filas) ? filas.map((f) => Number(f?.id)).filter((n) => Number.isInteger(n) && n > 0) : [];
    return ids.length ? ids : TIPOS_INFERIORES;
  } catch {
    return TIPOS_INFERIORES;
  }
}

/* Una competencia puede ser varias consultas (en inferiores, una por tipo de
   torneo, en paralelo). La del regular (o la única) tiene que andar; las
   demás, si fallan, se reintentan en la próxima actualización. */
async function consultarSegundopalo(competencia: Record<string, unknown>, tipos: number[]) {
  const consultas = consultasDe(competencia, tipos);
  const resultados = await Promise.allSettled(consultas.map(consultarUna));
  const principal = consultas.findIndex((c: { tipo?: number }) => !c.tipo || c.tipo === 1);
  const fallo = resultados[principal >= 0 ? principal : 0];
  if (fallo.status === "rejected") throw fallo.reason;
  return resultados.flatMap((r) => (r.status === "fulfilled" ? r.value : []));
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return responder({ error: "Usá POST" }, 405);

  const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, { auth: { persistSession: false } });

  // ── Quién pide ──────────────────────────────────────────────────────────
  const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  const { data: usuario } = token ? await admin.auth.getUser(token) : { data: null };
  if (!usuario?.user) return responder({ error: "Tenés que iniciar sesión" }, 401);
  const { data: perfil } = await admin.from("perfiles").select("rol").eq("id", usuario.user.id).maybeSingle();
  if (!perfil || String(perfil.rol).toLowerCase() !== "superuser") {
    return responder({ error: "Sólo el superusuario actualiza los datos de la liga" }, 403);
  }

  let pedido: { modo?: string; competencias?: string[] } = {};
  try { pedido = await req.json(); } catch { /* cuerpo vacío: previa de todo */ }
  const aplicar = pedido.modo === "aplicar";

  // ── El año nuevo ────────────────────────────────────────────────────────
  /* La primera actualización del año arma sus competencias a partir de las
     del año anterior (logica.js, competenciasDelAnio): Primera queda lista,
     inferiores en pausa hasta saber su edición. Sólo al aplicar. */
  let abiertas: string[] = [];
  const ediciones: { id: string; edicion: number }[] = [];
  if (aplicar) {
    const anio = Number(new Intl.DateTimeFormat("en", { timeZone: "America/Argentina/Buenos_Aires", year: "numeric" }).format(new Date()));
    const { data: todas } = await admin.from("liga_competencias").select("*");
    const nuevas = competenciasDelAnio(todas || [], anio);
    if (nuevas.length) {
      const { error } = await admin.from("liga_competencias").upsert(nuevas, { onConflict: "id", ignoreDuplicates: true });
      if (!error) abiertas = nuevas.map((c) => c.id);
    }

    /* Inferiores en pausa: se busca su edición del año en segundopalo
       (logica.js, edicionesPorDivision). Las que aparecen se activan y se
       bajan en esta misma actualización; las que no, se prueban la próxima. */
    const { data: actuales } = await admin.from("liga_competencias").select("*");
    const pendientes = pendientesDeEdicion(actuales || [], anio);
    if (pendientes.length) {
      const divisiones = [...new Set(pendientes.map((c) => c.division))];
      const categoria = pendientes[0].fuente_params?.categoria_id;
      const probadas = [];
      for (const edicion of edicionesAProbar(actuales || [])) {
        await dormir(PAUSA_MS);
        try {
          const res = await fetch(SEGUNDOPALO_URL + "get_partidos_inferiores_por_edicion_categoria_tipo_inferiores", {
            method: "POST", headers: CABECERAS,
            body: JSON.stringify({ p_edicion_id: edicion, p_categoria_id: categoria, p_tipo_torneo_inferiores_id: 1 }),
          });
          probadas.push({ edicion, filas: res.ok ? await res.json() : [] });
        } catch { /* se prueba de nuevo en la próxima */ }
        const halladas = edicionesPorDivision(probadas, divisiones, anio);
        if (divisiones.every((d) => halladas[d] != null)) break;
      }
      for (const c of abrirConEdicion(pendientes, edicionesPorDivision(probadas, divisiones, anio))) {
        const { error } = await admin.from("liga_competencias").update({ activa: c.activa, fuente_params: c.fuente_params }).eq("id", c.id);
        if (!error) ediciones.push({ id: c.id, edicion: c.fuente_params.edicion_id });
      }
    }
  }

  // ── Qué se baja ─────────────────────────────────────────────────────────
  let consulta = admin.from("liga_competencias").select("*").eq("activa", true).order("orden");
  if (Array.isArray(pedido.competencias) && pedido.competencias.length) {
    consulta = consulta.in("id", pedido.competencias);
  }
  const { data: competencias, error: errComp } = await consulta;
  if (errComp) return responder({ error: errComp.message }, 500);

  const tipos = (competencias || []).some((c) => c.fuente === "inferiores") ? await tiposInferiores() : TIPOS_INFERIORES;

  const resultado = [];
  for (const [i, comp] of (competencias || []).entries()) {
    if (i > 0) await dormir(PAUSA_MS);
    const fila: Record<string, unknown> = { id: comp.id, nombre: comp.nombre };
    try {
      const recibidos = await consultarSegundopalo(comp, tipos);
      const { data: existentes, error: errEx } = await admin
        .from("liga_partidos").select("*").eq("competencia_id", comp.id);
      if (errEx) throw new Error(errEx.message);

      const { guardar, resumen } = planificar(existentes || [], recibidos);
      Object.assign(fila, resumen, { recibidos: recibidos.length });

      /* Para la vista previa: los resultados nuevos, que es lo que más
         interesa ver antes de confirmar. */
      const previos = new Map((existentes || []).map((e) => [Number(e.id_externo), e]));
      fila.muestra = guardar
        .filter((p) => /^finalizado$/i.test(p.estado || "") && !/^finalizado$/i.test(previos.get(p.id_externo)?.estado || ""))
        .slice(0, 8)
        .map((p) => `${p.etapa ? `${[p.etapa, p.fase].filter(Boolean).join(" · ")}` : `F${p.jornada ?? "?"}`} · ${p.local} ${p.goles_local ?? "-"}-${p.goles_visitante ?? "-"} ${p.visitante}${p.penales_local != null ? ` (pen. ${p.penales_local}-${p.penales_visitante})` : ""}`);

      if (aplicar) {
        const ahora = new Date().toISOString();
        for (let k = 0; k < guardar.length; k += 500) {
          const lote = guardar.slice(k, k + 500).map((p) => ({ ...p, competencia_id: comp.id, actualizado_at: ahora }));
          const { error } = await admin.from("liga_partidos").upsert(lote, { onConflict: "competencia_id,id_externo" });
          if (error) throw new Error(error.message);
        }
        await admin.from("liga_competencias").update({ actualizado_at: ahora }).eq("id", comp.id);
        fila.guardados = guardar.length;
      }
    } catch (e) {
      fila.error = e instanceof Error ? e.message : String(e);
    }
    resultado.push(fila);
  }

  return responder({ modo: aplicar ? "aplicar" : "previa", competencias: resultado, abiertas, ediciones });
});
