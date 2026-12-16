# Protocolo para adaptar el sitio a tu comunidad

Esta guía cubre Cloudflare Workers y D1. Para usar el formulario de registro en Vercel, consulta la [guía de Supabase](supabase-registration.md).

## 1. Crea tu copia

```bash
gh repo fork crismxiex/dysrupcion --clone
cd dysrupcion
npm ci
```

## 2. Personaliza el sitio

Adapta los textos en `public/` y los colores en `public/css/design-system.css`.
Sustituye los datos de Dysrupción en `wrangler.toml` por los de tu comunidad. Conserva las secciones de recursos y base de datos.

```toml
name = "mi-comunidad"
account_id = "tu-cuenta-de-cloudflare"

[vars]
ADMIN_EMAIL = "hola@ejemplo.com"
FROM_EMAIL = "Mi comunidad <hola@ejemplo.com>"
SITE_URL = "https://ejemplo.com"
```

## 3. Crea la base de datos

```bash
npx wrangler login
npx wrangler d1 create mi-comunidad-db
```

En `[[d1_databases]]`, actualiza `database_name` y `database_id` con los valores que recibiste. Conserva `binding = "DB"` y aplica las migraciones.

```bash
npx wrangler d1 migrations apply mi-comunidad-db --remote
```

## 4. Protege el panel de administración

```bash
npx wrangler secret put ADMIN_USER
npx wrangler secret put ADMIN_PASS
```

Para activar los correos, configura también `npx wrangler secret put RESEND_API_KEY`.

## 5. Publica en Cloudflare

```bash
npx wrangler deploy
```

El código se distribuye bajo la licencia MIT. El manifiesto y el protocolo se distribuyen bajo [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).
