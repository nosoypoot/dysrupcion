import { handleVercel } from "../src/review/vercel";

declare const process: { env: Record<string, string | undefined> };

// Registration is real; all other review data and forms remain isolated from Cloudflare.
export default {
  fetch(request: Request): Promise<Response> {
    return handleVercel(request, {
      SUPABASE_URL: process.env.SUPABASE_URL,
      SUPABASE_SECRET_KEY: process.env.SUPABASE_SECRET_KEY,
      TURNSTILE_SITE_KEY: process.env.TURNSTILE_SITE_KEY,
      TURNSTILE_SECRET_KEY: process.env.TURNSTILE_SECRET_KEY,
    });
  },
};
