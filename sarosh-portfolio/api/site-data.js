const {
  getDb,
  ensureSeeded,
  getAdminSession,
  readJsonBody,
  sanitizePublicData
} = require('./_db');

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');

  try {
    const db = await getDb();
    const { liveDoc, draftDoc } = await ensureSeeded(db);
    const col = db.collection('site_content');

    if (req.method === 'GET') {
      const mode = (req.query && req.query.mode) || 'live';
      if (mode === 'draft' || mode === 'admin') {
        const session = getAdminSession(req);
        if (!session) {
          return res.status(401).json({ error: 'Unauthorized' });
        }
        const snapDoc = await col.findOne({ _id: 'snapshots' });
        return res.status(200).json({
          live: sanitizePublicData(liveDoc.data),
          draft: sanitizePublicData(draftDoc.data),
          snapshots: (snapDoc && snapDoc.items) || []
        });
      }
      return res.status(200).json(sanitizePublicData(liveDoc.data));
    }

    // All write operations require an authenticated admin session
    const session = getAdminSession(req);
    if (!session) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const body = await readJsonBody(req);

    if (req.method === 'PUT') {
      if (!body || !body.data || typeof body.data !== 'object') {
        return res.status(400).json({ error: 'Missing data payload.' });
      }
      // Preserve server-side admin credentials
      const nextDraft = JSON.parse(JSON.stringify(body.data));
      nextDraft.admin = (draftDoc.data && draftDoc.data.admin) || (liveDoc.data && liveDoc.data.admin);

      await col.updateOne(
        { _id: 'draft' },
        { $set: { data: nextDraft, updatedAt: new Date() } },
        { upsert: true }
      );
      return res.status(200).json({ ok: true, draft: sanitizePublicData(nextDraft) });
    }

    if (req.method === 'POST') {
      const action = body.action;

      if (action === 'publish') {
        const sourceData = body.data && typeof body.data === 'object'
          ? JSON.parse(JSON.stringify(body.data))
          : JSON.parse(JSON.stringify(draftDoc.data));

        sourceData.admin = (liveDoc.data && liveDoc.data.admin) || (draftDoc.data && draftDoc.data.admin);

        // Save snapshot of previous live state (keep up to 5)
        const snapDoc = await col.findOne({ _id: 'snapshots' });
        const snapshots = (snapDoc && Array.isArray(snapDoc.items)) ? snapDoc.items : [];
        snapshots.unshift({
          date: new Date().toISOString(),
          theme: (liveDoc.data && liveDoc.data.theme) || 'charcoal-orange',
          data: sanitizePublicData(liveDoc.data)
        });
        const trimmedSnapshots = snapshots.slice(0, 5);

        await col.updateOne(
          { _id: 'snapshots' },
          { $set: { items: trimmedSnapshots, updatedAt: new Date() } },
          { upsert: true }
        );
        await col.updateOne(
          { _id: 'draft' },
          { $set: { data: sourceData, updatedAt: new Date() } },
          { upsert: true }
        );
        await col.updateOne(
          { _id: 'live' },
          { $set: { data: sourceData, updatedAt: new Date() } },
          { upsert: true }
        );

        return res.status(200).json({
          ok: true,
          live: sanitizePublicData(sourceData),
          draft: sanitizePublicData(sourceData),
          snapshots: trimmedSnapshots
        });
      }

      if (action === 'discard') {
        await col.updateOne(
          { _id: 'draft' },
          { $set: { data: liveDoc.data, updatedAt: new Date() } },
          { upsert: true }
        );
        return res.status(200).json({
          ok: true,
          draft: sanitizePublicData(liveDoc.data)
        });
      }

      if (action === 'restoreSnapshot') {
        const idx = Number(body.index);
        const snapDoc = await col.findOne({ _id: 'snapshots' });
        const snapshots = (snapDoc && snapDoc.items) || [];
        if (!Number.isInteger(idx) || !snapshots[idx]) {
          return res.status(404).json({ error: 'Snapshot not found.' });
        }
        const restored = JSON.parse(JSON.stringify(snapshots[idx].data));
        restored.admin = (liveDoc.data && liveDoc.data.admin) || (draftDoc.data && draftDoc.data.admin);

        await col.updateOne(
          { _id: 'draft' },
          { $set: { data: restored, updatedAt: new Date() } },
          { upsert: true }
        );
        return res.status(200).json({
          ok: true,
          draft: sanitizePublicData(restored)
        });
      }

      return res.status(400).json({ error: 'Unknown action.' });
    }

    res.setHeader('Allow', 'GET, PUT, POST');
    return res.status(405).json({ error: 'Method not allowed' });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
};
