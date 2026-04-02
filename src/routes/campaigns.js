'use strict';

const express = require('express');
const { v4: uuidv4 } = require('uuid');
const crypto = require('crypto');
const { getDb } = require('../db');
const { requireApiKey } = require('../middleware/auth');

const router = express.Router();

// Create campaign
router.post('/', (req, res) => {
  const {
    name, business_name, google_review_url, yelp_url, facebook_url,
    email_delay_days, follow_up_days, from_name, from_email, subject_line
  } = req.body;

  if (!name || !business_name) {
    return res.status(400).json({ error: 'name and business_name are required' });
  }
  if (!google_review_url && !yelp_url && !facebook_url) {
    return res.status(400).json({ error: 'At least one review URL is required' });
  }

  const db = getDb();
  const id = uuidv4();
  const apiKey = `rh_${crypto.randomBytes(20).toString('hex')}`;

  db.prepare(`
    INSERT INTO campaigns (id, name, business_name, api_key, google_review_url, yelp_url, facebook_url,
      email_delay_days, follow_up_days, from_name, from_email, subject_line)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(id, name, business_name, apiKey, google_review_url || null, yelp_url || null,
    facebook_url || null, email_delay_days || 3, follow_up_days || 7,
    from_name || business_name, from_email || null, subject_line || 'How was your experience with us?');

  return res.status(201).json({
    id,
    name,
    business_name,
    api_key: apiKey,
    message: 'Campaign created. Save your API key.'
  });
});

// List campaigns
router.get('/', (req, res) => {
  const db = getDb();
  const campaigns = db.prepare('SELECT id, name, business_name, email_delay_days, follow_up_days, active, created_at FROM campaigns').all();
  return res.json({ campaigns });
});

// Get campaign stats
router.get('/:campaignId/stats', requireApiKey, (req, res) => {
  const { campaignId } = req.params;
  const db = getDb();
  const campaign = db.prepare('SELECT id, name, business_name FROM campaigns WHERE id = ?').get(campaignId);
  if (!campaign) return res.status(404).json({ error: 'Campaign not found' });

  const total = db.prepare('SELECT COUNT(*) as n FROM contacts WHERE campaign_id = ?').get(campaignId).n;
  const sent = db.prepare('SELECT COUNT(*) as n FROM contacts WHERE campaign_id = ? AND email_sent = 1').get(campaignId).n;
  const followUps = db.prepare('SELECT COUNT(*) as n FROM contacts WHERE campaign_id = ? AND follow_up_sent = 1').get(campaignId).n;
  const visited = db.prepare('SELECT COUNT(*) as n FROM contacts WHERE campaign_id = ? AND review_page_visited = 1').get(campaignId).n;
  const optedOut = db.prepare('SELECT COUNT(*) as n FROM contacts WHERE campaign_id = ? AND opted_out = 1').get(campaignId).n;

  return res.json({
    campaign: campaign.name,
    business: campaign.business_name,
    stats: {
      total_contacts: total,
      emails_sent: sent,
      follow_ups_sent: followUps,
      review_page_visits: visited,
      opted_out: optedOut,
      open_rate: sent > 0 ? `${Math.round((visited / sent) * 100)}%` : '0%'
    }
  });
});

module.exports = router;
