// طبقة التكامل بين أنظمة تَساق (ملف يبدأ بـ _ فلا يُنشر كمسار).
// كل طلب بين نظامين موقّع بـ HMAC-SHA256 بسر مشترك (INTEGRATION_SECRET في المشروعين)، ومعه وقت، ويُرفض بعد ٥ دقائق.
const crypto = require("crypto");
const SECRET = () => process.env.INTEGRATION_SECRET || "";
const sign = (ts, raw) => crypto.createHmac("sha256", SECRET()).update(ts + "." + raw).digest("hex");
// يرسل طلب موقّع لنظام ثاني ويرجع { status, json }
async function linkCall(url, payload) {
  if (!SECRET()) { const e = new Error("integration_not_configured"); e.status = 503; throw e; }
  const raw = JSON.stringify(payload), ts = String(Math.floor(Date.now() / 1000));
  const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json", "x-tasaq-ts": ts, "x-tasaq-sig": sign(ts, raw) }, body: raw });
  const j = await r.json().catch(() => ({}));
  return { status: r.status, json: j };
}
// يتحقق من توقيع طلب وارد. body: الكائن بعد قراءته
function linkVerify(req, body) {
  if (!SECRET()) return false;
  const ts = String(req.headers["x-tasaq-ts"] || ""), sig = String(req.headers["x-tasaq-sig"] || "");
  if (!/^\d{9,11}$/.test(ts) || !/^[0-9a-f]{64}$/.test(sig)) return false;
  if (Math.abs(Date.now() / 1000 - Number(ts)) > 300) return false;
  const want = sign(ts, JSON.stringify(body));
  return crypto.timingSafeEqual(Buffer.from(want, "hex"), Buffer.from(sig, "hex"));
}
module.exports = { linkCall, linkVerify };
