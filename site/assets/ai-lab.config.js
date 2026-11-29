/*
  Laboratorio de IA · configuración PÚBLICA del widget (atoperez.dev)

  Este archivo se publica tal cual en la web: NUNCA pongas aquí claves de API
  (Anthropic, Google, OpenAI) ni la clave secreta (secret key) de Turnstile.
  Esas claves viven solo como secretos del Worker de Cloudflare.

  Qué pegar después de desplegar el Worker:

  1. endpoint
     URL pública del Worker, sin barra final. La muestra «npx wrangler deploy» al terminar.
     Ejemplo: "https://atoperez-ai-lab.<cuenta>.workers.dev"
     Para probar en local con «npx wrangler dev»: "http://127.0.0.1:8787"

  2. turnstileSiteKey
     Clave de sitio (site key) de Cloudflare Turnstile. Es pública: se ve en el navegador.
     Panel de Cloudflare > Turnstile > tu widget. Los nombres de host del widget de
     producción son solo los públicos: atoperez.dev y darkatov.github.io.
     La clave secreta de ese mismo widget va como secreto del Worker, no aquí.
     Para probar en local usa la site key de PRUEBA de Turnstile (1x00000000000000000000AA)
     con ALLOW_LOCAL_CAPTCHA="1" en ai-lab/.dev.vars, nunca el widget de producción.

  Si endpoint queda vacío:
    - en localhost / 127.0.0.1 el widget funciona en modo demostración (respuestas simuladas);
    - en la web publicada se muestra «El laboratorio está en configuración».
*/
window.AI_LAB_CONFIG = {
  endpoint: "https://atoperez-ai-lab.atoperez-ai-lab.workers.dev",
  turnstileSiteKey: "0x4AAAAAAGYWwHxuDjmObejF"
};
