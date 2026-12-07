/* Surya Tracker — family vault: end-to-end encryption + private sync.
 * Every entry is encrypted on the phone with the family key (AES-256-GCM).
 * The key only travels inside the invite link's #fragment, which browsers never send to any server.
 * The server stores scrambled blobs and can only be reached through 4 functions that check a per-phone secret. */
'use strict';

const VAULT = {
  url: 'https://anwzrbrnjkvjmqgjnzjq.supabase.co',
  key: 'sb_publishable_b0GFowkORv4SZZvMAux4gA_CFj5Imh2'
};

const b64u = {
  enc(buf) { let s = ''; new Uint8Array(buf).forEach(b => s += String.fromCharCode(b)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); },
  dec(str) { str = str.replace(/-/g, '+').replace(/_/g, '/'); while (str.length % 4) str += '='; const s = atob(str); return Uint8Array.from(s, c => c.charCodeAt(0)); }
};
const rand = n => crypto.getRandomValues(new Uint8Array(n));
async function sha256hex(text) {
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(h)].map(b => b.toString(16).padStart(2, '0')).join('');
}

let _cryptoKey = null;
async function familyKey(fam) {
  if (!_cryptoKey) _cryptoKey = await crypto.subtle.importKey('raw', b64u.dec(fam.key), 'AES-GCM', false, ['encrypt', 'decrypt']);
  return _cryptoKey;
}
async function sealRecord(fam, rec) {
  const iv = rand(12);
  const body = JSON.stringify({ type: rec.type, ts: rec.ts, data: rec.data || {}, note: rec.note || '', by: rec.by || '' });
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: new TextEncoder().encode(fam.id + ':' + rec.id) },
    await familyKey(fam), new TextEncoder().encode(body));
  return { id: rec.id, ct: b64u.enc(ct), iv: b64u.enc(iv), deleted: !!rec.deleted, updated_at: rec.updated_at };
}
async function openRecord(fam, row) {
  const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64u.dec(row.iv), additionalData: new TextEncoder().encode(fam.id + ':' + row.id) },
    await familyKey(fam), b64u.dec(row.ct));
  const o = JSON.parse(new TextDecoder().decode(pt));
  return { id: row.id, type: o.type, ts: o.ts, data: o.data || {}, note: o.note || '', by: o.by || '', deleted: !!row.deleted, updated_at: row.updated_at };
}

async function rpc(fn, args) {
  const res = await fetch(`${VAULT.url}/rest/v1/rpc/${fn}`, {
    method: 'POST', headers: { apikey: VAULT.key, 'Content-Type': 'application/json' }, body: JSON.stringify(args)
  });
  const txt = await res.text();
  if (!res.ok) {
    let msg = txt; try { msg = JSON.parse(txt).message || txt; } catch { }
    throw new Error(msg.slice(0, 160));
  }
  return txt ? JSON.parse(txt) : null;
}

/** Start a new family with an activation code. Returns the family object to keep on this phone. */
async function vaultCreate(code) {
  const joinToken = b64u.enc(rand(24)), secret = b64u.enc(rand(32)), key = b64u.enc(rand(32));
  const id = await rpc('redeem_code', { p_code: code, p_join_hash: await sha256hex(joinToken), p_member_hash: await sha256hex(secret) });
  return { id, joinToken, secret, key };
}
/** Join an existing family from an invite link. */
async function vaultJoin(link) {
  const m = String(link || '').match(/join=([0-9a-f-]{36})\.([A-Za-z0-9_-]+)\.([A-Za-z0-9_-]+)/);
  if (!m) throw new Error("That doesn't look like a family invite link");
  const fam = { id: m[1], joinToken: m[2], key: m[3], secret: b64u.enc(rand(32)) };
  if (b64u.dec(fam.key).length !== 32) throw new Error('The invite link is incomplete — copy all of it');
  await rpc('join_family', { p_family: fam.id, p_join_token: fam.joinToken, p_member_hash: await sha256hex(fam.secret) });
  return fam;
}
function inviteLink(fam) {
  return location.origin + location.pathname.replace(/index\.html$/, '') + '#join=' + fam.id + '.' + fam.joinToken + '.' + fam.key;
}
async function vaultPush(fam, recs) {
  for (let i = 0; i < recs.length; i += 200) {
    const rows = await Promise.all(recs.slice(i, i + 200).map(r => sealRecord(fam, r)));
    await rpc('push_events', { p_family: fam.id, p_secret: fam.secret, p_rows: rows });
  }
}
async function vaultPull(fam, since) {
  const rows = await rpc('pull_events', { p_family: fam.id, p_secret: fam.secret, p_since: since });
  const out = [];
  for (const row of rows || []) {
    try { out.push({ rec: await openRecord(fam, row), synced_at: row.synced_at }); }
    catch (e) { console.warn('could not decrypt', row.id); out.push({ rec: null, synced_at: row.synced_at }); }
  }
  return out;
}
