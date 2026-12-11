export const MODELS = ["gemini-flash-latest", "gemini-flash-lite-latest", "gemini-2.5-flash", "gemini-2.0-flash"];
export const clip = (s, n) => String(s ?? "").slice(0, n);
export const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });

export async function ask(key, payload) {
  const errors = [];
  for (const model of MODELS) {
    for (const withThinking of [true, false]) {
      const p = JSON.parse(payload);
      if (!withThinking) delete p.generationConfig.thinkingConfig;
      const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 150000);
      try {
        const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
          method: "POST", headers: { "content-type": "application/json", "x-goog-api-key": key }, body: JSON.stringify(p), signal: ctl.signal,
        });
        const txt = await r.text();
        if (!r.ok) {
          errors.push(`${model}${withThinking ? "" : " (no-think)"}: ${r.status} ${txt.slice(0, 200)}`);
          if (r.status === 400 && withThinking) continue; // retry same model without thinkingConfig
          break; // next model
        }
        const j = JSON.parse(txt);
        const out = (j.candidates?.[0]?.content?.parts || []).filter(x => !x.thought).map(x => x.text || "").join("");
        if (!out) { errors.push(`${model}: empty (${j.candidates?.[0]?.finishReason || j.promptFeedback?.blockReason || "?"})`); break; }
        return { model, text: out };
      } catch (e) {
        errors.push(`${model}: ${e.name === "AbortError" ? "timeout" : e.message}`); break;
      } finally { clearTimeout(t); }
    }
  }
  return { errors };
}

