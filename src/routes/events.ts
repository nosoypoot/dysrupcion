import type { Env } from "../index";
import { sendEmail } from "../lib/email";
import { adminNewEvent } from "../lib/email-templates";

const TRACKS = ["Eventos", "Educacion", "Emprendimiento", "Impacto Local", "Puente"];
const LIMITS = { title: 200, date: 40, location: 200, source_url: 500, track: 30 };

interface NewEvent {
  title: string;
  date: string;
  location: string;
  source_url: string;
  source_platform: string;
  track: string;
}

type Validation = { ok: true; data: NewEvent } | { ok: false; error: string };

function validateEvent(input: unknown): Validation {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return { ok: false, error: "La solicitud debe ser un objeto JSON" };
  }
  const body = input as Record<string, unknown>;
  const values: Record<string, string> = {};
  for (const [field, max] of Object.entries(LIMITS)) {
    const value = body[field] ?? "";
    if (typeof value !== "string" || value.length > max) {
      return { ok: false, error: `Revisa el campo ${field} (máximo ${max} caracteres)` };
    }
    values[field] = value.trim();
  }
  if (!values.title) return { ok: false, error: "Escribe el título del encuentro" };
  if (!TRACKS.includes(values.track)) return { ok: false, error: "Selecciona una línea de acción" };

  const date = new Date(values.date);
  if (!(date.getTime() > Date.now())) return { ok: false, error: "Escribe una fecha futura válida" };

  let url: URL;
  try {
    url = new URL(values.source_url);
  } catch {
    return { ok: false, error: "Escribe un enlace válido" };
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") {
    return { ok: false, error: "Escribe un enlace válido" };
  }

  return {
    ok: true,
    data: {
      title: values.title,
      date: date.toISOString(),
      location: values.location,
      source_url: url.href,
      source_platform: url.hostname.replace(/^www\./, ""),
      track: values.track,
    },
  };
}

export async function handleEvents(
  request: Request,
  env: Env,
  ctx: ExecutionContext,
): Promise<Response> {
  if (request.method === "GET") {
    const { results } = await env.DB.prepare(
      `SELECT id, title, date, location, source_url, source_platform, track
         FROM events
        WHERE review_status = 'approved' AND date > ?
        ORDER BY date`,
    )
      .bind(new Date().toISOString())
      .all();
    return Response.json({ events: results ?? [] });
  }

  if (request.method === "POST") {
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return Response.json({ error: "JSON inválido" }, { status: 400 });
    }

    const validation = validateEvent(body);
    if (!validation.ok) return Response.json({ error: validation.error }, { status: 400 });
    const event = validation.data;

    try {
      await env.DB.prepare(
        `INSERT INTO events (title, date, location, source_url, source_platform, track)
         VALUES (?, ?, ?, ?, ?, ?)`,
      )
        .bind(event.title, event.date, event.location || null, event.source_url, event.source_platform, event.track)
        .run();
    } catch (err) {
      console.error("[events] insert failed:", err);
      return Response.json(
        { error: "No pudimos guardar el encuentro. Intenta de nuevo." },
        { status: 500 },
      );
    }

    const email = adminNewEvent(env.SITE_URL, event);
    ctx.waitUntil(
      sendEmail(env, { to: env.ADMIN_EMAIL, subject: email.subject, text: email.text }).catch((err) =>
        console.error("[email] admin notice (event) failed:", err),
      ),
    );

    return Response.json(
      { ok: true, message: "Recibimos tu encuentro. El equipo lo revisará antes de publicarlo." },
      { status: 201 },
    );
  }

  return Response.json({ error: "Method not allowed" }, { status: 405 });
}
