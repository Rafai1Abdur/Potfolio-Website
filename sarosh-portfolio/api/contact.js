const { ObjectId } = require('mongodb');
const { getDb, getAdminSession, readJsonBody } = require('./_db');

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');

  try {
    const db = await getDb();
    const col = db.collection('messages');

    // Public: Submit contact form message
    if (req.method === 'POST') {
      const body = await readJsonBody(req);
      const name = String(body.name || '').trim();
      const email = String(body.email || '').trim();
      const projectType = String(body.projectType || '').trim();
      const budget = String(body.budget || '').trim();
      const message = String(body.message || '').trim();

      if (!name || !email || !message) {
        return res.status(400).json({ error: 'Name, email, and message are required.' });
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return res.status(400).json({ error: 'Please provide a valid email address.' });
      }

      const doc = {
        name: name.slice(0, 120),
        email: email.slice(0, 160),
        projectType: projectType.slice(0, 80),
        budget: budget.slice(0, 80),
        message: message.slice(0, 4000),
        read: false,
        createdAt: new Date().toISOString()
      };

      const result = await col.insertOne(doc);
      return res.status(201).json({
        ok: true,
        id: String(result.insertedId),
        message: 'Message received! Thank you for reaching out.'
      });
    }

    // Protected Admin operations below
    const session = getAdminSession(req);
    if (!session) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    if (req.method === 'GET') {
      const docs = await col.find({}).sort({ createdAt: -1 }).limit(100).toArray();
      return res.status(200).json({
        messages: docs.map((d) => ({ ...d, _id: String(d._id) }))
      });
    }

    if (req.method === 'PATCH') {
      const body = await readJsonBody(req);
      if (!body.id) return res.status(400).json({ error: 'Missing message id.' });
      await col.updateOne(
        { _id: new ObjectId(String(body.id)) },
        { $set: { read: Boolean(body.read) } }
      );
      return res.status(200).json({ ok: true });
    }

    if (req.method === 'DELETE') {
      const id = (req.query && req.query.id) || (await readJsonBody(req)).id;
      if (!id) return res.status(400).json({ error: 'Missing message id.' });
      await col.deleteOne({ _id: new ObjectId(String(id)) });
      return res.status(200).json({ ok: true });
    }

    res.setHeader('Allow', 'GET, POST, PATCH, DELETE');
    return res.status(405).json({ error: 'Method not allowed' });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
};
