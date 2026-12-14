// Makes a VAPID key pair for the push notifications of the ASL Pad server (server/push.js).
//   node tools/vapid-keys.mjs
// Then, in the folder server/:  npx wrangler secret put VAPID_PUBLIC   (paste the public key)
//                               npx wrangler secret put VAPID_PRIVATE  (paste the private key)
// Keep the private key secret – never commit it. A new pair means every pilot has to switch notifications on again.
const { webcrypto: c } = await import("node:crypto");
const k = await c.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
const b64u = (b) => Buffer.from(b).toString("base64url");
const pub = b64u(await c.subtle.exportKey("raw", k.publicKey)), jwk = await c.subtle.exportKey("jwk", k.privateKey);
console.log("VAPID_PUBLIC  " + pub);
console.log("VAPID_PRIVATE " + jwk.d);
