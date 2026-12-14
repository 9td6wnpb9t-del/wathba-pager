// أدوات مشتركة للدوال (ملف يبدأ بـ _ فلا يُنشر كمسار)
const URL_ = () => (process.env.SUPABASE_URL || "").replace(/\/$/, "");
async function call(method, path, body, key) {
  const k = key || process.env.SUPABASE_SERVICE_KEY;
  const r = await fetch(URL_() + path, {
    method,
    headers: { apikey: k, Authorization: "Bearer " + k, "Content-Type": "application/json", Prefer: "return=representation" },
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  const t = await r.text(); let j = null; try { j = t ? JSON.parse(t) : null; } catch (e) { j = t; }
  if (!r.ok) { const e = new Error("supabase_" + r.status); e.status = r.status; e.body = j; throw e; }
  return j;
}
// يتحقق من توكن المستخدم ويعيد معرّفه
async function userFromReq(req) {
  const h = req.headers.authorization || "";
  const tok = h.startsWith("Bearer ") ? h.slice(7) : "";
  if (!tok) return null;
  const r = await fetch(URL_() + "/auth/v1/user", { headers: { apikey: process.env.SUPABASE_ANON_KEY || process.env.SUPABASE_SERVICE_KEY, Authorization: "Bearer " + tok } });
  if (!r.ok) return null;
  const u = await r.json(); return u && u.id ? u : null;
}
function readBody(req) {
  if (req.body && typeof req.body === "object") return Promise.resolve(req.body);
  return new Promise(res => { let d = ""; req.on("data", c => { d += c; if (d.length > 1e5) req.destroy(); }); req.on("end", () => { try { res(JSON.parse(d || "{}")); } catch (e) { res({}); } }); });
}
function send(res, code, obj) { res.statusCode = code; res.setHeader("Content-Type", "application/json; charset=utf-8"); res.setHeader("Cache-Control", "no-store"); res.end(JSON.stringify(obj)); }
module.exports = { call, userFromReq, readBody, send };
