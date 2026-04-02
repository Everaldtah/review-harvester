'use strict';

const Database = require('better-sqlite3');
const path = require('path');

const DB_PATH = process.env.DB_PATH || path.join(__dirname, '..', 'review_harvester.db');
let db;

function getDb() {
  if (!db) {
    db = new Database(DB_PATH);
    db.pragma('journal_mode = WAL');
    db.pragma('foreign_keys = ON');
  }
  return db;
}

function initDb() {
  const database = getDb();
  database.exec(`
    CREATE TABLE IF NOT EXISTS campaigns (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      business_name TEXT NOT NULL,
      api_key TEXT UNIQUE NOT NULL,
      google_review_url TEXT,
      yelp_url TEXT,
      facebook_url TEXT,
      email_delay_days INTEGER DEFAULT 3,
      follow_up_days INTEGER DEFAULT 7,
      from_name TEXT,
      from_email TEXT,
      subject_line TEXT DEFAULT 'How was your experience with us?',
      active INTEGER DEFAULT 1,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS contacts (
      id TEXT PRIMARY KEY,
      campaign_id TEXT NOT NULL,
      email TEXT NOT NULL,
      first_name TEXT,
      last_name TEXT,
      phone TEXT,
      order_id TEXT,
      service_date TEXT,
      email_sent INTEGER DEFAULT 0,
      email_sent_at TEXT,
      follow_up_sent INTEGER DEFAULT 0,
      follow_up_sent_at TEXT,
      review_page_visited INTEGER DEFAULT 0,
      review_page_visited_at TEXT,
      review_token TEXT UNIQUE NOT NULL,
      opted_out INTEGER DEFAULT 0,
      added_at TEXT DEFAULT (datetime('now')),
      scheduled_for TEXT,
      FOREIGN KEY (campaign_id) REFERENCES campaigns(id)
    );

    CREATE TABLE IF NOT EXISTS email_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      contact_id TEXT NOT NULL,
      event_type TEXT NOT NULL,
      occurred_at TEXT DEFAULT (datetime('now')),
      metadata TEXT,
      FOREIGN KEY (contact_id) REFERENCES contacts(id)
    );

    CREATE INDEX IF NOT EXISTS idx_contacts_campaign ON contacts(campaign_id);
    CREATE INDEX IF NOT EXISTS idx_contacts_token ON contacts(review_token);
    CREATE INDEX IF NOT EXISTS idx_contacts_scheduled ON contacts(scheduled_for);
  `);
  console.log('[DB] Review Harvester database initialized');
  return database;
}

module.exports = { getDb, initDb };
