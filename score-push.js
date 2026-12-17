// Small, single-record payload per subscription. RFC 8291 section 3 and RFC 8188 section 2.
// Web Crypto generates the ephemeral key and salt for every delivery.
const encode = (s) => new TextEncoder().encode(s);
const concat = (...parts) => new Uint8Array(parts.flatMap((p) => [...p]));
const raw = (s) =>
  Uint8Array.from(atob(s.replaceAll("-", "+").replaceAll("_", "/")), (c) => c.charCodeAt(0));
const curve = { name: "ECDH", namedCurve: "P-256" };
async function derive(material, salt, info, bits) {
  const key = await crypto.subtle.importKey("raw", material, "HKDF", false, ["deriveBits"]);
  return new Uint8Array(
    await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt, info }, key, bits),
  );
}

export async function encryptedScore(keys, message) {
  const client = raw(keys.p256dh);
  const recipient = await crypto.subtle.importKey("raw", client, curve, false, []);
  const pair = await crypto.subtle.generateKey(curve, true, ["deriveBits"]);
  const sender = new Uint8Array(await crypto.subtle.exportKey("raw", pair.publicKey));
  const secret = await crypto.subtle.deriveBits(
    { name: "ECDH", public: recipient },
    pair.privateKey,
    256,
  );
  const ikm = await derive(
    secret,
    raw(keys.auth),
    concat(encode("WebPush: info\0"), client, sender),
    256,
  );
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const cek = await derive(ikm, salt, encode("Content-Encoding: aes128gcm\0"), 128);
  const iv = await derive(ikm, salt, encode("Content-Encoding: nonce\0"), 96);
  const aes = await crypto.subtle.importKey("raw", cek, "AES-GCM", false, ["encrypt"]);
  const body = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    aes,
    concat(encode(JSON.stringify(message)), [2]),
  );
  return concat(salt, [0, 0, 16, 0, sender.length], sender, new Uint8Array(body));
}

// Queue the comparison at the server deadline so closing the game never loses a finish.
// A friend must have already posted a strictly lower score for the very same board.
export function compareScores(db, now) {
  const { sql } = db;
  db.transactionSync(() => {
    for (const { run } of [
      ...sql.exec("SELECT run FROM finishes WHERE due<=? ORDER BY due LIMIT 32", now),
    ]) {
      sql.exec(
        `INSERT OR IGNORE INTO score_alerts(run,device,friendship,due)
        SELECT win.id,d.device,f.id,? FROM runs win
        JOIN peers f ON f.player=win.owner AND f.accepted<=win.ends
        JOIN runs prior ON prior.owner=f.peer AND prior.kind='daily' AND prior.token=win.token
        JOIN reminders d ON d.owner=f.peer
        JOIN score_devices s ON s.device=d.device AND s.since<=win.ends
        WHERE win.id=? AND win.ends<=? AND win.ends>? AND prior.ends<win.ends AND prior.points<win.points`,
        now,
        run,
        now,
        now - 3600000,
      );
      sql.exec("DELETE FROM finishes WHERE run=?", run);
    }
  });
}

export async function sendScores(db, post, clock) {
  const { sql } = db;
  const alerts = [
    ...sql.exec("SELECT * FROM score_alerts WHERE due<=? ORDER BY due LIMIT 16", clock()),
  ];
  for (const job of alerts) {
    const values = [job.run, job.device, job.friendship];
    const lookup = () =>
      [
        ...sql.exec(
          `SELECT d.endpoint,s.auth,s.p256dh,r.token AS day,r.points,r.ends,p.username
      FROM runs r JOIN peers f ON f.player=r.owner
      JOIN reminders d ON d.owner=f.peer
      JOIN score_devices s ON s.device=d.device AND s.since<=r.ends
      LEFT JOIN profiles p ON p.owner=r.owner
      WHERE r.id=? AND d.device=? AND f.id=?`,
          ...values,
        ),
      ][0];
    const row = lookup();
    const drop = () =>
      sql.exec("DELETE FROM score_alerts WHERE run=? AND device=?", job.run, job.device);
    if (!row || clock() - row.ends > 3600000) {
      drop();
      continue;
    }
    let body;
    try {
      body = await encryptedScore(row, { day: row.day, handle: row.username, points: row.points });
    } catch {
      drop();
      continue;
    }
    // Recheck consent after crypto, and claim the job before starting the network call.
    const current = lookup();
    drop();
    if (!current || current.endpoint !== row.endpoint || current.auth !== row.auth) continue;
    const status = await post(
      row.endpoint,
      body,
      Math.max(1, 3600 - Math.ceil((clock() - row.ends) / 1000)),
    );
    if (status === 404 || status === 410)
      sql.exec("DELETE FROM reminders WHERE device=? AND endpoint=?", job.device, row.endpoint);
    if ((status === 429 || status >= 500) && job.retries < 2 && lookup()?.auth === row.auth)
      sql.exec(
        "INSERT OR IGNORE INTO score_alerts VALUES(?,?,?,?,?)",
        ...values,
        clock() + 60000 * (job.retries + 1),
        job.retries + 1,
      );
  }
}
