export interface CaptchaEnvironment {
  TURNSTILE_SITE_KEY?: string;
  TURNSTILE_SECRET_KEY?: string;
}

const actions: Record<string, string> = {
  "/api/register": "register", "/api/initiatives": "initiative",
  "/api/events": "event", "/api/events/scrape": "scrape",
};

function error(message: string, status: number) {
  return Response.json({ error: message, stored: false, review: false }, {
    status, headers: { "Cache-Control": "no-store" },
  });
}

export function captchaConfig(env: CaptchaEnvironment) {
  return env.TURNSTILE_SITE_KEY?.trim() && env.TURNSTILE_SECRET_KEY?.trim()
    ? Response.json({ sitekey: env.TURNSTILE_SITE_KEY.trim() }, { headers: { "Cache-Control": "no-store" } })
    : error("La verificación no está disponible. Intenta más tarde.", 503);
}

/** Shared by the two HTTP entry points, before any form handler or database write. */
export async function protectForm(request: Request, path: string, env: CaptchaEnvironment): Promise<Response | null> {
  const action = actions[path];
  if (request.method !== "POST" || !action) return null;
  if (!env.TURNSTILE_SECRET_KEY?.trim() || !env.TURNSTILE_SITE_KEY?.trim()) {
    return error("La verificación no está disponible. Intenta más tarde.", 503);
  }
  let input: unknown;
  const reader = request.clone().body?.getReader();
  try {
    const decoder = new TextDecoder();
    let size = 0;
    let text = "";
    if (reader) {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > 32768) {
          void reader.cancel().catch(() => {});
          return error("La solicitud es demasiado grande.", 413);
        }
        text += decoder.decode(value, { stream: true });
      }
    }
    input = JSON.parse(text + decoder.decode());
  } catch { return error("Revisa los datos del formulario.", 400); }
  finally { reader?.releaseLock(); }
  const token = input && typeof input === "object" && !Array.isArray(input)
    ? (input as Record<string, unknown>)["cf-turnstile-response"] : undefined;
  if (typeof token !== "string" || !token.trim() || token.length > 2048) {
    return error("Completa la verificación de seguridad.", 400);
  }
  try {
    const result = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ secret: env.TURNSTILE_SECRET_KEY.trim(), response: token }),
      signal: AbortSignal.timeout(5000), redirect: "error",
    });
    if (!result.ok) throw new Error("Verification unavailable");
    const verification = await result.json() as { success?: boolean; hostname?: string; action?: string };
    if (verification.success !== true || verification.action !== action ||
      verification.hostname?.toLowerCase() !== new URL(request.url).hostname.toLowerCase()) {
      return error("La verificación venció o no es válida. Intenta de nuevo.", 403);
    }
    return null;
  } catch { return error("No pudimos verificar el envío. Intenta de nuevo.", 503); }
}
