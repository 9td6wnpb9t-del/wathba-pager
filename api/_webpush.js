// إرسال إشعارات Web Push بدون أي مكتبة خارجية (RFC 8291 تشفير aes128gcm + RFC 8292 VAPID)
const crypto = require("crypto");
const b64u = b => Buffer.from(b).toString("base64url");
const unb64u = s => Buffer.from(String(s), "base64url");

function hkdf(salt, ikm, info, len) { return Buffer.from(crypto.hkdfSync("sha256", ikm, salt, info, len)); }

// تشفير الرسالة للمشترك. الوسائط الاختيارية (ephemeral, salt) للاختبار فقط
function encrypt(sub, payload, opt) {
  const uaPub = unb64u(sub.p256dh), auth = unb64u(sub.auth);
  if (uaPub.length !== 65 || uaPub[0] !== 4 || auth.length !== 16) throw new Error("bad_subscription_keys");
  const ecdh = crypto.createECDH("prime256v1");
  if (opt && opt.asPrivate) ecdh.setPrivateKey(opt.asPrivate); else ecdh.generateKeys();
  const asPub = ecdh.getPublicKey(), shared = ecdh.computeSecret(uaPub);
  const salt = (opt && opt.salt) || crypto.randomBytes(16);
  const ikm = hkdf(auth, shared, Buffer.concat([Buffer.from("WebPush: info\0"), uaPub, asPub]), 32);
  const cek = hkdf(salt, ikm, Buffer.from("Content-Encoding: aes128gcm\0"), 16);
  const nonce = hkdf(salt, ikm, Buffer.from("Content-Encoding: nonce\0"), 12);
  const data = Buffer.concat([Buffer.from(payload), Buffer.from([2])]); // 0x02 = آخر سجل
  if (data.length > 3993) throw new Error("payload_too_large");
  const ci = crypto.createCipheriv("aes-128-gcm", cek, nonce);
  const enc = Buffer.concat([ci.update(data), ci.final(), ci.getAuthTag()]);
  const rs = Buffer.alloc(4); rs.writeUInt32BE(4096);
  return Buffer.concat([salt, rs, Buffer.from([65]), asPub, enc]);
}

// ترويسة VAPID: توقيع ES256 يثبت أن الخادم هو صاحب المفاتيح
function vapidHeader(endpoint, pub, priv, subject) {
  const pubB = unb64u(pub), x = b64u(pubB.subarray(1, 33)), y = b64u(pubB.subarray(33, 65));
  const key = crypto.createPrivateKey({ key: { kty: "EC", crv: "P-256", x, y, d: String(priv) }, format: "jwk" });
  const head = b64u(JSON.stringify({ typ: "JWT", alg: "ES256" }));
  const claims = b64u(JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: subject }));
  const sig = crypto.sign("sha256", Buffer.from(head + "." + claims), { key, dsaEncoding: "ieee-p1363" });
  return "vapid t=" + head + "." + claims + "." + b64u(sig) + ", k=" + pub;
}

// يرسل إشعاراً واحداً. يعيد {ok, gone} حيث gone=true يعني أن الاشتراك انتهى ويجب حذفه
async function send(sub, message, env) {
  const { pub, priv, subject } = env;
  let host; try { host = new URL(sub.endpoint); } catch (e) { return { ok: false, gone: true }; }
  if (host.protocol !== "https:") return { ok: false, gone: true };
  const body = encrypt(sub, JSON.stringify(message));
  const r = await fetch(sub.endpoint, {
    method: "POST",
    headers: { "Content-Encoding": "aes128gcm", "Content-Type": "application/octet-stream", TTL: "86400", Urgency: "normal", Authorization: vapidHeader(sub.endpoint, pub, priv, subject) },
    body
  });
  return { ok: r.ok, gone: r.status === 404 || r.status === 410, status: r.status };
}
module.exports = { encrypt, vapidHeader, send, b64u, unb64u };
