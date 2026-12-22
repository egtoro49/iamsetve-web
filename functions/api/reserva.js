// functions/api/reserva.js

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, x-iamsetve-secret",
  "Content-Type": "application/json; charset=utf-8",
};

function normalizarTexto(str = "") {
  return String(str)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase();
}

const SETS_VALIDOS = new Map([
  ["broadcast lounge principal", "Broadcast Lounge Principal"],
  ["cabina acustica master pro", "Cabina Acústica Master Pro"],
  ["set podcast", "Set Podcast"],
  ["estudio podcast", "Estudio Podcast"],
  ["sala vip", "Sala VIP"],
]);

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: CORS_HEADERS,
  });
}

export async function onRequestOptions() {
  return new Response(null, { status: 204, headers: CORS_HEADERS });
}

export async function onRequestPost(context) {
  const { request, env } = context;

  const webhookUrl = env.N8N_WEBHOOK_URL;
  const webhookSecret = env.IAMSETVE_SECRET || env.N8N_WEBHOOK_SECRET || "";

  if (!webhookUrl) {
    return jsonResponse(
      { ok: false, error: "Falta configurar N8N_WEBHOOK_URL en Cloudflare Pages." },
      500
    );
  }

  let payload;
  try {
    payload = await request.json();
  } catch {
    return jsonResponse(
      { ok: false, error: "El cuerpo de la petición debe ser un JSON válido." },
      400
    );
  }

  const setRaw = payload.set || payload.espacio || "";
  const nombre = String(payload.nombre || payload.name || "").trim();
  const telefono = String(payload.telefono || payload.whatsapp || "").trim();
  const email = String(payload.email || payload.correo || "").trim();
  const inicio = String(payload.inicio || payload.start || "").trim();
  const fin = String(payload.fin || payload.end || "").trim();

  if (!setRaw || !nombre || !email || !inicio || !fin) {
    return jsonResponse(
      {
        ok: false,
        error: "Faltan campos obligatorios: set, nombre, email, inicio y fin.",
      },
      400
    );
  }

  const setNormalizado = normalizarTexto(setRaw);
  const setOficial = SETS_VALIDOS.get(setNormalizado);

  if (!setOficial) {
    return jsonResponse(
      {
        ok: false,
        error: `Set no válido: "${setRaw}".`,
        sets_validos: Array.from(SETS_VALIDOS.values()),
      },
      400
    );
  }

  const dataParaN8n = {
    set: setOficial,
    nombre,
    telefono,
    email,
    inicio,
    fin,
    origen: "web-iamsetve",
  };

  try {
    const headers = { "Content-Type": "application/json" };
    if (webhookSecret) {
      headers["x-iamsetve-secret"] = webhookSecret;
    }

    const n8nRes = await fetch(webhookUrl, {
      method: "POST",
      headers,
      body: JSON.stringify(dataParaN8n),
    });

    const text = await n8nRes.text();
    let n8nData;
    try {
      n8nData = JSON.parse(text);
    } catch {
      n8nData = { raw: text };
    }

    if (!n8nRes.ok) {
      return jsonResponse(
        {
          ok: false,
          error: "n8n devolvió un error al procesar la reserva.",
          status: n8nRes.status,
          detalle: n8nData,
        },
        n8nRes.status
      );
    }

    return jsonResponse({
      ok: true,
      mensaje: "Reserva enviada correctamente al agente IA.",
      reserva: dataParaN8n,
      n8n: n8nData,
    });
  } catch (err) {
    return jsonResponse(
      {
        ok: false,
        error: "No se pudo conectar con el webhook de n8n.",
        detalle: err.message,
      },
      502
    );
  }
}
