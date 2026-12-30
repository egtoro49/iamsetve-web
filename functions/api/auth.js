// functions/api/auth.js
export async function onRequestPost(context) {
  try {
    const { pin } = await context.request.json();
    const cleanPin = (pin || "").trim();

    if (!cleanPin) {
      return Response.json(
        { ok: false, error: "Debes ingresar un PIN o clave de acceso." },
        { status: 400 }
      );
    }

    // Claves temporales solo para pruebas del flujo de Dashboard Podcast
    if (cleanPin === "MIEMBRO2026") {
      return Response.json({ ok: true, rol: "miembro", nombre: "Miembro Prueba" });
    }
    if (cleanPin === "ADMIN2026") {
      return Response.json({ ok: true, rol: "admin", nombre: "Administrador Prueba" });
    }

    // Validación real en producción contra n8n -> Google Sheets
    const webhookUrl = context.env.N8N_AUTH_WEBHOOK_URL;
    if (!webhookUrl) {
      return Response.json(
        { ok: false, error: "Webhook de validación no configurado en Cloudflare." },
        { status: 500 }
      );
    }

    const res = await fetch(webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ pin: cleanPin }),
    });

    const data = await res.json().catch(() => ({}));

    if (!res.ok || !data.ok) {
      return Response.json(
        { ok: false, error: data.error || "PIN inválido o membresía inactiva." },
        { status: 401 }
      );
    }

    return Response.json({
      ok: true,
      rol: data.rol || "miembro",
      nombre: data.nombre || "",
      horas_disponibles: data.horas_disponibles ?? null,
    });
  } catch (err) {
    return Response.json(
      { ok: false, error: "Error al validar el acceso." },
      { status: 500 }
    );
  }
}
