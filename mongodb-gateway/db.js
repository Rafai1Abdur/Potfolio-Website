const fs = require('fs');
const path = require('path');
const { MongoClient } = require('mongodb');

const DB_NAME = process.env.MONGODB_DB || 'sarosh_portfolio';
let clientInstance = null;
let dbInstance = null;

async function getDb() {
  if (dbInstance) return dbInstance;
  const uri = process.env.MONGODB_URI;
  if (!uri || uri.includes('<db_password>')) {
    throw new Error('MONGODB_URI is missing or still contains <db_password> placeholder.');
  }
  clientInstance = new MongoClient(uri);
  await clientInstance.connect();
  dbInstance = clientInstance.db(DB_NAME);
  return dbInstance;
}

function loadSeedData() {
  const candidates = [
    path.join(__dirname, '..', 'sarosh-portfolio', 'data', 'site-data.json'),
    path.join(process.cwd(), 'seed-data.json')
  ];
  const seedPath = candidates.find((p) => fs.existsSync(p));
  if (!seedPath) {
    throw new Error('Seed file sarosh-portfolio/data/site-data.json not found.');
  }
  return JSON.parse(fs.readFileSync(seedPath, 'utf8'));
}

async function ensureSeeded(db) {
  const col = db.collection('site_content');
  let liveDoc = await col.findOne({ _id: 'live' });
  let draftDoc = await col.findOne({ _id: 'draft' });

  if (!liveDoc) {
    const seed = loadSeedData();
    await col.insertOne({ _id: 'live', data: seed, updatedAt: new Date() });
    liveDoc = { _id: 'live', data: seed };
  }
  if (!draftDoc) {
    await col.insertOne({ _id: 'draft', data: liveDoc.data, updatedAt: new Date() });
    draftDoc = { _id: 'draft', data: liveDoc.data };
  }
  return { liveDoc, draftDoc };
}

function sanitizePublicData(data) {
  const clone = JSON.parse(JSON.stringify(data));
  if (clone.admin) {
    delete clone.admin.passwordHash;
  }
  return clone;
}

module.exports = {
  DB_NAME,
  getDb,
  ensureSeeded,
  sanitizePublicData
};
