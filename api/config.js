// يعطي المتصفح الإعدادات العامة فقط (رابط Supabase والمفتاح العام ومفتاح الإشعارات العام). لا أسرار هنا
const { getVapid } = require("./_vapid");
module.exports = async (req, res) => {
  const url = process.env.SUPABASE_URL, anon = process.env.SUPABASE_ANON_KEY;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "public, max-age=300");
  if (!url || !anon) { res.statusCode = 503; return res.end(JSON.stringify({ error: "not_configured" })); }
  let vapidPublic = null;
  try { if (process.env.SUPABASE_SERVICE_KEY) vapidPublic = (await getVapid()).pub || null; } catch (e) { vapidPublic = null; }
  res.end(JSON.stringify({ url, anonKey: anon, vapidPublic }));
};
