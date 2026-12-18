// Round-trip test for the Web Push encryption (RFC 8291 aes128gcm):
// encrypt with the worker's function, decrypt as a push service would,
// and verify the payload comes back intact.
// Run: node cloudflare/test-webpush.mjs
import { webpushEncrypt } from './worker.js';
import { webcrypto as crypto } from 'node:crypto';
import assert from 'node:assert';

const enc = new TextEncoder();
const b64u = bytes => Buffer.from(bytes).toString('base64url');
const dec = s => new Uint8Array(Buffer.from(s, 'base64url'));
const concat = (...arrays) => {
  const out = new Uint8Array(arrays.reduce((a, x) => a + x.length, 0));
  let off = 0;
  for (const a of arrays) { out.set(a, off); off += a.length; }
  return out;
};
async function hkdf(ikm, salt, info, len) {
  const key = await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, key, len * 8));
}

// Fake push subscription (user agent side).
const uaKeys = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
const uaPublic = new Uint8Array(await crypto.subtle.exportKey('raw', uaKeys.publicKey));
const authSecret = crypto.getRandomValues(new Uint8Array(16));
const sub = { endpoint: 'https://push.example.com/x', keys: { p256dh: b64u(uaPublic), auth: b64u(authSecret) } };

const payload = enc.encode(JSON.stringify({ title: 'SweMaps', body: '1 bevakad kamera svarar inte' }));
const body = await webpushEncrypt(sub, payload);

// Parse the aes128gcm body: salt(16) rs(4) idlen(1) keyid(idlen) ciphertext.
const salt = body.slice(0, 16);
const idlen = body[20];
const keyid = body.slice(21, 21 + idlen);
const ciphertext = body.slice(21 + idlen);
assert.equal(idlen, 65, 'ephemeral public key must be 65 bytes');

const asKey = await crypto.subtle.importKey('raw', keyid, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: asKey }, uaKeys.privateKey, 256));
const prk = await hkdf(shared, authSecret, concat(enc.encode('WebPush: info\x00'), uaPublic, keyid), 32);
const cek = await hkdf(prk, salt, enc.encode('Content-Encoding: aes128gcm\x00'), 16);
const nonce = await hkdf(prk, salt, enc.encode('Content-Encoding: nonce\x00'), 12);
const aesKey = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['decrypt']);
const padded = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: nonce }, aesKey, ciphertext));

let end = padded.length - 1;
while (end > 0 && padded[end] === 0) end--;
assert.equal(padded[end], 2, 'missing padding delimiter');
const message = padded.slice(0, end);
assert.equal(new TextDecoder().decode(message), new TextDecoder().decode(payload));
console.log('Web Push encryption round-trip OK:', new TextDecoder().decode(message));
