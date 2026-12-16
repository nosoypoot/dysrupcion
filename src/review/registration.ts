import { validateRegistration } from "../lib/registration";
import type { CaptchaEnvironment } from "../lib/captcha";

export interface RegistrationEnvironment extends CaptchaEnvironment {
  SUPABASE_URL?: string;
  SUPABASE_SECRET_KEY?: string;
}

// Update this version when the published code changes; preserve previous versions in Git.
export const CODE_OF_CONDUCT_VERSION = "2026-12-16";
const MAX_BODY_BYTES = 32768;
const UNAVAILABLE = "El registro no está disponible por el momento. Intenta más tarde; no confirmamos tu solicitud.";

function json(data: Record<string, unknown>, status: number): Response {
  return Response.json({ review: false, stored: false, ...data }, {
    status,
    headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow" },
  });
}

export function registrationConfig(env: RegistrationEnvironment) {
  try {
    const url = new URL(env.SUPABASE_URL || "");
    const key = env.SUPABASE_SECRET_KEY?.trim();
    // Hosted project URLs only: credentials must never be forwarded to arbitrary URLs.
    if (url.protocol !== "https:" || !/^[a-z0-9]+\.supabase\.co$/.test(url.hostname)
      || url.username || url.password || url.port || url.pathname !== "/" || url.search || url.hash
      || !key?.startsWith("sb_secret_") || /\s/.test(key)) return null;
    return { endpoint: `${url.origin}/rest/v1/member_applications`, key };
  } catch { return null; }
}

/** Vercel registration writes only; the browser never receives a database credential. */
export async function handleSupabaseRegistration(
  request: Request,
  env: RegistrationEnvironment,
  fetcher: typeof fetch = fetch,
): Promise<Response> {
  if (request.method !== "POST") {
    const response = json({ error: "Método no permitido" }, 405);
    response.headers.set("Allow", "POST");
    return response;
  }
  const config = registrationConfig(env);
  if (!config) {
    console.error("[registration] Supabase environment is missing or invalid");
    return json({ error: UNAVAILABLE }, 503);
  }

  let input: unknown;
  try {
    // Bound streamed bodies as well as requests with a Content-Length header.
    const reader = request.body?.getReader();
    const decoder = new TextDecoder();
    let length = 0;
    let text = "";
    if (reader) {
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          length += value.byteLength;
          if (length > MAX_BODY_BYTES) {
            await reader.cancel();
            return json({ error: "La solicitud es demasiado grande" }, 413);
          }
          text += decoder.decode(value, { stream: true });
        }
        text += decoder.decode();
      } finally { reader.releaseLock(); }
    }
    input = JSON.parse(text);
  } catch { return json({ error: "JSON inválido" }, 400); }
  const validation = validateRegistration(input);
  if (!validation.ok) return json({ error: validation.error }, 400);
  const body = validation.data;

  // Map accepted fields explicitly: a caller cannot set status, timestamps or consent version.
  const row = {
    nombre: body.nombre, email: body.email, whatsapp: body.whatsapp,
    linkedin: body.linkedin, github: body.github || null, origen: body.origen || null,
    expertise: body.expertise || null, referred_by: body.referred_by || null,
    motivacion: body.motivacion, acepta_contrato: true,
    codigo_conducta_version: CODE_OF_CONDUCT_VERSION,
    directorio_publico: body.directorio === true,
    directorio_accepted_at: body.directorio === true ? new Date().toISOString() : null,
  };
  try {
    const response = await fetcher(config.endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json", apikey: config.key, Prefer: "return=minimal" },
      body: JSON.stringify(row),
      signal: AbortSignal.timeout(10000),
      redirect: "error",
    });
    if (response.status === 201) {
      return json({ ok: true, stored: true, message: "Solicitud recibida. El equipo la revisará y te contactará." }, 201);
    }
    const failure = await response.json().catch(() => null) as { code?: string } | null;
    if (response.status === 409 && failure?.code === "23505") {
      return json({ error: "Ya recibimos una solicitud con este correo. No necesitas enviarla otra vez." }, 409);
    }
    // Never return upstream messages: they can contain contact data or database details.
    console.error("[registration] Supabase insert failed", {
      status: response.status,
      code: typeof failure?.code === "string" && /^[A-Z0-9]{5,10}$/.test(failure.code)
        ? failure.code : "unknown",
    });
    return json({ error: UNAVAILABLE }, 503);
  } catch {
    console.error("[registration] Supabase request failed; receipt unconfirmed");
    return json({ error: "No pudimos confirmar el envío. Intenta de nuevo con el mismo correo para evitar duplicados." }, 503);
  }
}
