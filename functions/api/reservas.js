// functions/api/reservas.js

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, x-iamsetve-secret",
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "no-store, max-age=0",
};

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: CORS_HEADERS,
  });
}

// Convierte un CSV simple de Google Sheets en un arreglo de objetos
function parseCSV(csvText) {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length < 2) return [];

  const headers = lines[0].split(",").map((h) => h.trim().replace(/^"|"$/g, ""));

  return lines.slice(1).map((line) => {
    const values = line.match(/(".*?"|[^",\s]+)(?=\s*,|\s*$)/g) || [];
    const obj = {};
    headers.forEach((header, idx) => {
      const raw = values[idx] ?? "";
      obj[header] = raw.replace(/^"|"$/g, "").trim();
    });
    return obj;
  });
}

// Preflight CORS
export async function onRequestOptions() {
  return new Response(null, { status: 204, headers: CORS_HEADERS });
}

// Endpoint principal: GET /api/reservas
export async function onRequestGet(context) {
  const { env } = context;

  const n8nReservasUrl = env.N8N_RESERVAS_URL;
  const webhookSecret = env.IAMSETVE_SECRET || env.N8N_WEBHOOK_SECRET || "";
  const sheetsCsvUrl = env.GOOGLE_SHEETS_CSV_URL;

  try {
    // Opción 1: Consultar el webhook de agenda en n8n
    if (n8nReservasUrl) {
      const headers = { Accept: "application/json" };
      if (webhookSecret) {
        headers["x-iamsetve-secret"] = webhookSecret;
      }

      const res = await fetch(n8nReservasUrl, { method: "GET", headers });
      if (!res.ok) {
        return jsonResponse(
          {
            ok: false,
            error: "n8n devolvió un error al consultar las reservas.",
            status: res.status,
          },
          res.status
        );
      }

      const data = await res.json();
      const reservas = Array.isArray(data) ? data : data.reservas || [];
      return jsonResponse({
        ok: true,
        source: "n8n",
        updatedAt: new Date().toISOString(),
        reservas,
      });
    }

    // Opción 2: Leer directamente desde Google Sheets publicado como CSV
    if (sheetsCsvUrl) {
      const res = await fetch(sheetsCsvUrl, { method: "GET" });
      if (!res.ok) {
        return jsonResponse(
          {
            ok: false,
            error: "No se pudo leer la hoja de Google Sheets.",
            status: res.status,
          },
          res.status
        );
      }

      const csvText = await res.text();
      const reservas = parseCSV(csvText);
      return jsonResponse({
        ok: true,
        source: "google_sheets",
        updatedAt: new Date().toISOString(),
        reservas,
      });
    }

    // Si aún no se ha configurado ninguna fuente en Cloudflare Pages
    return jsonResponse(
      {
        ok: false,
        error:
          "Falta configurar N8N_RESERVAS_URL o GOOGLE_SHEETS_CSV_URL en Cloudflare Pages.",
        reservas: [],
      },
      500
    );
  } catch (err) {
    return jsonResponse(
      {
        ok: false,
        error: "Error interno al obtener la agenda de reservas.",
        detalle: err.message,
      },
      502
    );
  }
}
