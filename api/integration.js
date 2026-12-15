// طبقة التكامل: المنصة (تَساق) تبلّغ البيجر بطلب موقّع إذا انقفل أو انفتح نظام البيجر لمنشأة.
const { call, readBody, send } = require("./_sb");
const { linkVerify } = require("./_link");
const UUID = /^[0-9a-f-]{36}$/i;
module.exports = async (req, res) => {
  if (req.method !== "POST") return send(res, 405, { error: "method" });
  const b = await readBody(req);
  if (!b || !linkVerify(req, b)) return send(res, 403, { error: "forbidden" });
  try {
    if (b.action === "setOrg") {
      if (!UUID.test(b.tasaq_org_id || "")) return send(res, 400, { error: "bad org" });
      const r = await call("PATCH", "/rest/v1/orgs?tasaq_org_id=eq." + b.tasaq_org_id, { enabled: !!b.enabled });
      if (!r || !r.length) return send(res, 404, { error: "not_linked" });
      return send(res, 200, { ok: true });
    }
    return send(res, 400, { error: "bad action" });
  } catch (e) { return send(res, 500, { error: "server" }); }
};
