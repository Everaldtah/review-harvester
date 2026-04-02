# Review Harvester

> Automated review request campaigns for local businesses and e-commerce — grow your Google, Yelp, and Facebook reviews on autopilot

## Problem it Solves

85% of consumers trust online reviews as much as personal recommendations. But most businesses don't ask for reviews systematically. **Review Harvester** automates the entire review acquisition funnel: add customers (individually or via CSV), and the system automatically emails them a review request at the right time, with a one-click link to leave a Google, Yelp, or Facebook review.

The difference between a 3.8★ and 4.6★ rating is often just having a system that asks.

## Features

- **Automated email campaigns** — Send review requests N days after service/purchase
- **Smart follow-up** — One follow-up email sent automatically if no click after 7 days
- **One-click review pages** — Branded landing page with direct links to Google, Yelp, Facebook
- **CSV bulk import** — Upload your customer list from any CRM or POS system
- **Campaign analytics** — Track send rates, click-through rates, review page visits
- **Unsubscribe handling** — CAN-SPAM compliant opt-out links in every email
- **Multi-campaign support** — Manage multiple businesses or locations
- **No SMTP required to test** — Mock mode logs emails without sending

## Tech Stack

- **Node.js 18+** / **Express**
- **SQLite** (better-sqlite3)
- **Nodemailer** — Email delivery
- **node-cron** — Hourly email processing
- **csv-parse** — CSV bulk import

## Installation

```bash
git clone https://github.com/Everaldtah/review-harvester.git
cd review-harvester
npm install
cp .env.example .env
# Edit .env with your SMTP settings
npm run dev
```

Server: http://localhost:3001

## Quick Start

### 1. Create a campaign

```bash
curl -X POST http://localhost:3001/api/campaigns \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Main Location Reviews",
    "business_name": "Mikes Auto Repair",
    "google_review_url": "https://g.page/r/YOUR_PLACE_ID/review",
    "yelp_url": "https://www.yelp.com/writeareview/biz/YOUR_BIZ_ID",
    "email_delay_days": 2,
    "follow_up_days": 7,
    "from_name": "Mike at Mikes Auto Repair",
    "from_email": "mike@mikesauto.com"
  }'
```

### 2. Add a contact (customer)

```bash
curl -X POST http://localhost:3001/api/contacts \
  -H "X-API-Key: rh_your_campaign_key" \
  -H "Content-Type: application/json" \
  -d '{
    "email": "customer@email.com",
    "first_name": "Sarah",
    "service_date": "2025-04-01"
  }'
```

### 3. Bulk import via CSV

CSV format: `email,first_name,last_name,service_date,order_id`

```bash
curl -X POST http://localhost:3001/api/contacts/import \
  -H "X-API-Key: rh_your_campaign_key" \
  -F "file=@customers.csv"
```

### 4. View campaign stats

```bash
curl http://localhost:3001/api/campaigns/CAMPAIGN_ID/stats \
  -H "X-API-Key: rh_your_campaign_key"
```

Response:
```json
{
  "stats": {
    "total_contacts": 150,
    "emails_sent": 143,
    "follow_ups_sent": 52,
    "review_page_visits": 38,
    "open_rate": "27%"
  }
}
```

## Monetization Model

| Plan | Price | Features |
|------|-------|---------|
| **Starter** | $29/mo | 1 location, 200 contacts/mo |
| **Growth** | $59/mo | 3 locations, 1,000 contacts/mo, custom branding |
| **Agency** | $149/mo | 10 locations, unlimited contacts, white-label |
| **Enterprise** | Custom | Custom integrations (POS, CRM, Shopify) |

Target: 30 million local businesses in the US who desperately need more reviews. Average customer pays $59/mo = $708 ACV.

## License

MIT
