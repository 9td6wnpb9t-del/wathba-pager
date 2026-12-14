// يرسل تنبيه "طلبك جاهز" لجوال العميل. يستدعيه الموظف بعد ضغط «جاهز» أو «نادِه»
const { call, userFromReq, readBody, send } = require("./_sb");
const wp = require("./_webpush");
const ok = v => typeof v === "string" && /^[0-9a-f-]{36}$/i.test(v);

module.exports = async (req, res) => {
  if (req.method !== "POST") return send(res, 405, { error: "method" });
  try {
    const user = await userFromReq(req);
    if (!user) return send(res, 401, { error: "auth" });
    const { order_id } = await readBody(req);
    if (!ok(order_id)) return send(res, 400, { error: "bad_order" });
    const [o] = await call("GET", "/rest/v1/orders?id=eq." + order_id + "&select=id,org_id,number,name,token,status,orgs(name,alert_title,alert_body)");
    if (!o) return send(res, 404, { error: "not_found" });
    const mem = await call("GET", "/rest/v1/members?org_id=eq." + o.org_id + "&user_id=eq." + user.id + "&select=role");
    if (!mem.length) return send(res, 403, { error: "forbidden" });
    if (o.status !== "ready") return send(res, 409, { error: "not_ready" });
    const env = { pub: process.env.VAPID_PUBLIC, priv: process.env.VAPID_PRIVATE, subject: process.env.VAPID_SUBJECT || "mailto:admin@example.com" };
    if (!env.pub || !env.priv) return send(res, 200, { sent: 0, reason: "push_not_configured" });
    const subs = await call("GET", "/rest/v1/push_subs?order_id=eq." + o.id + "&select=id,endpoint,p256dh,auth");
    const label = o.number || o.name;
    const venue = (o.orgs && o.orgs.name) || "";
    const fill = s => String(s).replace(/\{number\}/g, label).replace(/\{venue\}/g, venue);
    const msg = {
      title: fill((o.orgs && o.orgs.alert_title) || "طلبك جاهز!"),
      body: fill((o.orgs && o.orgs.alert_body) || "طلب رقم {number} جاهز، تفضّل استلمه من الكاونتر"),
      token: o.token, url: "/o/" + o.token
    };
    let sent = 0;
    await Promise.all(subs.map(async s => {
      try {
        const r = await wp.send(s, msg, env);
        if (r.ok) sent++;
        else if (r.gone) await call("DELETE", "/rest/v1/push_subs?id=eq." + s.id);
      } catch (e) { /* اشتراك تالف: نتجاهله */ }
    }));
    return send(res, 200, { sent, subs: subs.length });
  } catch (e) {
    return send(res, 500, { error: "server" });
  }
};
