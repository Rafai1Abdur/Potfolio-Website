const {
  getDb,
  ensureSeeded,
  signToken,
  getAdminSession,
  setSessionCookie,
  clearSessionCookie,
  sha256,
  readJsonBody
} = require('./_db');

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');

  if (req.method === 'GET') {
    const session = getAdminSession(req);
    return res.status(200).json({
      authenticated: Boolean(session),
      username: session ? session.username : null
    });
  }

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'GET, POST');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const body = await readJsonBody(req);

    if (body.action === 'logout') {
      clearSessionCookie(res);
      return res.status(200).json({ ok: true });
    }

    const db = await getDb();
    const { liveDoc, draftDoc } = await ensureSeeded(db);
    const col = db.collection('site_content');

    if (body.action === 'changePassword') {
      const session = getAdminSession(req);
      if (!session) {
        return res.status(401).json({ error: 'Unauthorized' });
      }
      const { currentPassword, newPassword } = body;
      if (!currentPassword || !newPassword || String(newPassword).length < 6) {
        return res.status(400).json({ error: 'New password must be at least 6 characters.' });
      }
      const currentAdmin = (liveDoc.data && liveDoc.data.admin) || {};
      const expectedHash = currentAdmin.passwordHash || sha256('Admin@123');
      if (sha256(currentPassword) !== expectedHash) {
        return res.status(403).json({ error: 'Current password is incorrect.' });
      }

      const nextHash = sha256(newPassword);
      const nextLive = JSON.parse(JSON.stringify(liveDoc.data));
      const nextDraft = JSON.parse(JSON.stringify(draftDoc.data));
      nextLive.admin = { ...(nextLive.admin || {}), username: currentAdmin.username || 'admin', passwordHash: nextHash, isDefaultPassword: false };
      nextDraft.admin = { ...(nextDraft.admin || {}), username: currentAdmin.username || 'admin', passwordHash: nextHash, isDefaultPassword: false };

      await col.updateOne({ _id: 'live' }, { $set: { data: nextLive, updatedAt: new Date() } });
      await col.updateOne({ _id: 'draft' }, { $set: { data: nextDraft, updatedAt: new Date() } });

      return res.status(200).json({ ok: true, message: 'Password updated in MongoDB.' });
    }

    // Standard Login
    const username = String(body.username || '').trim();
    const password = String(body.password || '');
    const adminCfg = (liveDoc.data && liveDoc.data.admin) || {};
    const expectedUser = adminCfg.username || 'admin';
    const expectedHash = adminCfg.passwordHash || sha256('Admin@123');

    if (username !== expectedUser || sha256(password) !== expectedHash) {
      return res.status(401).json({ error: 'Invalid username or password.' });
    }

    const token = signToken({
      username: expectedUser,
      exp: Date.now() + 1000 * 60 * 60 * 12
    });
    setSessionCookie(res, token);

    return res.status(200).json({ ok: true, username: expectedUser });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
};
