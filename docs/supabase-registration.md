# Registro con Supabase en Vercel

El registro de Vercel guarda solicitudes reales en Supabase. Los demás formularios
y datos de revisión siguen simulados. No se envían correos ni se publica a nadie
automáticamente en el directorio. Cloudflare conserva su implementación con D1.
Este cambio no despliega ni migra Cloudflare.

## Configuración

1. Abre el proyecto `laisgevecvjfmnvjklru` en Supabase y entra a **SQL Editor**.
2. Revisa y ejecuta [`supabase/registration.sql`](../supabase/registration.sql).
   Crea `public.member_applications`, activa RLS y bloquea el acceso público.
   Solo el backend puede insertar. Si esa tabla ya existe, el script aborta sin
   modificar datos: revisa su esquema antes de adaptar la migración. No ejecutes
   las migraciones de D1 en Supabase.
3. En Vercel → Project → Settings → Environment Variables, configura:

   | Variable | Valor |
   | --- | --- |
   | `SUPABASE_URL` | `https://laisgevecvjfmnvjklru.supabase.co` |
   | `SUPABASE_SECRET_KEY` | La clave privada `sb_secret_…` de Supabase → Settings → API Keys |

   Selecciona el entorno del despliegue que vas a revisar. Una URL de Vercel puede
   usar el entorno **Production** aunque se utilice solo para revisión. La clave
   publicable `sb_publishable_…` y JWKS no se usan en este flujo. La clave privada
   debe permanecer en el servidor, fuera de Git y del navegador.
4. Crea un nuevo despliegue de esa rama en Vercel. Agregar variables no actualiza
   las funciones de un despliegue anterior. Usa una rama de revisión.

   Antes de recibir solicitudes, configura también [Turnstile](captcha.md) con
   `TURNSTILE_SITE_KEY` y `TURNSTILE_SECRET_KEY`. El registro requiere verificación
   de seguridad válida y rechaza los envíos si faltan esas variables.
5. Abre `/api/review`: `registration.configured: true` confirma que las variables
   tienen un formato válido; **no comprueba la tabla ni las credenciales**.
6. Envía una solicitud de prueba desde `/registro`. La confirmación aparece solo
   después de que Supabase responde que el registro se guardó. En Supabase →
   **Table Editor → member_applications**, verifica la fila con `status = pending`.
   Repetir el correo debe mostrar un aviso de solicitud existente, sin duplicar.

## Datos y aceptación

La solicitud almacena la versión del código de conducta `2026-12-16` y la fecha
de aceptación generada por la base de datos. Las nuevas solicitudes se guardan
con visibilidad pública desactivada, sin solicitar consentimiento para el directorio. Cuando
cambie el código de conducta, cambia también la versión en
`src/review/registration.ts` y la fecha visible en la página; conserva las
versiones anteriores en Git. Se registra la aceptación declarada; no se verifica
la identidad ni la titularidad del número de WhatsApp.

Si falta configuración, la tabla no existe o falla Supabase, el endpoint devuelve
un error y el formulario conserva las respuestas. No se muestra una confirmación
simulada. Las respuestas no incluyen datos personales ni diagnósticos internos.
Si el envío se interrumpe tras guardar, se puede reintentar con el mismo correo:
la restricción de unicidad evita una segunda solicitud.

El equipo revisa las solicitudes en Supabase Table Editor. No hay un panel de
moderación de Supabase, correos de confirmación ni invitaciones automáticas a
WhatsApp. El panel de Cloudflare no muestra las solicitudes de Supabase. La
aceptación de miembros existentes del grupo es un flujo pendiente, distinto de
esta solicitud de ingreso.

## Pruebas locales

```bash
npm run typecheck
npm test
npm run preview:review
```

Abre `http://127.0.0.1:8788`. Sin credenciales, el registro devuelve 503; las
demás rutas de revisión funcionan con datos de ejemplo. Para probar almacenamiento
real, copia `.env.example` a `.env.local` y añade la clave privada localmente.
El servidor local carga ese archivo al arrancar; está excluido de Git y Vercel.
Las pruebas automatizadas usan respuestas de Supabase simuladas y nunca guardan
datos en el proyecto real. El test de runtime carga la salida de TypeScript en
un proceso Node nuevo para comprobar el formato de módulos que utiliza Vercel.

Antes de llevar el registro de Supabase a Cloudflare, decide qué base será la
fuente de verdad, adapta las rutas de moderación y prueba el flujo completo en
un entorno de pruebas.

Referencias: [claves de Supabase](https://supabase.com/docs/guides/api/api-keys),
[API de datos](https://supabase.com/docs/guides/api),
[variables de Vercel](https://vercel.com/docs/environment-variables).
