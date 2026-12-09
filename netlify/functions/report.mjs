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

const MODELS = ["gemini-flash-latest", "gemini-flash-lite-latest"];
const clip = (s, n) => String(s ?? "").slice(0, n);

export default async (req) => {
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405 });
  let body;
  try { body = await req.json(); } catch { return Response.json({ error: "bad json" }, { status: 400 }); }
  const chat = clip(body.chat, 70000);
  const stats = clip(body.stats, 4000);
  if (chat.length < 50) return Response.json({ error: "chat too short" }, { status: 400 });
  const key = process.env.SKIBIDI_GEMINI_KEY;
  if (!key) return Response.json({ error: "ai not active" }, { status: 503 });

  const user = `נתונים שחושבו מהצ'אט:\n${stats}\n\nהצ'אט:\n"""\n${chat}\n"""\n\n${SHAPE}`;
  const payload = JSON.stringify({
    systemInstruction: { parts: [{ text: SYSTEM }] },
    contents: [{ role: "user", parts: [{ text: user }] }],
    generationConfig: { responseMimeType: "application/json", maxOutputTokens: 8192, temperature: 0.9, thinkingConfig: { thinkingBudget: 0 } },
  });

  const open = async (model) => {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:streamGenerateContent?alt=sse`, {
      method: "POST", headers: { "content-type": "application/json", "x-goog-api-key": key }, body: payload,
    });
    if (!r.ok || !r.body) { const e = new Error("gemini " + r.status); e.status = r.status; throw e; }
    return r;
  };

  const enc = new TextEncoder(), dec = new TextDecoder();
  const stream = new ReadableStream({
    async start(ctrl) {
      try {
        let r;
        try { r = await open(MODELS[0]); }
        catch (e) { if ([400, 404, 429, 500, 503].includes(e.status)) r = await open(MODELS[1]); else throw e; }
        const rd = r.body.getReader(); let buf = "";
        for (;;) {
          const { done, value } = await rd.read(); if (done) break;
          buf += dec.decode(value, { stream: true });
          let i;
          while ((i = buf.indexOf("\n")) >= 0) {
            const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
            if (!line.startsWith("data:")) continue;
            try {
              const j = JSON.parse(line.slice(5));
              const t = (j.candidates?.[0]?.content?.parts || []).map(p => p.thought ? "" : (p.text || "")).join("");
              if (t) ctrl.enqueue(enc.encode(t));
            } catch {}
          }
        }
      } catch (e) {
        console.error("report failed", e?.status || "", e?.message || e);
        ctrl.enqueue(enc.encode("\n__ERROR__"));
      }
      ctrl.close();
    },
  });
  return new Response(stream, { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" } });
};

export const config = {
  path: "/api/report",
  method: "POST",
  rateLimit: { windowLimit: 4, windowSize: 60, aggregateBy: ["ip", "domain"] },
};
