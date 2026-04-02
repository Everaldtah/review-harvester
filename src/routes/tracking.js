'use strict';

const express = require('express');
const { getDb } = require('../db');

const router = express.Router();

// Unsubscribe via token
router.get('/unsubscribe/:token', (req, res) => {
  const db = getDb();
  const contact = db.prepare('SELECT * FROM contacts WHERE review_token = ?').get(req.params.token);
  if (!contact) return res.status(404).send('<h1>Link not found</h1>');

  db.prepare('UPDATE contacts SET opted_out = 1 WHERE review_token = ?').run(req.params.token);

  res.send(`<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><title>Unsubscribed</title></head>
<body style="font-family:sans-serif;text-align:center;margin-top:60px">
  <h2>You've been unsubscribed</h2>
  <p>You won't receive any more review requests from us.</p>
</body>
</html>`);
});

module.exports = router;
