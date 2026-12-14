// مفاتيح الإشعارات: من متغيرات Vercel إن وُجد الاثنين، وإلا تنشأ تلقائياً مرة وحدة وتنحفظ في قاعدة البيانات (جدول سري لا يقرأه إلا الخادم)
const crypto = require("crypto");
const { call } = require("./_sb");
let cache = null;
async function getVapid() {
  if (cache) return cache;
  const subject = process.env.VAPID_SUBJECT || "mailto:admin@tres.com.sa";
  if (process.env.VAPID_PUBLIC && process.env.VAPID_PRIVATE) return (cache = { pub: process.env.VAPID_PUBLIC, priv: process.env.VAPID_PRIVATE, subject });
  const rows = await call("GET", "/rest/v1/app_secrets?k=in.(vapid_public,vapid_private)&select=k,v");
  const m = Object.fromEntries((rows || []).map(r => [r.k, r.v]));
  if (m.vapid_public && m.vapid_private) return (cache = { pub: m.vapid_public, priv: m.vapid_private, subject });
  const e = crypto.createECDH("prime256v1"); e.generateKeys();
  const pub = e.getPublicKey().toString("base64url"), priv = e.getPrivateKey().toString("base64url");
  // ignore-duplicates: لو جهازين أنشأوا بنفس اللحظة نعتمد اللي انحفظ أول
  await call("POST", "/rest/v1/app_secrets?on_conflict=k", [{ k: "vapid_public", v: pub }, { k: "vapid_private", v: priv }]).catch(() => {});
  const again = await call("GET", "/rest/v1/app_secrets?k=in.(vapid_public,vapid_private)&select=k,v");
  const m2 = Object.fromEntries((again || []).map(r => [r.k, r.v]));
  return (cache = { pub: m2.vapid_public, priv: m2.vapid_private, subject });
}
module.exports = { getVapid };
