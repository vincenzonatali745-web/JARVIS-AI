# JARVIS-AI

const ALLOWED_ORIGINS = [
  "https://vincenzonatali745-web.github.io",
  "https://enchanting-moonbeam-7cf366.netlify.app"
];

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";
    const allowed = ALLOWED_ORIGINS.includes(origin);

    const headers = {
      "Content-Type": "application/json",
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
      "Vary": "Origin"
    };

    if (allowed) {
      headers["Access-Control-Allow-Origin"] = origin;
    }

    if (request.method === "OPTIONS") {
      if (!allowed) {
        return new Response(null, { status: 403 });
      }
      return new Response(null, { status: 204, headers });
    }

    if (request.method === "GET") {
      return new Response(
        JSON.stringify({ status: "JARVIS server online" }),
        { headers: { "Content-Type": "application/json" } }
      );
    }

    if (request.method !== "POST" || !allowed) {
      return new Response(
        JSON.stringify({ error: "Accesso non consentito" }),
        { status: 403, headers }
      );
    }

    if (!env.GEMINI_API_KEY) {
      return new Response(
        JSON.stringify({ error: "Chiave Gemini non configurata" }),
        { status: 500, headers }
      );
    }

    try {
      const body = await request.json();
      const message = String(body.message || "").trim();

      if (!message || message.length > 5000) {
        return new Response(
          JSON.stringify({ error: "Messaggio vuoto o troppo lungo" }),
          { status: 400, headers }
        );
      }

      const payload = {
        model: "gemini-3.8-flash",
        input: message
      };

      if (body.previousInteractionId) {
        payload.previous_interaction_id =
          body.previousInteractionId;
      }

      const result = await fetch(
        "https://generativelanguage.googleapis.com/v1beta/interactions",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": env.GEMINI_API_KEY
          },
          body: JSON.stringify(payload)
        }
      );

      const data = await result.json();

      if (!result.ok) {
        return new Response(
          JSON.stringify({
            error: data.error?.message || "Errore Gemini"
          }),
          { status: 502, headers }
        );
      }

      const reply = (data.steps || [])
        .filter(step => step.type === "model_output")
        .flatMap(step => step.content || [])
        .filter(item => item.type === "text")
        .map(item => item.text)
        .join("\n");

      return new Response(
        JSON.stringify({
          reply: reply || "Non ho ricevuto una risposta testuale.",
          interactionId: data.id
        }),
        { headers }
      );

    } catch (error) {
      return new Response(
        JSON.stringify({ error: "Errore durante la richiesta" }),
        { status: 500, headers }
      );
    }
  }
};
