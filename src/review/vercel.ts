import { handleReview, reviewPath } from "./handler";
import { lumaEvents } from "./luma";
import { handleSupabaseRegistration, registrationConfig, type RegistrationEnvironment } from "./registration";

export async function handleVercel(request: Request, env: RegistrationEnvironment): Promise<Response> {
  const path = reviewPath(request);
  if (path === "/api/events" && request.method === "GET") return lumaEvents();
  if (path === "/api/register") return handleSupabaseRegistration(request, env);
  if (path === "/api/review" && request.method === "GET") {
    return Response.json({
      mode: "review",
      registration: { mode: "supabase", configured: registrationConfig(env) !== null },
      message: "El registro guarda solicitudes reales cuando está configurado. Los demás formularios son pruebas.",
    }, { headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow" } });
  }
  return handleReview(request);
}
