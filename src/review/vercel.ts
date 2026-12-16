import { handleReview, reviewPath } from "./handler";
import { lumaEvents } from "./luma";
import { captchaConfig, protectForm } from "../lib/captcha";
import { handleSupabaseRegistration, registrationConfig, type RegistrationEnvironment } from "./registration";

export async function handleVercel(request: Request, env: RegistrationEnvironment): Promise<Response> {
  const path = reviewPath(request);
  if (path === "/api/captcha" && request.method === "GET") return captchaConfig(env);
  const blocked = await protectForm(request, path, env);
  if (blocked) return blocked;
  if (path === "/api/events" && request.method === "GET") return lumaEvents();
  if (path === "/api/register") return handleSupabaseRegistration(request, env);
  if (path === "/api/review" && request.method === "GET") {
    return Response.json({
      mode: "review",
      registration: { mode: "supabase", configured: registrationConfig(env) !== null },
      captcha: { configured: Boolean(env.TURNSTILE_SITE_KEY?.trim() && env.TURNSTILE_SECRET_KEY?.trim()) },
      message: "El registro guarda solicitudes reales cuando está configurado. Los demás formularios son pruebas.",
    }, { headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow" } });
  }
  return handleReview(request);
}
