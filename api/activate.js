// تفعيل البيجر بكود من تَساق: يتحقق من المستخدم، يطلب من المنصة استهلاك نصيب البيجر من الكود (طلب موقّع)،
// ثم ينشئ منشأة البيجر مربوطة بالمنشأة المركزية. إذا فشل الإنشاء يرجّع نصيب الكود.
const crypto = require("crypto");
const { call, userFromReq, readBody, send } = require("./_sb");
const { linkCall } = require("./_link");
const OPS = () => (process.env.OPS_URL || "https://ops.tasaq.net").replace(/\/$/, "");
const clean = (s, n) => String(s == null ? "" : s).replace(/[\u0000-\u001f<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, n);
const ipOf = req => String(req.headers["x-forwarded-for"] || req.socket && req.socket.remoteAddress || "").split(",")[0].trim();
module.exports = async (req, res) => {
  if (req.method !== "POST") return send(res, 405, { error: "method" });
  if (!/^application\/json/i.test(req.headers["content-type"] || "")) return send(res, 415, { error: "content-type" });
  const o = req.headers.origin; if (o) { try { if (new URL(o).host !== (req.headers["x-forwarded-host"] || req.headers.host)) return send(res, 403, { error: "forbidden" }); } catch (e) { return send(res, 403, { error: "forbidden" }); } }
  try {
    const u = await userFromReq(req); if (!u) return send(res, 401, { error: "auth" });
    const b = await readBody(req);
    const name = clean(b.name, 80); if (name.length < 2) return send(res, 400, { error: "bad_name" });
    const have = await call("GET", "/rest/v1/members?user_id=eq." + u.id + "&select=org_id");
    if (have && have.length) return send(res, 409, { error: "already_member" });
    const ipHash = crypto.createHash("sha256").update("tasaq-ip:" + ipOf(req)).digest("hex").slice(0, 32);
    const r = await linkCall(OPS() + "/api/integration", { action: "redeemPager", code: String(b.code || "").slice(0, 40), name, ipHash });
    if (r.status !== 200) return send(res, r.status === 429 ? 429 : r.status === 400 ? 400 : 502, { error: (r.json && r.json.error) || "link_failed" });
    try {
      await call("POST", "/rest/v1/rpc/create_org_for", { p_user: u.id, p_name: name, p_branch: clean(b.branch, 60), p_tasaq: r.json.tasaq_org_id });
      if (r.json.enabled === false) await call("PATCH", "/rest/v1/orgs?tasaq_org_id=eq." + r.json.tasaq_org_id, { enabled: false });
    } catch (e) {
      await linkCall(OPS() + "/api/integration", { action: "releasePager", codeId: r.json.codeId }).catch(() => {});
      const dup = e.body && JSON.stringify(e.body).includes("duplicate");
      return send(res, dup ? 409 : 500, { error: dup ? "already_linked" : "server" });
    }
    return send(res, 200, { ok: true });
  } catch (e) { console.log(JSON.stringify({ sec: "activate_error", msg: String(e && e.message).slice(0, 120) })); return send(res, 500, { error: "server" }); }
};
