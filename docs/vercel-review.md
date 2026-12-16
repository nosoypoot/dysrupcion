# Revisión en Vercel, producción en Cloudflare

Vercel sirve una copia de revisión del sitio con **registro real en Supabase**.
Los demás formularios y contenidos de revisión usan datos de ejemplo. Cloudflare
Workers + D1 conserva su implementación y ambos usan el frontend en `public/`.
Consulta la [configuración de registro](supabase-registration.md) antes de recibir solicitudes.

## Probar antes de subir

```bash
npm ci
npm run typecheck
npm test
npm run preview:review
```

Abre `http://127.0.0.1:8788`. Este servidor local usa el mismo resultado estático y
la misma función de revisión que Vercel. No reproduce el runtime ni el CDN de Vercel.

## Configuración de Vercel

Importa el fork [`crismxiex/dysrupcion`](https://github.com/crismxiex/dysrupcion)
en un proyecto **separado**, por ejemplo
`dysrupcion-review`, con estos ajustes (declarados en `vercel.json`):

| Ajuste | Valor |
| --- | --- |
| Framework preset | Other |
| Root directory | Raíz del repositorio |
| Build command | `npm run build:review` |
| Output directory | `dist/review` |

No configures credenciales de Cloudflare, D1, Resend ni administración. Para el
registro configura `SUPABASE_URL`, `SUPABASE_SECRET_KEY` y la tabla indicada en la
[guía de Supabase](supabase-registration.md). Sin configuración el registro falla
con 503; no confirma solicitudes simuladas. Las demás rutas siguen simuladas y
ninguna conecta con el Worker de producción.

La CLI puede subir los cambios locales sin hacer push al repositorio:

```bash
npx vercel login
npx vercel deploy --target=preview
```

Selecciona el proyecto de revisión, no un proyecto de producción existente.
**La primera implementación de un proyecto nuevo se clasifica como Production en
Vercel, incluso con `--target=preview`.** El registro guarda en Supabase si está
configurado, sin afectar Cloudflare. Si el requisito es no crear
ninguna implementación con la etiqueta Production, conserva la revisión local.

Para implementaciones posteriores, usa una rama de revisión o `--target=preview`.
No conectes el dominio de la comunidad al proyecto de revisión. Si necesitas
restringir quién puede abrir el enlace, configura Deployment Protection en Vercel;
`noindex` por sí solo no restringe el acceso.

## Qué pueden revisar

- Landing, navegación, temas y adaptación a móvil.
- Agenda e historial del [calendario público de Luma](https://luma.com/dysrupcion).
  La función lee la suscripción iCal sin credenciales y solicita 15 minutos de caché.
  Las propuestas se envían desde el calendario de Luma.
- Iniciativas, directorio y métricas con datos de ejemplo.
- Registro real en Supabase, con la misma validación de campos que Cloudflare.
- Formulario de iniciativas con confirmación simulada.

Usa datos de prueba durante la verificación. El registro guarda solicitudes con
estado pendiente y evita correos duplicados. Los demás formularios solo validan:
no guardan ni publican contenidos. No se envían correos desde Vercel.
El panel de administración se excluye y la extracción de enlaces externos está
desactivada.

Los formularios simulados llevan un aviso local. Se añaden `robots.txt`, meta
`noindex` y la cabecera `X-Robots-Tag`. El build escribe sólo en `dist/review` y no
modifica los HTML originales ni `wrangler.toml`.

## Después de aprobar la revisión

El despliegue real sigue usando `npm run deploy`, que ejecuta `wrangler deploy`.
Esa operación publica en Cloudflare y se ejecuta sólo cuando se autorice el lanzamiento.
Cloudflare sirve `public/`, sin los avisos ni los datos simulados de Vercel, y usa
las rutas de `src/index.ts` con D1. Su panel no muestra solicitudes de Supabase.
La validación de registro se comparte en
`src/lib/registration.ts` para evitar diferencias entre ambas plataformas.

Antes del lanzamiento, verifica las migraciones y el registro en un entorno de
Cloudflare de pruebas, configura los secretos necesarios y reemplaza los eventos
de ejemplo de `src/lib/mock-data.ts` por encuentros confirmados.

Referencias: [funciones Node.js](https://vercel.com/docs/functions/runtimes/node-js),
[configuración de Vercel](https://vercel.com/docs/project-configuration/vercel-json),
[primera implementación](https://vercel.com/docs/deployments/environments#first-deployment).
