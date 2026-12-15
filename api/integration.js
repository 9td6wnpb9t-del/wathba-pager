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
    /* لوحة المنصة: كل محلات البيجر (المربوطة والقديمة) مع أرقام بسيطة */
    if (b.action === "listOrgs") {
      const orgs = await call("GET", "/rest/v1/orgs?select=id,name,enabled,tasaq_org_id,created_at&order=created_at");
      const br = await call("GET", "/rest/v1/branches?select=org_id");
      const mem = await call("GET", "/rest/v1/members?select=org_id");
      const cnt = (rows, id) => (rows || []).filter(x => x.org_id === id).length;
      const since = new Date(Date.now() - 30 * 864e5).toISOString();
      const ord = await call("GET", "/rest/v1/orders?select=org_id&created_at=gt." + encodeURIComponent(since));
      return send(res, 200, { orgs: (orgs || []).map(o => ({ ...o, branches: cnt(br, o.id), members: cnt(mem, o.id), orders30: cnt(ord, o.id) })) });
    }
    if (b.action === "setOrgById") {
      if (!UUID.test(b.id || "")) return send(res, 400, { error: "bad id" });
      const r = await call("PATCH", "/rest/v1/orgs?id=eq." + b.id, { enabled: !!b.enabled });
      return send(res, r && r.length ? 200 : 404, r && r.length ? { ok: true } : { error: "not_found" });
    }
    /* حذف نهائي: المحل وكل بياناته، وحسابات موظفيه اللي ما لهم محل ثاني */
    if (b.action === "deleteOrg") {
      const q = UUID.test(b.id || "") ? "id=eq." + b.id : UUID.test(b.tasaq_org_id || "") ? "tasaq_org_id=eq." + b.tasaq_org_id : null;
      if (!q) return send(res, 400, { error: "bad id" });
      const o = await call("GET", "/rest/v1/orgs?" + q + "&select=id,name"); if (!o || !o[0]) return send(res, 404, { error: "not_found" });
      if (b.confirmName != null && String(b.confirmName).trim() !== o[0].name.trim()) return send(res, 400, { error: "name_mismatch" });
      const users = [...new Set(((await call("GET", "/rest/v1/members?org_id=eq." + o[0].id + "&select=user_id")) || []).map(m => m.user_id))];
      const counts = await call("POST", "/rest/v1/rpc/platform_delete_org", { p_org: o[0].id });
      let removedUsers = 0;
      for (const u of users) {
        const left = await call("GET", "/rest/v1/members?user_id=eq." + u + "&select=org_id&limit=1");
        if (left && left.length) continue;
        try { await call("DELETE", "/auth/v1/admin/users/" + u); removedUsers++; } catch (e) {}
      }
      return send(res, 200, { ok: true, name: o[0].name, counts, removedUsers });
    }
    return send(res, 400, { error: "bad action" });
  } catch (e) { return send(res, 500, { error: "server" }); }
};
