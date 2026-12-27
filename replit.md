# Royal Midnight — Luxury Black Car Service Platform

## Overview
Full-stack luxury black car service platform for South Florida (FLL, MIA, PBI airports).
Dark midnight/champagne gold branding. Playfair Display headings, Inter body. No emojis.

## Architecture

### Monorepo Structure (pnpm)
- `artifacts/royal-midnight` — React+Vite web application (@workspace/royal-midnight)
- `artifacts/api-server` — Express 5 API server (@workspace/api-server)
- `lib/db` — Drizzle ORM + PostgreSQL schema (@workspace/db)
- `lib/api-spec` — OpenAPI v0.2.0 spec (openapi.yaml)
- `lib/api-client-react` — Generated TanStack React Query hooks (@workspace/api-client-react)
- `lib/api-zod` — Generated Zod validation schemas (@workspace/api-zod)
- `lib/object-storage-web` — Uppy-based presigned URL upload hook (@workspace/object-storage-web)

### Ports
- API server: 8080
- Web app: $PORT (dynamic, ~25848+)
- API base path: /api

## Database (PostgreSQL via Drizzle ORM)

### Tables
- `users` — Passengers, drivers, admins, corporate accounts (has passwordHash for auth)
- `vehicles` — Fleet vehicles by class
- `vehicle_catalog` — Admin-managed vehicle class definitions
- `drivers` — Driver profiles, status, ratings
- `driver_vehicles` — Multi-vehicle assignment per driver
- `driver_locations` — Realtime driver GPS history (Mapbox tracking)
- `driver_warnings` — Accountability warnings issued to drivers
- `booking_driver_blocks` — Scheduling-conflict blocks between drivers and bookings
- `bookings` — Trip bookings with status, pricing, promo codes
- `booking_extras` — Paid extras attached to a booking (pet, car seat, etc.)
- `extra_services` — Catalog of bookable paid extras
- `fixed_routes` — Bidirectional fixed-price hotel/airport routes
- `corporate_accounts` — Corporate billing accounts
- `managed_travelers` — Travelers managed under a corporate account
- `geo_zones` — Service-area geo zones
- `driver_service_zones` — Which geo zones a driver serves
- `saved_addresses` — User saved addresses
- `reviews` — Post-ride reviews
- `support_tickets` — Customer support tickets
- `ticket_messages` — Threaded replies on support tickets (authorRole: admin|passenger)
- `compliance_documents` — Driver-uploaded compliance/onboarding documents
- `legal_acceptances` — Signed legal-agreement acceptance records
- `object_owners` — Ownership mapping for uploaded storage objects
- `password_reset_tokens` — Secure 30-min password reset tokens
- `otp_codes` — One-time codes for phone/email verification
- `sessions` — Auth session tokens
- `notifications` — In-app notifications (system-generated)
- `email_logs` — Sent-email audit log
- `message_events` — Inbound SMS/WhatsApp delivery events (Sent.dm webhook)
- `promo_codes` — Discount codes (percentage or fixed)
- `pricing_rules` — Per-vehicle-class pricing configuration
- `settings` — Key/value platform settings (tax rate, fees, secrets, etc.)
- `social_posts` — Scheduled/published social-media posts
- `user_favorite_drivers` — Passenger's favorited drivers

### DB Commands
```bash
pnpm --filter @workspace/db run push   # Push schema changes
pnpm db:check   # Verify versioned migrations (requires DATABASE_URL)
```

## API Routes

### Auth
- POST /api/auth/register
- POST /api/auth/login
- POST /api/auth/send-otp
- POST /api/auth/verify-otp

### Bookings: /api/bookings (GET/POST), /api/bookings/:id (GET/PATCH/DELETE)
### Vehicles: /api/vehicles (GET/POST), /api/vehicles/:id (GET/PATCH/DELETE)
### Drivers: /api/drivers (GET/POST), /api/drivers/:id (GET/PATCH), /api/drivers/:id/toggle-availability, /api/drivers/:id/earnings
### Users: /api/users (GET/POST), /api/users/:id (GET/PATCH), /api/users/:id/bookings
### Quote: POST /api/quote
### Addresses: /api/addresses (GET/POST), /api/addresses/:id (PATCH/DELETE)
### Reviews: /api/reviews (GET/POST)
### Support: /api/support (GET/POST), /api/support/:id (PATCH), /api/support/:id/messages (GET/POST)
### Auth extras: POST /api/auth/forgot-password, POST /api/auth/reset-password
### Notifications: /api/notifications (GET), /api/notifications/:id/read (PATCH)
### Promos: /api/promos (GET/POST), /api/promos/:id (PATCH/DELETE), POST /api/promos/validate
### Pricing: /api/pricing (GET/POST), /api/pricing/:id (PATCH/DELETE)
### Admin: /api/admin/stats, /api/admin/recent-bookings, /api/admin/revenue, /api/admin/dispatch

## Frontend Pages

### Public Marketing
- `/` — Homepage with booking widget
- `/about` — Brand story and values
- `/services` — Services overview
- `/services/airport-transfers` — Airport transfer specialty
- `/services/hourly-chauffeur` — As-directed chauffeur
- `/services/corporate` — Corporate accounts
- `/services/events` — Weddings/galas/events
- `/pricing` — Transparent pricing tables
- `/contact` — Contact form
- `/faq` — FAQ
- `/terms` — Terms of service
- `/privacy` — Privacy policy
- `/fleet` — Fleet showcase
- `/book` — Booking flow
- `/booking-confirmation` — Confirmation page
- `/track` — Trip tracking

### Passenger Portal (/passenger/*)
- `/passenger/dashboard` — Overview, upcoming rides
- `/passenger/rides` — Ride history
- `/passenger/rides/:id` — Ride detail/receipt
- `/passenger/addresses` — Saved addresses
- `/passenger/profile` — Profile management
- `/passenger/support` — Submit support tickets
- `/passenger/reports` — Passenger-facing reports

### Driver Portal (/driver/*)
- `/driver/dashboard` — Availability toggle, active trips
- `/driver/history` — Completed trips
- `/driver/earnings` — Earnings breakdown
- `/driver/profile` — Profile
- `/driver/onboarding` — Multi-step onboarding
- `/driver/payout` — Payout method/history
- `/driver/stats` — Performance stats
- `/driver/documents` — Compliance document uploads
- `/driver/vehicles` — Assigned/registered vehicles
- `/driver-agreement` — Driver legal agreement acceptance

### Corporate Portal (/corporate/*)
- `/corporate/dashboard` — Overview, upcoming trips, quick book button
- `/corporate/book` — Simplified booking form (no payment, billed to account)
- `/corporate/bookings` — All trips for this corporate account
- `/corporate/profile` — Company info and contact details

### Admin Dashboard (/admin/*)
- `/admin` — KPIs, revenue, recent bookings ("Director's Office")
- `/admin/bookings` — All bookings with filters; corporate bookings show "Corporate" badge
- `/admin/passengers` — Passenger list
- `/admin/drivers` — Driver management
- `/admin/fleet` — Fleet management
- `/admin/dispatch` — Live dispatch board
- `/admin/pricing` — Pricing rules
- `/admin/promos` — Promo code management
- `/admin/support` — Support tickets
- `/admin/reports` — Revenue charts
- `/admin/settings` — System settings + Create Admin + Create Corporate Account sections
- `/admin/payouts` — Driver payout management
- `/admin/geo-zones` — Service-area geo zone management
- `/admin/extras` — Paid extras catalog management
- `/admin/affiliates` — Affiliate/referral management
- `/admin/corporate-accounts` — Corporate account management
- `/admin/driver-app` — Driver app APK distribution page

## Languages (English / Spanish)
- The English text is the key: `tr("Call {0}", phone)`. Components use `const tr = useTr()`; other code imports `tr` from `@/lib/i18n` (web) or `@/i18n` (driver-app-v2).
- Spanish texts: `src/lib/locales/es.json` (web) and `src/i18n/es.json` (driver-app-v2). `es.server.json` holds server messages that carry values. No entry = shown in English.
- `src/lib/i18n.test.ts` fails when a `tr("…")` text has no Spanish entry, in the website or in the app.
- Never compare against translated text, and never translate values sent to the API.
- The choice is saved per device (`rm_language`). Public pages are prerendered in English and switch after loading.
- Emails, SMS, WhatsApp and push notifications are still English only.

## Code Conventions
- Express 5: `res.status().json(); return;` pattern with `Promise<void>` annotations
- Never use `console.log` in server code — use `req.log` or pino logger
- Numeric DB fields (priceQuoted, rating) must be `parseFloat()`'d before returning
- All timestamp fields returned as `.toISOString()` strings
- Generate codegen after any OpenAPI spec changes: `pnpm --filter @workspace/api-spec run codegen`

## Workflows
- `artifacts/api-server: API Server` — Express server on port 8080
- `artifacts/royal-midnight: web` — Vite dev server
- `artifacts/mockup-sandbox: Component Preview Server` — Canvas component previews

## Auth System
- Passwords use bcrypt; legacy hashes are upgraded during login.
- Random session tokens are stored hashed in PostgreSQL; web uses HttpOnly cookies and mobile uses SecureStore.
- `AuthProvider` context (`src/contexts/auth.tsx`) wraps the entire app
- `AuthGuard` component redirects unauthenticated users to /auth/login
- Role-based access: passenger, driver, admin, corporate
- Admin routes protected via `AdminRoute` wrapper in App.tsx (requires role=admin)
- Corporate routes protected via `CorporateRoute` wrapper (requires role=corporate)
- Corporate accounts created by admin only via POST /api/auth/corporate-register
- Navbar shows "SIGN IN" button when logged out; user name dropdown when logged in

## Initial Data
No accounts or sample data are created at startup. See docs/OPERATIONS.md.

## Booking Flow Features
- 3-step booking: Route & Vehicle → Passenger Details → Review & Confirm
- Quote via POST /api/quote
- Promo code validation in Step 3 (useValidatePromo hook)
- Auto-prefills passenger info from auth context if logged in
- Passes promoCode, promoDiscount, userId to createBooking
- Promo codes: ROYAL10 (10% off), WELCOME25 ($25 off), CORPORATE15 (15% off)
