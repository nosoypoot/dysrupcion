# Protección de formularios con Turnstile

El registro, las propuestas de iniciativas y los formularios de eventos usan Cloudflare Turnstile. En Vercel, las propuestas de eventos se hacen en Luma y usan su propio flujo. El widget se muestra en los formularios locales que siguen disponibles.

## Configuración

1. Crea un widget **Managed** en Cloudflare → Turnstile.
2. Autoriza los hostnames que sirven el formulario, incluyendo `dysrupcion.com`, `www.dysrupcion.com` y el hostname exacto de la rama de Vercel. No incluyas `https://`, rutas ni un permiso general para todos los sitios de Vercel.
3. En Vercel configura `TURNSTILE_SITE_KEY` y `TURNSTILE_SECRET_KEY` en Preview y Production. La primera es pública y la segunda es privada.
4. Vuelve a desplegar después de guardar las variables.

Para Cloudflare Workers, añade `TURNSTILE_SITE_KEY` a las variables del Worker y configura el secreto con `npx wrangler secret put TURNSTILE_SECRET_KEY`. Es necesario configurar ambos entornos por separado antes de publicar cada plataforma.

El endpoint `/api/captcha` devuelve solo la site key. `/api/review` incluye `captcha.configured` para comprobar el formato mínimo de configuración. Ese indicador no verifica las credenciales con Cloudflare.

## Comportamiento

El servidor verifica el token con Siteverify antes de ejecutar el manejador del formulario. Comprueba el resultado, la acción correspondiente y el hostname del request. Un token de registro no autoriza una propuesta de iniciativa. Los tokens no se guardan en Supabase ni en D1.

Si faltan claves o falla el servicio, se rechaza el envío. El navegador conserva las respuestas y renueva el widget después de cada intento. La protección reduce el spam automatizado y no garantiza que todas las solicitudes sean legítimas.

## Verificación

- Comprobar que el widget carga en los dominios autorizados y permite enviar una solicitud de prueba.
- Confirmar la fila guardada en Supabase.
- Enviar un request sin token y comprobar que se rechaza sin crear filas.
- Verificar que un fallo conserva las respuestas del formulario y permite obtener otro token.

Las pruebas automatizadas verifican tokens rechazados, expirados o reutilizados, discrepancias de acción y hostname, errores del proveedor y el orden de verificación antes de escribir en la base de datos. La verificación con el widget real requiere las claves del proyecto y un hostname autorizado.

Documentación oficial de [Turnstile](https://developers.cloudflare.com/turnstile/get-started/) y [validación en el servidor](https://developers.cloudflare.com/turnstile/get-started/server-side-validation/).
