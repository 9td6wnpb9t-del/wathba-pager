// عامل الخدمة في جوال العميل يبلّغ أن التنبيه وصل (delivered) حتى لو الصفحة مقفلة
const { call, readBody, send } = require("./_sb");
module.exports = async (req, res) => {
  if (req.method !== "POST") return send(res, 405, { error: "method" });
  try {
    const { token, state } = await readBody(req);
    if (typeof token !== "string" || !/^[A-Za-z0-9_-]{16,40}$/.test(token)) return send(res, 400, { error: "bad_token" });
    if (!["delivered", "seen", "coming"].includes(state)) return send(res, 400, { error: "bad_state" });
    await call("POST", "/rest/v1/rpc/ack", { p_token: token, p_state: state }, process.env.SUPABASE_ANON_KEY);
    return send(res, 200, { ok: true });
  } catch (e) { return send(res, 500, { error: "server" }); }
};
