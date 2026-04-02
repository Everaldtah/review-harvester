'use strict';

const { getDb } = require('../db');

function requireApiKey(req, res, next) {
  const apiKey = req.headers['x-api-key'];
  if (!apiKey) return res.status(401).json({ error: 'X-API-Key header is required' });

  const db = getDb();
  const campaign = db.prepare('SELECT * FROM campaigns WHERE api_key = ?').get(apiKey);
  if (!campaign) return res.status(401).json({ error: 'Invalid API key' });

  req.campaign = campaign;
  next();
}

module.exports = { requireApiKey };
