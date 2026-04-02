'use strict';

const express = require('express');
const { v4: uuidv4 } = require('uuid');
const { parse } = require('csv-parse/sync');
const multer = require('multer');
const { getDb } = require('../db');
const { requireApiKey } = require('../middleware/auth');
const { scheduleReviewRequest } = require('../services/emailer');

const router = express.Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024 } });

// Add a single contact
router.post('/', requireApiKey, async (req, res) => {
  const { email, first_name, last_name, phone, order_id, service_date } = req.body;
  const campaign = req.campaign;

  if (!email) return res.status(400).json({ error: 'email is required' });

  const db = getDb();
  const existing = db.prepare('SELECT id FROM contacts WHERE campaign_id = ? AND email = ?').get(campaign.id, email);
  if (existing) return res.status(409).json({ error: 'Contact already exists in this campaign' });

  const contactId = uuidv4();
  const token = crypto.randomUUID ? crypto.randomUUID() : uuidv4();
  const crypto = require('crypto');
  const reviewToken = crypto.randomBytes(24).toString('hex');

  // Schedule first email N days from now
  const scheduledFor = new Date();
  scheduledFor.setDate(scheduledFor.getDate() + (campaign.email_delay_days || 3));

  db.prepare(`
    INSERT INTO contacts (id, campaign_id, email, first_name, last_name, phone, order_id, service_date, review_token, scheduled_for)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(contactId, campaign.id, email, first_name || null, last_name || null, phone || null,
    order_id || null, service_date || null, reviewToken, scheduledFor.toISOString());

  return res.status(201).json({
    id: contactId,
    email,
    campaign_id: campaign.id,
    review_token: reviewToken,
    scheduled_for: scheduledFor.toISOString(),
    message: 'Contact added. Review request will be sent as scheduled.'
  });
});

// Bulk import contacts via CSV
router.post('/import', requireApiKey, upload.single('file'), async (req, res) => {
  const campaign = req.campaign;
  if (!req.file) return res.status(400).json({ error: 'CSV file is required (field name: file)' });

  let records;
  try {
    records = parse(req.file.buffer.toString(), {
      columns: true,
      skip_empty_lines: true,
      trim: true
    });
  } catch (err) {
    return res.status(400).json({ error: 'Invalid CSV format: ' + err.message });
  }

  const db = getDb();
  const crypto = require('crypto');
  const results = { added: 0, skipped: 0, errors: [] };

  for (const row of records) {
    const email = row.email || row.Email || row.EMAIL;
    if (!email) { results.errors.push(`Row missing email: ${JSON.stringify(row)}`); continue; }

    const existing = db.prepare('SELECT id FROM contacts WHERE campaign_id = ? AND email = ?').get(campaign.id, email);
    if (existing) { results.skipped++; continue; }

    const contactId = uuidv4();
    const reviewToken = crypto.randomBytes(24).toString('hex');
    const scheduledFor = new Date();
    scheduledFor.setDate(scheduledFor.getDate() + (campaign.email_delay_days || 3));

    try {
      db.prepare(`
        INSERT INTO contacts (id, campaign_id, email, first_name, last_name, phone, order_id, service_date, review_token, scheduled_for)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        contactId, campaign.id, email,
        row.first_name || row.firstName || null,
        row.last_name || row.lastName || null,
        row.phone || null,
        row.order_id || row.orderId || null,
        row.service_date || row.serviceDate || null,
        reviewToken,
        scheduledFor.toISOString()
      );
      results.added++;
    } catch (err) {
      results.errors.push(`${email}: ${err.message}`);
    }
  }

  return res.json({
    message: `Import complete: ${results.added} added, ${results.skipped} skipped`,
    ...results
  });
});

// List contacts for a campaign
router.get('/:campaignId', requireApiKey, (req, res) => {
  const { campaignId } = req.params;
  const db = getDb();
  const contacts = db.prepare(
    'SELECT id, email, first_name, last_name, email_sent, email_sent_at, follow_up_sent, review_page_visited, opted_out, added_at, scheduled_for FROM contacts WHERE campaign_id = ? ORDER BY added_at DESC'
  ).all(campaignId);
  return res.json({ campaign_id: campaignId, total: contacts.length, contacts });
});

// Opt out a contact
router.delete('/:contactId/optout', (req, res) => {
  const db = getDb();
  db.prepare('UPDATE contacts SET opted_out = 1 WHERE id = ?').run(req.params.contactId);
  return res.json({ message: 'Contact opted out successfully' });
});

module.exports = router;
