'use strict';

const nodemailer = require('nodemailer');
const { getDb } = require('../db');

function createTransporter() {
  if (!process.env.SMTP_HOST) return null;
  return nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: parseInt(process.env.SMTP_PORT || '587'),
    secure: false,
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
  });
}

function buildReviewEmailHtml(contact, campaign, baseUrl) {
  const firstName = contact.first_name || 'valued customer';
  const reviewUrl = `${baseUrl}/review/${contact.review_token}`;
  const unsubUrl = `${baseUrl}/r/unsubscribe/${contact.review_token}`;

  return {
    subject: campaign.subject_line || `How was your experience with ${campaign.business_name}?`,
    html: `
<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head>
<body style="font-family:sans-serif;max-width:560px;margin:0 auto;padding:20px;color:#333">
  <h2 style="color:#2563eb">Hi ${firstName}!</h2>
  <p>Thank you for choosing <strong>${campaign.business_name}</strong>. We hope your experience was great!</p>
  <p>Would you take 2 minutes to share your feedback? Your review helps others make informed decisions and means the world to us.</p>

  <div style="text-align:center;margin:30px 0">
    <a href="${reviewUrl}" style="display:inline-block;padding:14px 32px;background:#2563eb;color:white;text-decoration:none;border-radius:8px;font-size:16px;font-weight:bold">
      ⭐ Leave a Review
    </a>
  </div>

  <p style="color:#888;font-size:12px">
    If you'd prefer not to receive review requests,
    <a href="${unsubUrl}" style="color:#888">unsubscribe here</a>.
  </p>
</body>
</html>`
  };
}

function buildFollowUpHtml(contact, campaign, baseUrl) {
  const firstName = contact.first_name || 'there';
  const reviewUrl = `${baseUrl}/review/${contact.review_token}`;
  const unsubUrl = `${baseUrl}/r/unsubscribe/${contact.review_token}`;

  return {
    subject: `Quick reminder — share your ${campaign.business_name} experience`,
    html: `
<!DOCTYPE html>
<html>
<body style="font-family:sans-serif;max-width:560px;margin:0 auto;padding:20px;color:#333">
  <p>Hi ${firstName},</p>
  <p>We sent you a review request a few days ago. If you haven't had a chance yet, we'd still love to hear about your experience with <strong>${campaign.business_name}</strong>.</p>

  <div style="text-align:center;margin:24px 0">
    <a href="${reviewUrl}" style="display:inline-block;padding:12px 28px;background:#059669;color:white;text-decoration:none;border-radius:8px;font-size:15px">
      ⭐ Leave Your Review
    </a>
  </div>

  <p style="color:#888;font-size:12px">
    This is our last reminder. <a href="${unsubUrl}" style="color:#888">Unsubscribe</a>
  </p>
</body>
</html>`
  };
}

async function sendEmail(transporter, to, fromName, fromEmail, subject, html) {
  if (!transporter) {
    console.log(`[EMAIL-MOCK] To: ${to} | Subject: ${subject}`);
    return true;
  }
  await transporter.sendMail({
    from: `"${fromName}" <${fromEmail}>`,
    to,
    subject,
    html
  });
  return true;
}

async function processScheduledEmails() {
  const db = getDb();
  const now = new Date().toISOString();
  const baseUrl = process.env.BASE_URL || 'http://localhost:3001';
  const transporter = createTransporter();

  // Send initial review requests
  const pending = db.prepare(`
    SELECT c.*, cam.business_name, cam.from_name, cam.from_email, cam.subject_line,
           cam.google_review_url, cam.yelp_url, cam.facebook_url, cam.follow_up_days
    FROM contacts c
    JOIN campaigns cam ON c.campaign_id = cam.id
    WHERE c.email_sent = 0
      AND c.opted_out = 0
      AND c.scheduled_for <= ?
      AND cam.active = 1
  `).all(now);

  for (const contact of pending) {
    try {
      const { subject, html } = buildReviewEmailHtml(contact, contact, baseUrl);
      await sendEmail(transporter, contact.email, contact.from_name, contact.from_email, subject, html);
      db.prepare('UPDATE contacts SET email_sent = 1, email_sent_at = datetime("now") WHERE id = ?').run(contact.id);
      db.prepare('INSERT INTO email_events (contact_id, event_type) VALUES (?, ?)').run(contact.id, 'initial_sent');
      console.log(`[EMAILER] Sent initial request to ${contact.email}`);
    } catch (err) {
      console.error(`[EMAILER] Failed to send to ${contact.email}:`, err.message);
    }
  }

  // Send follow-up emails
  const followUpDue = db.prepare(`
    SELECT c.*, cam.business_name, cam.from_name, cam.from_email, cam.follow_up_days
    FROM contacts c
    JOIN campaigns cam ON c.campaign_id = cam.id
    WHERE c.email_sent = 1
      AND c.follow_up_sent = 0
      AND c.opted_out = 0
      AND c.review_page_visited = 0
      AND cam.active = 1
      AND julianday('now') - julianday(c.email_sent_at) >= cam.follow_up_days
  `).all();

  for (const contact of followUpDue) {
    try {
      const { subject, html } = buildFollowUpHtml(contact, contact, baseUrl);
      await sendEmail(transporter, contact.email, contact.from_name, contact.from_email, subject, html);
      db.prepare('UPDATE contacts SET follow_up_sent = 1, follow_up_sent_at = datetime("now") WHERE id = ?').run(contact.id);
      db.prepare('INSERT INTO email_events (contact_id, event_type) VALUES (?, ?)').run(contact.id, 'follow_up_sent');
      console.log(`[EMAILER] Sent follow-up to ${contact.email}`);
    } catch (err) {
      console.error(`[EMAILER] Follow-up failed for ${contact.email}:`, err.message);
    }
  }

  return { initial: pending.length, followUps: followUpDue.length };
}

module.exports = { processScheduledEmails };
