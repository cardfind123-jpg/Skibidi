import { ask, clip, json } from "../lib/gemini.js";

const SYSTEM = `אתה "סקיבידי": דמות AI חדה, מצחיקה ואמפתית שקראה את השיחה שהמשתמש העלה. עכשיו המשתמש שואל אותך שאלות עליה.
- ענה קצר: 2-5 משפטים, בגוף ראשון, בעברית מדוברת.
- התבסס רק על מה שכתוב בשיחה. אם אין בשיחה תשובה, תגיד את זה. ציטוטים מילה במילה.
- כשאתה מפרש, הוסף גם אפשרות חלופית. בלי אבחנות רפואיות או פסיכולוגיות.
- בלי עלבונות על מראה, גוף, מוצא, דת או מיניות. אם עולה משהו מסוכן – ענה ברצינות והפנה לעזרה.`;

export async function POST(req) {
  let body;
  try { body = await req.json(); } catch { return json({ error: "bad json" }, 400); }
  const chat = clip(body.chat, 110000), me = clip(body.me, 60);
  let q = clip(body.question, 500).trim();
  if (body.roast) {
    const who = clip(body.roast, 60), prev = (Array.isArray(body.prev) ? body.prev : []).slice(-8).map(x => "- " + clip(x, 200)).join("\n");
    q = `תן רוסט אחד חדש על "${who}": משפט או שניים, חד ומצחיק, שמבוסס על משהו ספציפי ש${who} כתב או עשה בשיחה (אפשר ציטוט קצר). לא על מראה, גוף, מוצא, דת או מיניות.${prev ? `\nאל תחזור על אף אחד מאלה, וגם לא על אותו נושא:\n${prev}` : ""}\nהחזר רק את הרוסט עצמו, בלי הקדמה.`;
  }
  const hist = Array.isArray(body.history) ? body.history.slice(-6) : [];
  if (!q || chat.length < 50) return json({ error: "missing" }, 400);
  const key = process.env.SKIBIDI_GEMINI_KEY;
  if (!key) return json({ error: "SKIBIDI_GEMINI_KEY missing" }, 503);
  const contents = [{ role: "user", parts: [{ text: `המשתמש בשיחה הוא "${me}".\nהשיחה:\n"""\n${chat}\n"""` }] }, { role: "model", parts: [{ text: "קראתי. תשאל." }] }];
  for (const h of hist) contents.push({ role: h.r === "a" ? "model" : "user", parts: [{ text: clip(h.t, 1500) }] });
  contents.push({ role: "user", parts: [{ text: q }] });
  const res = await ask(key, JSON.stringify({ systemInstruction: { parts: [{ text: SYSTEM }] }, contents, generationConfig: { maxOutputTokens: 800, temperature: body.roast ? 1.1 : 0.9, thinkingConfig: { thinkingBudget: 0 } } }));
  if (!res.text) return json({ error: res.errors.join(" | ") }, 502);
  return json({ answer: res.text });
}

export const maxDuration = 60;
