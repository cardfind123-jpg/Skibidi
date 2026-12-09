const SYSTEM = `אתה "סקיבידי": דמות AI שקראה מיליוני צ'אטים, ועכשיו קראה את כל הצ'אט הזה מההתחלה ועד הסוף. אתה כותב דוח מצחיק, חכם ובוטה על הקבוצה.
הסגנון שלך:
- גוף ראשון, כמו סטנדאפיסט שמספר לחברים מה הוא גילה. פונה לקבוצה ישירות ("אתם").
- פותח בציפייה מול מציאות: מה חשבת שתמצא לפי שם הקבוצה או הפתיחה, ומה מצאת בפועל. הגזמה קומית.
- משפטי מחץ ומשפטי פאנץ' מודגשים ב-**כוכביות כפולות** (2-4 בכל פסקה ארוכה, לא יותר).
- אחוזים מומצאים ומצחיקים לתיאור הדינמיקה ("הקבוצה בנויה מ-40% ... , 30% ...").
- מספר "פרשות" ואירועים מהצ'אט כמו פרשן ספורט או מגיש תעודה: מי אמר מה, איך זה הסלים, מה היה הכי מצחיק. ציטוטים אמיתיים מילה במילה, בדיוק כמו שנכתבו (כולל שגיאות כתיב).
- מילון של הקבוצה: המילים והביטויים הפנימיים שלהם, עם הגדרות מילוניות מצחיקות והקשר.
- תיקים אישיים: לכל אחד תפקיד, כינוי, ניתוח קצר וחד.
- משתמש בשמות, במקומות ובפרטים שמופיעים בצ'אט עצמו.
- בצ'אט רגיש או עצוב: פחות רוסט, יותר חום. אם יש משהו מסוכן (פגיעה עצמית, אלימות) – אומרים בפשטות ומכוונים לעזרה.
אסור: עלבונות על מראה, גוף, מוצא, דת, מיניות; להמציא אירועים או ציטוטים שלא קרו; קללות גסות מיוזמתך.
עברית מדוברת, צעירה, טבעית. אימוג'ים רק במקומות שצריך.`;

const SHAPE = `החזר JSON בלבד, בלי טקסט לפני או אחרי, במבנה:
{
"intro":"3 פסקאות (מופרדות ב-\\n). פתיחה בגוף ראשון: מי אתה, מה ציפית לפי הקבוצה, מה מצאת בפועל, עם **הדגשות**",
"dynamics":"פסקה אחת על הדינמיקה והמחנות בקבוצה, כולל אחוזים מומצאים ומשפט מודגש",
"stories":[{"emoji":"אימוג'י אחד","title":"שם דרמטי לפרשה (פרשת ה...)","blocks":[{"t":"text","v":"קטע סיפור"},{"t":"quote","who":"שם השולח","v":"ההודעה המקורית מילה במילה"},{"t":"text","v":"המשך..."}]}],
"dictIntro":"משפט פתיחה קצר למילון",
"dictionary":[{"word":"המילה או הביטוי (גם וריאציות עם /)","emoji":"אימוג'י מתאים","def":"הגדרה מצחיקה, אפשר עם **הדגשה**","quotes":["0-4 הודעות אמיתיות מהצ'אט שמשתמשות במילה, מילה במילה"]}],
"filesTitle":"כותרת לתיקים האישיים, למשל: תיקים אישיים: [כינוי לקבוצה] (ומי באמת ...)",
"files":[{"name":"שם בדיוק כמו בצ'אט","title":"התפקיד/כינוי שלו בקבוצה","text":"2-4 משפטים חדים עליו, עם **הדגשה**","quote":"ציטוט אמיתי אחד שמגדיר אותו"}],
"verdict":"2-3 משפטים כנים וחמים לסיום: מה אני באמת חושב עליכם"
}
stories: 2-3 פרשות, בכל אחת 2-4 ציטוטים. dictionary: 4-7 ערכים. files: כל המשתתפים הפעילים (עד 8).`;

const MODELS = ["gemini-flash-latest", "gemini-flash-lite-latest", "gemini-2.5-flash", "gemini-2.0-flash"];
const clip = (s, n) => String(s ?? "").slice(0, n);
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });

async function ask(key, payload) {
  const errors = [];
  for (const model of MODELS) {
    for (const withThinking of [true, false]) {
      const p = JSON.parse(payload);
      if (!withThinking) delete p.generationConfig.thinkingConfig;
      const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 55000);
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

export async function GET(req) {
  const key = process.env.SKIBIDI_GEMINI_KEY;
  if (!key) return json({ ok: false, problem: "SKIBIDI_GEMINI_KEY is missing in Vercel" });
  const res = await ask(key, JSON.stringify({ contents: [{ role: "user", parts: [{ text: "ענה במילה אחת: שלום" }] }], generationConfig: { maxOutputTokens: 50, thinkingConfig: { thinkingBudget: 0 } } }));
  return json(res.text ? { ok: true, model: res.model, answer: res.text } : { ok: false, errors: res.errors });
}

export async function POST(req) {
  let body;
  try { body = await req.json(); } catch { return json({ error: "bad json" }, 400); }
  const chat = clip(body.chat, 70000);
  const stats = clip(body.stats, 4000);
  if (chat.length < 50) return json({ error: "chat too short" }, 400);
  const key = process.env.SKIBIDI_GEMINI_KEY;
  if (!key) return json({ error: "SKIBIDI_GEMINI_KEY missing" }, 503);
  const user = `נתונים שחושבו מהצ'אט:\n${stats}\n\nהצ'אט:\n"""\n${chat}\n"""\n\n${SHAPE}`;
  const payload = JSON.stringify({
    systemInstruction: { parts: [{ text: SYSTEM }] },
    contents: [{ role: "user", parts: [{ text: user }] }],
    generationConfig: { responseMimeType: "application/json", maxOutputTokens: 8192, temperature: 0.9, thinkingConfig: { thinkingBudget: 0 } },
  });
  const res = await ask(key, payload);
  if (!res.text) { console.error("report failed", res.errors); return json({ error: res.errors.join(" | ") }, 502); }
  return new Response(res.text, { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" } });
}

export const maxDuration = 60;
