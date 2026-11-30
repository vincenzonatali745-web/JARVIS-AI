const ALLOWED_ORIGINS = new Set([
  "https://vincenzonatali745-web.github.io",
  "https://enchanting-moonbeam-7cf366.netlify.app"
]);

function json(data, status, headers) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...headers, "Content-Type": "application/json; charset=utf-8" }
  });
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";
    const headers = {
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
      "Vary": "Origin"
    };

    if (ALLOWED_ORIGINS.has(origin)) {
      headers["Access-Control-Allow-Origin"] = origin;
    }

    if (request.method === "OPTIONS") {
      if (!ALLOWED_ORIGINS.has(origin)) {
        return new Response(null, { status: 403, headers });
      }
      return new Response(null, { status: 204, headers });
    }

    if (request.method === "GET") {
      return json({ status: "JARVIS Worker online" }, 200, headers);
    }

    if (request.method !== "POST" || !ALLOWED_ORIGINS.has(origin)) {
      return json({ error: "Accesso non consentito" }, 403, headers);
    }

    if (!env.GEMINI_API_KEY) {
      return json({ error: "Chiave Gemini non configurata nel Worker" }, 500, headers);
    }

    try {
      const body = await request.json();
      const message = typeof body.message === "string" ? body.message.trim() : "";

      if (!message) {
        return json({ error: "Scrivi un messaggio prima di inviare." }, 400, headers);
      }
      if (message.length > 5000) {
        return json({ error: "Messaggio troppo lungo (massimo 5.000 caratteri)." }, 400, headers);
      }

      const history = Array.isArray(body.history)
        ? body.history.slice(-10).filter(item =>
            item &&
            (item.role === "user" || item.role === "model") &&
            typeof item.text === "string" &&
            item.text.length <= 5000
          ).map(item => ({
            role: item.role,
            parts: [{ text: item.text }]
          }))
        : [];

      history.push({ role: "user", parts: [{ text: message }] });

      const googleResponse = await fetch(
        "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": env.GEMINI_API_KEY
          },
          body: JSON.stringify({
            systemInstruction: {
              parts: [{
                text: "Sei JARVIS, un assistente AI utile, preciso e cortese. Rispondi in italiano salvo richiesta diversa. Mantieni un tono elegante e naturale, con risposte chiare e concise. Non affermare di poter controllare dispositivi o svolgere azioni che non puoi realmente eseguire."
              }]
            },
            contents: history,
            generationConfig: { temperature: 0.7, maxOutputTokens: 800 }
          })
        }
      );

      const result = await googleResponse.json();

      if (!googleResponse.ok) {
        return json({
          error: result?.error?.message || "Gemini non è riuscito a rispondere. Riprova tra poco."
        }, 502, headers);
      }

      const reply = (result.candidates?.[0]?.content?.parts || [])
        .map(part => part.text || "")
        .join("")
        .trim();

      if (!reply) {
        return json({ error: "Gemini ha restituito una risposta vuota." }, 502, headers);
      }

      return json({ reply }, 200, headers);
    } catch (error) {
      return json({ error: "Errore durante la richiesta. Controlla la configurazione e riprova." }, 500, headers);
    }
  }
};
