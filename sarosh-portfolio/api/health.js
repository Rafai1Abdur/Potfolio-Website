const { DB_NAME, getDb } = require('./_db');

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (!process.env.MONGODB_URI) {
    return res.status(503).json({
      ok: false,
      configured: false,
      message: 'MONGODB_URI environment variable is not set.'
    });
  }
  try {
    const db = await getDb();
    await db.command({ ping: 1 });
    return res.status(200).json({
      ok: true,
      configured: true,
      database: DB_NAME,
      connected: true
    });
  } catch (err) {
    return res.status(500).json({
      ok: false,
      configured: true,
      connected: false,
      message: err.message
    });
  }
};
