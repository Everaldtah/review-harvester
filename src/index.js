'use strict';

require('dotenv').config();
const express = require('express');
const cors = require('cors');
const cron = require('node-cron');
const { initDb } = require('./db');
const campaignRoutes = require('./routes/campaigns');
const contactRoutes = require('./routes/contacts');
const trackingRoutes = require('./routes/tracking');
const { processScheduledEmails } = require('./services/emailer');

const app = express();
const PORT = process.env.PORT || 3001;

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

initDb();

app.use('/api/campaigns', campaignRoutes);
app.use('/api/contacts', contactRoutes);
app.use('/r', trackingRoutes);  // tracking pixel and review redirect

app.get('/', (req, res) => {
  res.json({
    name: 'Review Harvester',
    version: '1.0.0',
    description: 'Automated review request campaigns for local businesses',
    endpoints: {
      campaigns: '/api/campaigns',
      contacts: '/api/contacts',
      tracking: '/r/:token'
    }
  });
});

// Review request landing page
app.get('/review/:token', (req, res) => {
  const { token } = req.params;
  const db = require('./db').getDb();
  const contact = db.prepare(
    'SELECT c.*, cam.business_name, cam.google_review_url, cam.yelp_url, cam.facebook_url FROM contacts c JOIN campaigns cam ON c.campaign_id = cam.id WHERE c.review_token = ?'
  ).get(token);

  if (!contact) {
    return res.status(404).send('<h1>Link not found or expired</h1>');
  }

  // Track click
  db.prepare('UPDATE contacts SET review_page_visited = 1, review_page_visited_at = datetime("now") WHERE review_token = ?').run(token);

  const links = [];
  if (contact.google_review_url) links.push(`<a href="${contact.google_review_url}" target="_blank" style="display:block;padding:12px 24px;margin:8px 0;background:#4285f4;color:white;text-decoration:none;border-radius:6px;font-size:16px;">⭐ Review us on Google</a>`);
  if (contact.yelp_url) links.push(`<a href="${contact.yelp_url}" target="_blank" style="display:block;padding:12px 24px;margin:8px 0;background:#d32323;color:white;text-decoration:none;border-radius:6px;font-size:16px;">⭐ Review us on Yelp</a>`);
  if (contact.facebook_url) links.push(`<a href="${contact.facebook_url}" target="_blank" style="display:block;padding:12px 24px;margin:8px 0;background:#1877f2;color:white;text-decoration:none;border-radius:6px;font-size:16px;">⭐ Review us on Facebook</a>`);

  res.send(`<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Leave a Review — ${contact.business_name}</title>
  <style>body{font-family:sans-serif;max-width:480px;margin:40px auto;padding:20px;text-align:center}</style>
</head>
<body>
  <h2>Thank you for choosing ${contact.business_name}!</h2>
  <p>Hi ${contact.first_name || 'there'}, we'd love to hear about your experience.</p>
  <p>Your feedback helps other customers and helps us improve.</p>
  <div style="margin:24px 0">
    ${links.join('\n    ')}
  </div>
  <p style="color:#888;font-size:13px">It only takes 2 minutes and means a lot to us!</p>
</body>
</html>`);
});

// Process scheduled emails every hour
cron.schedule('0 * * * *', async () => {
  console.log(`[CRON] Processing scheduled emails at ${new Date().toISOString()}`);
  await processScheduledEmails();
});

app.listen(PORT, () => {
  console.log(`\nReview Harvester running on http://localhost:${PORT}`);
  console.log(`Review landing pages: http://localhost:${PORT}/review/:token\n`);
});

module.exports = app;
