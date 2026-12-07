# Expense Tracker

An Express expense tracker backed entirely by MongoDB and Mongoose. It includes account registration and login, per-user expenses, password reset, AI category suggestions and spending insights, premium membership through Cashfree, and a premium leaderboard and reports.

## Requirements

- Node.js 18 or newer
- MongoDB 6 or newer, locally or through MongoDB Atlas

## Run locally

1. Start MongoDB locally, or create an Atlas database and copy its connection URI.
2. Copy `.env.example` to `.env`. Set `MONGODB_URI` to your MongoDB connection string and replace `SESSION_SECRET` with a random value of at least 32 characters. Keep `.env` private.
3. Install dependencies and start the server:

   ```sh
   npm install
   npm start
   ```

4. Open <http://localhost:3000>. The app connects to MongoDB and creates its indexes during startup.

## MongoDB data

- `users` stores account credentials, premium status, and the active password-reset token. The reset token hash and one-hour expiry are embedded in the user document so a reset can consume its token and update the password atomically.
- `expenses` stores each user's amount (as Decimal128), description, category, optional note, and creation time. The user-and-date index supports the expense list and recent spending insights.
- `paymentorders` stores Cashfree order details and status.

Expense ownership is enforced on reads and deletes. The leaderboard calculates all-time totals from the expenses collection, avoiding a separately maintained total that could drift from expense records.

The MongoDB setup starts a new data store; existing MySQL records are not imported automatically.

## Features

- Signup, login, logout, and session-protected app/API routes.
- Add, list, and delete expenses; available categories are Food, Petrol, Salary, Transport, Shopping, Bills, and Other.
- Gemini category suggestions and 30-day spending insights. Set `GEMINI_API_KEY`; both are optional.
- Premium daily, weekly, and monthly reports with CSV download. Salary entries are treated as income.
- Cashfree sandbox checkout by default. Configure `CASHFREE_API_KEY`, `CASHFREE_API_SECRET`, `CASHFREE_ENV`, `CASHFREE_API_VERSION`, and premium price/currency to enable payment testing.
- Premium members can view the top 10 all-time expense totals.
- One-time password reset links via Brevo. Set `BREVO_API_KEY` and `BREVO_SENDER_EMAIL`; `BREVO_SENDER_NAME` is optional.

## Configuration and deployment

`MONGODB_URI`, `SESSION_SECRET`, `PORT`, `APP_URL`, `PREMIUM_AMOUNT`, `PREMIUM_CURRENCY`, `CASHFREE_ENV`, and `CASHFREE_API_VERSION` are required. The example uses a local MongoDB URI; for Atlas, use the connection string provided by Atlas and allow the app host in the Atlas network access list.

`SESSION_MAX_AGE_MS` defaults to 86400000 (24 hours), and `TRUST_PROXY_HOPS` defaults to `0`. In production, set `NODE_ENV=production`, use an HTTPS `APP_URL`, a strong unique session secret, and production Cashfree credentials/settings before accepting payments. Configure `TRUST_PROXY_HOPS` for the number of trusted reverse proxies in front of the app.

Application, request, provider-error, and uncaught exception/rejection logs are written under `LOG_FILE` (default `logs/app.log`); fatal process errors are also recorded in `logs/exceptions.log`. The `logs/` directory is ignored by Git. Sessions use Express's in-memory store and are lost on restart; use a shared session store before deploying multiple instances.

The login page is `/auth/`, signup is `/auth/signup.html`, and the signed-in app is `/app/`. Payment verification is server-side; only a verified successful Cashfree payment enables premium membership. Password reset responses do not reveal whether an email address is registered.
