# DESIGN.md — UI Design Specification

**Status:** v1.0 · Design input for Google Stitch and the React + Tailwind implementation  
**Authority order:** assessment PDF → `SPEC.md` → `ARCHITECTURE.md` → `AGENTS.md` → this file.  
If this file ever conflicts with those, **they win** and this file must be corrected. This file defines no backend behavior, endpoints, fields, or business rules. Anything the specs do not answer is listed in §12 as a gap, with a clearly marked design default. Nothing is silently invented.

---

## 1. Product and experience principles

**What the product is:** a general-admission event ticketing app. Users browse upcoming events, choose a **quantity of tickets**, and book. They can review and cancel their bookings. Admins manage events and capacity. There is no payment, no seat selection, and no live inventory feed.

**Working brand name:** *Encore* (placeholder, see G6).

| Principle | Design consequence |
|---|---|
| **The server is the authority** (E-7.4) | Every number the UI computes (estimated total, "tickets left") is labeled or phrased as of-last-load. Final totals and outcomes always come from the server response. |
| **Honest about staleness** | No "live" feel. No countdown holds, viewer counts, or animated counters. Availability refreshes after user actions and after any 409. |
| **One clear next action per screen** | One primary button per surface; destructive actions are visually separate and always confirmed. |
| **Quantity, not seats** | Copy says "tickets", never "seats", for users. No seat grids or per-seat visuals anywhere. |
| **Errors are product copy, not stack traces** | Every API error code in SPEC Part D has designed copy and a recovery path (§9). |
| **Distinctive but quiet** | A ticket-stub visual identity with strong typography; no decorative motion that competes with reading prices and dates. |

### 1.1 Scope guardrails (must not appear in any screen)
Seat maps, seat pickers, per-seat or dot-grid visuals · hold/reservation timers · live countdown timers (static relative text computed at render is fine) · "notify me" / reminders / waitlists · live viewer or "N people booking now" indicators · real-time or polling availability, animated live counters · payments, checkout, card forms, promo codes, refunds, "paid" wording · email/SMS/push notifications or "confirmation email sent" claims · QR codes, barcodes, e-ticket/PDF downloads · favorites, sharing, reviews, social features · event images, galleries, descriptions, maps/directions, add-to-calendar · password reset, "forgot password", email verification, profile editing · admin analytics, revenue, attendee lists, admin cancellation of others' bookings · past-event archive · pagination, "load more", infinite scroll (v1) · dark mode and i18n (out of scope for v1).

---

## 2. Actors and permissions

| Actor | How they arrive | Can do | UI treatment |
|---|---|---|---|
| **Visitor** (unauthenticated) | Any URL | Register, log in. Cannot browse events (all event endpoints are protected per the PDF). | Redirected to `/login`. Return path remembered (G9). |
| **User** (`role: user`) | Registers publicly | Browse, search, book, view own bookings, cancel own bookings, sign out | Nav: Events, My Bookings |
| **Admin** (`role: admin`) | Seeded only; no admin sign-up in the UI | Everything a user can (admins may book, U-13) plus create/update/delete events and add capacity | Nav adds **Manage events**; account menu shows an Admin badge |

UI role gating is **cosmetic**. The server enforces (E-7.3). A non-admin opening `/admin/events` sees the Not Authorized state (§6, P13).

---

## 3. Information architecture and navigation

### 3.1 Routes (from ARCHITECTURE §9; no new routes)
| Route | Screen | Access |
|---|---|---|
| `/login` | Sign in | Public (redirect away if already authenticated) |
| `/register` | Create account | Public (same) |
| `/` | Events: browse, search, filter; **Event Sheet** overlay for details and booking | Authenticated |
| `/bookings` | My Bookings | Authenticated |
| `/admin/events` | Manage events; create/edit drawer, add-capacity dialog, delete dialog | Admin |
| `*` | Not Found | Any |

Overlays (Event Sheet, Event Form drawer, dialogs, filter drawer) are **UI state, not routes**.

### 3.2 Navigation structure
| Breakpoint | Pattern |
|---|---|
| **Mobile (< 768px)** | Sticky top bar (wordmark left, account avatar right). **Bottom tab bar** with 2 tabs for users (Events, My Bookings) and 3 for admins (+ Manage). Active tab: filled icon + label + Marigold indicator. Tab bar hides while a sheet/drawer is open. |
| **Tablet/Desktop (≥ 768px)** | Sticky top bar: wordmark, horizontal nav (Events · My Bookings · Manage events if admin), account menu (name, role badge, **Sign out**) on the right. No sidebar (avoids the generic admin-dashboard look). |

Account menu contents: name, email, role badge, Sign out. Nothing else (no profile or settings).

### 3.3 Route guards (UI behavior)
1. App load → **session check** (`GET /api/auth/me`). Show the brand splash (P1) until it resolves. A 401 here is *not an error*: go to `/login` silently.
2. Unauthenticated + protected route → `/login` (remember requested path).
3. Authenticated + `/login` or `/register` → redirect to the landing route (G9).
4. Authenticated non-admin + `/admin/events` → P13 "Not authorized".
5. Any 401 from an API call mid-session → clear auth state, toast "Your session has ended. Please sign in again.", go to `/login`.

---

## 4. Design system

### 4.1 Visual identity: "Ticket stub"
Since events carry **no images or descriptions** (G2), identity comes from typography, color, and form:
- **Stub cards:** event and booking cards are two-part tickets: a colored **poster band** and a white **body**, divided by a **perforation line** (dashed rule) with half-circle **notches** cut into both card edges.
- **Typographic poster:** the poster band shows a very large **day numeral**, month and weekday, over the category's color, with a faint halftone/perforation texture. This replaces photography.
- **Marigold tear accent:** a small Marigold tab (price tag / status flag) is the one recurring bright accent.
- Warm paper background, deep ink text, one saturated violet for actions.

### 4.2 Color tokens (Tailwind theme extension names in `code`)
| Token | Hex | Use |
|---|---|---|
| `ink-900` | `#14111F` | Primary text, top bar, strong surfaces |
| `ink-700` | `#2A2440` | Secondary headings |
| `ink-500` | `#5B5670` | Secondary text (≥ 4.5:1 on paper) |
| `ink-300` | `#A9A5B8` | Disabled text, placeholders (non-essential only) |
| `ink-100` | `#E8E6EF` | Subtle fills, skeletons |
| `paper` | `#FAF7F2` | App background |
| `card` | `#FFFFFF` | Card/sheet surfaces |
| `line` | `#E6E1D8` | Borders, perforations |
| `brand-600` | `#4B2AAD` | **Primary action** (white text ≈ 9:1), links, focus ring |
| `brand-700` | `#3A1F8A` | Primary hover/pressed |
| `brand-50` | `#EEE9FB` | Selected/active tint |
| `marigold-400` | `#F2B01E` | Signature accent (use with `ink-900` text) |
| `success-600` | `#1B7F4D` | Confirmed, success |
| `warning-600` | `#B45309` | "Few left", cautions |
| `danger-600` | `#B42318` | Errors, destructive actions |
| `info-600` | `#4B2AAD` | Info banners (same as brand) |

Designers must verify contrast ≥ 4.5:1 (text) / 3:1 (UI components) for every pairing; never rely on color alone (always pair with icon + text).

### 4.3 Category system (categories are free text, U-4)
| Category (lower-case) | Poster color |
|---|---|
| `concert` | `#A3205E` berry |
| `conference` | `#0B6E75` teal |
| `sports` | `#B8530A` burnt orange |
| `theatre` | `#6B2E8A` plum |
| *any other* | Deterministic pick from a 6-color fallback set (`#475569`, `#5F6B1F`, `#9F1D3D`, `#0E5A8A`, `#7C4A03`, `#2F6B4F`) by hashing the string, so the same category always gets the same color |

Category tag: pill with a small glyph (music note, mic/lectern, ball, mask; generic ticket glyph for others) + capitalized label. Long labels truncate with ellipsis (G13); full text in a tooltip/title.

### 4.4 Typography (Google Fonts; always include system fallbacks)
| Role | Font | Notes |
|---|---|---|
| Display / headings | **Bricolage Grotesque** | Day numerals, page titles, prices in cards |
| UI / body | **Inter** | Labels, body, tables, forms |
| Mono | **JetBrains Mono** | Event codes, booking refs |

Scale (mobile → desktop): Display 40/48 → 56/60 · H1 28 → 36 · H2 22 → 26 · H3 18 · Body 16 · Small 14 · Caption 12. Line height 1.4–1.6 for body. Numbers use tabular figures in prices and tables.

### 4.5 Shape, spacing, elevation
- 4-pt spacing grid. Page gutters 16 (mobile) / 24 (md) / 32 (lg+). Content max width 1200 px.
- Radii: cards 20, sheets 24 (top corners on mobile), buttons 14, inputs 12, pills 999.
- Elevation: cards use a soft 1-level shadow plus 1 px `line` border; sheets/drawers use a stronger shadow plus a scrim (`ink-900` at 50%).
- Minimum touch target 44×44 px.

### 4.6 Iconography
One outline icon set (Lucide matches the stack). 20 px in UI, 16 px inline. Required glyphs: calendar, clock, map-pin (venue label only; no maps), ticket, search, sliders, user, log-out, plus, pencil, trash, check-circle, alert-triangle, info, x, chevron.

### 4.7 Motion
150–200 ms ease-out for hover, press, sheet slide, toast. Skeleton shimmer 1.2 s. **Respect `prefers-reduced-motion`** (disable shimmer and slide, use fades). No motion tied to inventory numbers.

### 4.8 Money, dates, numbers
- Money: `Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' })`, **omit `.00`** when whole (`₹1,499`), show decimals otherwise (`₹1,499.50`). Price `0` renders **"Free"** (and total "Free"). Prices arrive as strings; display only.
- Dates: browser local time zone with a short zone label (e.g. `Sat, 14 Dec · 7:30 PM IST`). Poster band uses day numeral + `DEC` + `SAT`. Venue time zones are not modeled (G14).
- Counts: `en-IN` grouping (`1,00,000`).

### 4.9 Voice and copy
Concise, warm, confident. Say **tickets**, **book**, **cancel booking**, **tickets left**, **Total**. Never: seat, checkout, pay, purchase, refund, order, reserve-for-X-minutes. Admin-facing capacity wording: **"Add capacity"** (maps to `add-seats`).

### 4.10 Accessibility (WCAG 2.1 AA target)
Visible 2 px `brand-600` focus ring (offset 2). Dialogs/sheets: focus trap, Esc closes unless a request is pending, return focus to trigger. Form errors: inline text tied via `aria-describedby`, error summary banner focused on submit failure. Toasts and loading/result changes use `aria-live` (`polite`; errors `assertive`). Status never color-only. Progress bar has text equivalent. Tables have headers; on mobile become labeled cards.

---

## 5. Reusable components

| Component | Purpose | Variants / states | Data / API |
|---|---|---|---|
| **AppShell** | Top bar, nav, content, toast region | mobile/desktop | `AuthContext` |
| **TopBar / BottomTabBar / AccountMenu** | Navigation | role-aware items; active; menu open | role from `/auth/me` |
| **EventCard** | Stub card in the grid | `available`, `few-left`, `sold-out`, `started`, `not_open` (coming soon); loading skeleton; hover/focus | Event |
| **PosterBand** | Category-colored band with date numerals | per category color | `startsAt`, `category` |
| **CategoryTag** | Category pill | known/fallback color | `category` |
| **AvailabilityMeter** | **Continuous** progress bar + text `N of T tickets left` | normal, few-left (warning), sold-out (empty + label) | `seatsAvailable`, `totalSeats` |
| **StatusBadge** | `Confirmed`, `Cancelled`, `Sold out`, `Event started`, `Few left`, `Coming soon`, `Event removed`, `Past event` | color + icon + text (Coming soon uses `brand-50`/`brand-600` tint) | derived |
| **PriceTag** | Marigold price flag; "Free" | default/free | `ticketPrice` |
| **SearchBar** | Name search (maps to `name`) | empty, typing (300 ms debounce), clearable | `GET /api/events/search` |
| **FilterPanel** | Venue, category chips, date range, price range | desktop: inline row/popover; mobile: bottom-sheet drawer with Apply/Reset; invalid state | search params |
| **FilterChips** | Active filter summary, each removable, "Clear all" | | |
| **EventSheet** | Details + ticket selection + confirmation | desktop: centered 2-column dialog (max 880 px); mobile: full-height bottom sheet with sticky footer CTA; states: select, submitting, success, error, ambiguous-failure, read-only (`not_open` / `sold_out` / `started`) | Event, `POST …/book` |
| **QuantityStepper** | − / numeric input / + , bounded `1…seatsAvailable` | default, at-min, at-max, invalid typed value, locked (after ambiguous failure), disabled | local |
| **PriceSummary** | `₹price × N` and **Estimated total** (labeled estimate) | estimating, "Free" | derived |
| **BookingCard** | Stub for a booking | confirmed-upcoming, confirmed-past, cancelled, event-removed | Booking |
| **ConfirmDialog** | Cancel booking, delete event, discard changes | default, pending, error-in-dialog | |
| **FormField / TextInput / MoneyInput / TicketCountInput / DateTimeField / CategoryCombobox** | Forms | default, focus, error, disabled, read-only | |
| **LoadingButton** | All submit actions | idle, pending (spinner + disabled, label changes), disabled | |
| **Banner** | Inline page/form errors and notices | error, warning, info, success | |
| **Toast** | Transient results | success (auto-dismiss 5 s), error (persists until dismissed) | |
| **EmptyState / ErrorState** | Illustration-free (glyph + text + action) | variants per context (§6) | |
| **Skeletons** | Match final layouts | card grid, booking list, admin table | |
| **AdminEventRow / AdminEventCard** | Admin list item (table row ≥ md, card < md) | default, row-busy | Event |
| **EventForm (drawer)** | Create/edit | create, edit, submitting, field errors, banner error, started/locked | `POST`/`PUT /api/events` |
| **AddCapacityDialog** | Increase capacity | default, preview, pending, error | `POST …/add-seats` |
| **NotFound / NotAuthorized** | Route fallbacks | | |

**Single availability function (AGENTS §9, E-9.11):** every component derives state from `getBookingState({ seatsAvailable, startsAt, bookingOpensAt, now })` → `started | not_open | sold_out | available` (evaluated in that precedence). "Few left" is a *presentation* overlay on `available` (G5).

---

## 6. Page specifications

### P1 Session splash
Full-screen `paper` background, centered wordmark with subtle pulse, shown only during the initial `GET /api/auth/me`. If there is no response after 8 s, show "Still trying…" with a Retry button (network-failure state).

### P2 Login `/login`
- **Layout:** desktop split: left = brand panel (ink-900, large display tagline "Find your next night out." placeholder, stub-card motif, **no event data**); right = form card. Mobile: brand header (compact) above the form.
- **Fields:** Email, Password (show/hide toggle). Link: "New here? Create an account". **No "forgot password".**
- **Action:** `LoadingButton` "Sign in" → `POST /api/auth/login`. Success: store auth state (user, CSRF token in memory), go to landing route.
- **States:** *idle*; *validation* (required/email format, inline); *pending* (button disabled, spinner, inputs read-only); *401 INVALID_CREDENTIALS* (banner "Email or password is incorrect."); *429 RATE_LIMITED* ("Too many attempts. Please wait a while and try again."); *403 ORIGIN_NOT_ALLOWED / network / 5xx* (generic banner with retry); *arrived from register* (success banner "Account created. Sign in to continue.", email prefilled); *session expired* (info banner).

### P3 Register `/register`
- **Layout:** same shell as P2.
- **Fields:** Name (1–100), Email, Password (8–72 **bytes**; helper "At least 8 characters"; no strength gimmicks).
- **Action:** "Create account" → `POST /api/auth/register` → 201 → navigate to `/login` with success banner (no session is created, G17).
- **States:** *validation* inline; *409 EMAIL_EXISTS* (field error on email + link "Sign in instead"); *400 VALIDATION_ERROR* (map `details` to fields if present, else banner, G8); *429*; *pending*; network/5xx.
- **No role selector, ever** (E-5.1).

### P4 Events `/` (discovery)
- **Header block:** H1 "Upcoming events", result count, and the search/filter area.
- **Controls:** SearchBar (name) always visible; FilterPanel: venue (text), category chips (the four suggestions + any categories present in the loaded list), date range (from/to; pickers min = today), price range (min/max ₹). Desktop: filter row under the search bar; mobile: "Filters" button (with active count) opens a bottom-sheet drawer with Reset/Apply. Active filters appear as removable chips + "Clear all".
- **Data:** no filters → `GET /api/events`. Any filter → `GET /api/events/search` with `name, venue, category, from, to, minPrice, maxPrice` (AND-combined). Dates convert to inclusive ISO timestamps with offset (start of `from` day, end of `to` day, local). Client-side pre-validation mirrors server 400s (`from > to`, `minPrice > maxPrice`).
- **Sections & Grid:** Events are split into two sections (section titles stored in one constants file):
  1. **"Coming soon"** (top, with count): events in `not_open` state, sorted by `bookingOpensAt` ascending. Hidden when empty.
  2. **"Open for booking"** (below, with count): events in `available` or `sold_out` state, sorted by `startsAt` ascending (sold-out events stay here). Hidden when both sections are empty; when "Coming soon" has events and "Open for booking" is empty, show `"Nothing is on sale yet. Check back when bookings open."` under "Open for booking".
  Grid inside each section: EventCards, 1 col (mobile) / 2 (md) / 3 (lg+).
- **EventCard content:** PosterBand (day numeral/month/weekday), CategoryTag, event name (2-line clamp), venue (1 line), time with zone, PriceTag, AvailabilityMeter + text (or plain text `"N tickets"` with no availability meter for coming-soon), `"Bookings open <date/time with zone>"` row (coming-soon only), event code (mono, caption), primary button.
- **Primary button logic (A-5.5, E-9.11):** `available`/`few-left` → **"Book tickets"** (opens EventSheet). `not_open` → disabled **"Opens <short date>"** (e.g. `"Opens 20 Dec"`). `sold_out` → disabled **"Sold out"**. `started` → disabled **"Event started"**. Whole card is also a secondary target to open the Sheet for details; for coming-soon/sold-out/started cards the Sheet opens read-only with the booking area disabled.
- **States:**
  - *Loading:* 6 skeleton cards (+ disabled search bar).
  - *Empty (no upcoming events at all):* glyph + "No upcoming events yet" + "Check back soon." (admins also see "Create an event" → `/admin/events`).
  - *Empty (filters):* "No events match your filters" + **Clear filters**.
  - *Error:* ErrorState "We couldn't load events" + Retry (network/5xx); 400 from search shows the inline filter error.
  - *Refreshing* (after a booking/409): subtle top progress line; cards keep content.
- Search input shows spinner while debounced request is in flight; previous results stay visible (dimmed) until new results arrive.

### P5 Event Sheet (overlay on `/`): details + ticket selection
There is **no event-detail endpoint or route** (G1). The Sheet is populated from the already-loaded event; it is the "Event Details → Ticket Selection" step in one surface.
- **Left / top (details):** large PosterBand, name (H1), category tag, event code, full date/time with zone, venue, "General admission: no assigned seats" note, AvailabilityMeter with `N of T tickets left`, price per ticket.
- **Right / bottom (selection):** QuantityStepper (default 1, bounded `1…seatsAvailable`), PriceSummary (`₹price × N` → **Estimated total**, with helper "Final total is confirmed when you book."), primary **"Confirm booking · ₹X"** (or "Confirm booking" if Free).
- **Submit:** `POST /api/events/:id/book` `{ tickets }` with a fresh `Idempotency-Key` per intent, regenerated when quantity changes. Button disabled + spinner label "Booking…"; Esc/backdrop/close disabled while pending.
- **States:**
  - *Select (default)*; *invalid quantity* (typed 0, decimal, > available → inline "Choose between 1 and N tickets"; button disabled; never sent); *coming-soon (`not_open`)* (read-only variant: info banner `"Bookings open on <date/time with zone>"`, no quantity stepper, no confirm button, disabled `"Opens <short date>"` indicator); *sold-out/started* (stepper and CTA disabled, message "This event is sold out" / "This event has already started").
  - *Submitting*; *Success* (below); *Idempotent replay (200)* renders the same success.
  - *Ambiguous failure* (no response / timeout / 5xx): Banner "We couldn't confirm whether your booking went through." with **Try again** (same key) and **Check My Bookings**; the stepper is **locked** so the key cannot change and cause a duplicate.
  - *Server rejections (409 EVENT_STARTED / BOOKING_NOT_OPEN / SOLD_OUT / INSUFFICIENT_SEATS):* inline banner with the §9 copy, list refetched; on `BOOKING_NOT_OPEN` show the opening date from `details.bookingOpensAt` and keep the user in the sheet in read-only state; on `SOLD_OUT` / `INSUFFICIENT_SEATS` meter and stepper max update, selection clamps to the new maximum, CTA re-enabled only if still bookable.
  - *404 NOT_FOUND* (event removed): banner "This event is no longer available." → close returns to list (refetched).
  - *400 INVALID_TICKET_COUNT*, *401*, *403 CSRF_INVALID*, *422 IDEMPOTENCY_KEY_REUSED* (shown as generic "Something went wrong. Please try again.", new key), *503* ("Busy right now. Please try again in a moment."): per §9.
- **Success view (booking confirmation), inside the same Sheet:** animated check (reduced-motion safe), "You're booked!", stub-style summary: event name, date/time, venue, tickets × N, price per ticket, **server `totalPrice`**, status **Confirmed**, booked-at, booking ref (G10). If server total ≠ shown estimate: info note "The price changed since you opened this event. Your total is ₹X." Buttons: **View my bookings** (→ `/bookings`, primary) and **Keep browsing** (closes, list already refreshed). Must **not** claim an email was sent.

### P6 My Bookings `/bookings`
- **Header:** H1 "My bookings"; segmented tabs **Upcoming · Past · Cancelled** with counts (client-derived; default Upcoming).
- **Data:** `GET /api/bookings/me` (includes cancelled and removed events). Grouping: *Upcoming* = `confirmed` and event not started; *Past* = `confirmed` and started; *Cancelled* = `cancelled`. Sort: Upcoming by event start asc; others by `bookedAt` desc (G3).
- **BookingCard (stub):** poster band (category color, date numerals), event name, event code, venue, date/time, `N tickets`, price per ticket (price at booking), **Total**, StatusBadge, "Booked <date>", booking ref with copy button; cancelled variant shows `cancelledAt` and muted styling; removed-event variant shows "Event removed" badge (details preserved, E-4.7).
- **Cancel button (A-5.6):** shown only when `confirmed` **and** event not started. Past/started confirmed bookings show a muted "Event started, can't be cancelled" note instead.
- **Cancel flow:** ConfirmDialog "Cancel this booking?" with summary and text "Your N tickets will be released and become available to others. This can't be undone." Buttons **Keep booking** / **Cancel booking** (danger). → `POST /api/bookings/:id/cancel`. Success: dialog closes, toast "Booking cancelled.", card animates to Cancelled tab. No refund language.
- **States:** *Loading* skeleton list; *Empty* per tab (Upcoming: "No upcoming bookings" + **Browse events**; Past: "No past bookings"; Cancelled: "No cancelled bookings"); *Error* with Retry; *Cancel pending* (card shows busy overlay, buttons disabled); *Cancel errors*: 409 ALREADY_CANCELLED (info, refetch), 409 CANCELLATION_CLOSED ("This event has already started, so the booking can't be cancelled."; refetch), 404 (booking not found, refetch), 401, 403 CSRF_INVALID, network/5xx (stay in dialog with Retry).
- Layout: 1 column list (mobile), 2 columns (lg+).

### P7 Manage events `/admin/events` (admin)
- **Header:** H1 "Manage events", primary **New event** button (opens EventForm drawer in create mode), and the same SearchBar (name) optional. Data: `GET /api/events` (upcoming only; admins cannot see past or deleted events, G7).
- **Desktop table (≥ md):** columns: Event (name + mono code + category tag + `"Coming soon · opens <date>"` badge when `not_open`), Date & time, Venue, Price, Capacity (`sold` = `totalSeats − seatsAvailable` derived, meter + `sold / total`), Actions (**Edit**, **Add capacity**, **Delete**). **Mobile:** AdminEventCards with the same fields and an actions menu.
- **Delete affordance:** if derived `sold > 0`, Delete is shown disabled with tooltip "Events with bookings can't be deleted." (UI hint only; the server decides, and 409 is still handled).
- **States:** *Loading* skeleton rows; *Empty* "No upcoming events. Create your first event." + New event; *Error* + Retry; *Row busy* while an action is pending; *Success toasts*: "Event created", "Event updated", "Capacity added", "Event deleted".
- **No analytics, revenue, attendee list, or booking management** (G7).

### P8 Event Form drawer (create / edit)
Desktop: right drawer 520 px with live **preview EventCard** beneath/beside (optional, ≥ lg); mobile: full-screen sheet with sticky footer actions. Sections: **Basics** (Event code, Name, Category combobox with the four suggestions + free text) · **Venue & time** (Venue, Date, Time → one ISO timestamp with offset, local zone shown) · **Booking opening** (`"Open for booking immediately"` toggle — default on in create — vs `"Schedule booking opening"` date + time in local zone) · **Pricing** (Ticket price in ₹) · **Inventory** (*create only*: "Tickets available at launch" → `seatsAvailable`).
- **Create** → `POST /api/events` (sends `bookingOpensAt` only when scheduled); **Edit** → `PUT /api/events/:id` as **full replacement** (all detail fields required, pre-filled; `bookingOpensAt` ALWAYS sent as `null` or ISO). In edit mode Inventory is a **read-only summary** (`seatsAvailable` of `totalSeats`) with the helper "Ticket counts change through Add capacity" and a button that opens P9.
- **Client validation (mirrors server):** code trimmed/auto-uppercased, 3–32 of `A-Z 0-9 - _`; name, venue, category required (max lengths not specified, G13); price ≥ 0, ≤ 2 decimals, ≤ 99,999,999.99; start must be in the future; when scheduled, `bookingOpensAt` must be strictly before `startsAt` (past values allowed); `seatsAvailable` integer ≥ 1 (≤ 10,000,000).
- **Edit notices:** when `sold > 0`: info banner "Existing bookings keep the price they paid. Attendees aren't notified of changes." (true by price snapshot and the no-notification scope).
- **States:** *pristine*; *dirty* (closing prompts discard confirmation); *submitting* (fields read-only, button spinner); *field errors*; *409 EVENT_CODE_EXISTS* (error on code field); *400 VALIDATION_ERROR* (map `details` or banner, G8); *409 EVENT_STARTED* (banner "This event has already started and can't be edited."; form locked); *404* (banner "This event no longer exists."; Close refetches); *403/401/CSRF/5xx* generic. Success closes the drawer, refetches, toasts.

### P9 Add capacity dialog
Shows event name, current `seatsAvailable` / `totalSeats`, a **TicketCountInput** (integer 1–100,000) and a derived preview ("Tickets available: A → A+n · Total capacity: T → T+n"). → `POST /api/events/:id/add-seats` `{ seats }` (field name per API). Errors: 400 VALIDATION_ERROR (inline), 400 SEAT_LIMIT_EXCEEDED ("Total capacity can't exceed 1,00,00,000 tickets", i.e. the SPEC limit of 10,000,000 formatted in en-IN), 409 EVENT_STARTED, 404, 403, network. Success: toast "Capacity added" and the row meter updates from the returned event.

### P10 Delete event dialog
Danger ConfirmDialog: event name + code, "This removes the event from listings. Existing booking history is kept." Requires typing the event code to enable **Delete event**. → `DELETE /api/events/:id` (204). Errors: 409 EVENT_HAS_ACTIVE_BOOKINGS ("This event has confirmed bookings and can't be deleted."), 404 (already gone; refetch), 403, network. Success: toast, row removed after refetch.

### P11 Not Found (`*`) and P13 Not Authorized
Minimal full-page states: glyph, headline, one primary action ("Back to events", or "Back to Manage events" for admins). Not Authorized: "You don't have access to this page."

### P12 Global feedback surfaces
Toast region (top-right desktop; bottom above tab bar on mobile). Offline/network banner at the top of content when requests fail with no response. Session-expired handling per §3.3.

---

## 7. Complete user journeys

Notation: `[Screen]` → action *(endpoint)* → outcome. Branches are indented.

### J1 First-time user: register to first booking
`[Login/Register brand landing]` → **Create an account** → `[Register]` → submit *(POST /api/auth/register)* → 201 → `[Login]` with success banner and prefilled email → **Sign in** *(POST /api/auth/login → cookie + CSRF token)* → `[Events]` *(GET /api/events)* → search/filter *(GET /api/events/search)* → select card → `[Event Sheet: details + quantity]` → **Confirm booking** *(POST /api/events/:id/book)* → `[Success view]` → **View my bookings** → `[My Bookings]` *(GET /api/bookings/me)* shows the booking under Upcoming.
- Branch: EMAIL_EXISTS → inline error + "Sign in instead".
- Branch: INVALID_CREDENTIALS → banner, stay on Login.

### J2 Returning user (session restore)
Open app → `[Splash]` *(GET /api/auth/me)* → 200 → `[Events]` (or requested route). 401 → silent `[Login]`.

### J3 Event discovery and filtering
`[Events]` → type name *(debounced GET /api/events/search?name=…)* → add venue/category/date/price filters *(same endpoint, AND-combined)* → results or **No events match** → **Clear filters** *(GET /api/events)*.
- Invalid ranges (`from > to`, `minPrice > maxPrice`) blocked inline; server 400 shown as filter error.

### J4 Booking, happy path and recoveries
`[Events]` → **Book tickets** → `[Event Sheet]` → set quantity → review estimate → **Confirm booking** *(POST …/book, Idempotency-Key)* → `[Success]` → **View my bookings** / **Keep browsing**.
- Sold out or started while viewing → 409 → banner, refetch, CTA disabled.
- Fewer tickets than chosen → 409 INSUFFICIENT_SEATS → max updates, selection clamps, user re-confirms.
- No response → ambiguous failure → **Try again** (same key, safe) or **Check My Bookings**.
- Session ended → 401 → toast → `[Login]` → return to the original route.
- Event removed → 404 → banner → list refetched.

### J5 Cancel a booking
`[My Bookings › Upcoming]` → **Cancel booking** → `[ConfirmDialog]` → **Cancel booking** *(POST /api/bookings/:id/cancel)* → toast → card moves to `[Cancelled]`.
- ALREADY_CANCELLED / CANCELLATION_CLOSED / 404 → explanatory message, refetch, state corrected.
- Availability on `[Events]` reflects released tickets on next load; no live push.

### J6 Admin: sign in and create an event
`[Login]` (seeded admin) → *(POST /api/auth/login)* → lands on `[Manage events]` (G9) *(GET /api/events)* → **New event** → `[Event Form: create]` → submit *(POST /api/events)* → 201 → drawer closes → list refetched → toast "Event created" → event now visible to users on `[Events]`.
- EVENT_CODE_EXISTS → code field error. Past start → inline validation.

### J7 Admin: edit an event
`[Manage events]` → **Edit** → `[Event Form: edit]` (pre-filled, seats read-only) → **Save changes** *(PUT /api/events/:id)* → toast.
- EVENT_STARTED → locked form with banner. Code collision → field error.

### J8 Admin: inventory management
`[Manage events]` → **Add capacity** → `[Add capacity dialog]` → enter n → **Add capacity** *(POST /api/events/:id/add-seats)* → meter updates, toast.
- Over limit → SEAT_LIMIT_EXCEEDED; started event → EVENT_STARTED.

### J9 Admin: delete an event
`[Manage events]` → **Delete** → `[Delete dialog]` → type code → **Delete event** *(DELETE /api/events/:id)* → toast, row gone.
- `sold > 0` → Delete hinted-disabled; if attempted/stale → 409 EVENT_HAS_ACTIVE_BOOKINGS message.

### J10 Admin as attendee
Admin uses the same `[Events]` → `[Event Sheet]` → book → `[My Bookings]` (U-13). No separate UI.

### J11 Sign out / expiry
Account menu → **Sign out** *(POST /api/auth/logout → 204)* → clear in-memory state → `[Login]`. Expiry mid-session: any 401 → toast → `[Login]`.

---

## 8. Action → API → UI state map

| UI action | Endpoint | Success UI | Error codes handled (§9) |
|---|---|---|---|
| App load | `GET /api/auth/me` | Auth state + CSRF token in memory | 401 → Login (silent) |
| Register | `POST /api/auth/register` | Go to Login with banner | 400, 409 EMAIL_EXISTS, 403 ORIGIN, 429 |
| Sign in | `POST /api/auth/login` | Auth state; redirect | 400, 401 INVALID_CREDENTIALS, 403, 429 |
| Sign out | `POST /api/auth/logout` | Clear state; Login | 403 CSRF/origin (still clear local state) |
| Load events | `GET /api/events` | Grid | 401, network/5xx |
| Search/filter | `GET /api/events/search` | Filtered grid | 400, 401, network |
| Book | `POST /api/events/:id/book` | Success view; list/bookings invalidated | 400 INVALID_TICKET_COUNT, 401, 403 CSRF, 404, 409 ×4 (+ BOOKING_NOT_OPEN), 422, 5xx/503 |
| Load bookings | `GET /api/bookings/me` | Tabs/cards | 401, network |
| Cancel booking | `POST /api/bookings/:id/cancel` | Toast; card to Cancelled | 401, 403, 404, 409 ×2, network |
| Create event | `POST /api/events` | Drawer closes; toast; refetch | 400, 401, 403, 409 EVENT_CODE_EXISTS |
| Update event | `PUT /api/events/:id` | Same | 400, 403, 404, 409 EVENT_STARTED / EVENT_CODE_EXISTS |
| Delete event | `DELETE /api/events/:id` | Toast; refetch | 403, 404, 409 EVENT_HAS_ACTIVE_BOOKINGS |
| Add capacity | `POST /api/events/:id/add-seats` | Meter updates from response; toast | 400 VALIDATION / SEAT_LIMIT_EXCEEDED, 403, 404, 409 EVENT_STARTED |
| *(unused by UI)* | `GET /health` | n/a | n/a |

Every mutating request: `credentials: 'include'`, `X-CSRF-Token`; submit control disabled while pending.

---

## 9. Error and message catalog

| Code / condition | Surface | Copy | Recovery |
|---|---|---|---|
| `VALIDATION_ERROR` 400 | Field errors from `details` if present, else banner | "Please check the highlighted fields." / "Some details look invalid." | Fix and resubmit |
| `INVALID_TICKET_COUNT` 400 | Sheet inline | "Choose a whole number of tickets between 1 and {N}." | Adjust quantity |
| `SEAT_LIMIT_EXCEEDED` 400 | Add-capacity dialog | "That would exceed the maximum capacity of 1,00,00,000 tickets." | Lower amount |
| `UNAUTHENTICATED` 401 (mid-session) | Toast + redirect | "Your session has ended. Please sign in again." | Sign in |
| `INVALID_CREDENTIALS` 401 | Login banner | "Email or password is incorrect." | Retry |
| `FORBIDDEN` 403 | Banner / P13 | "You don't have permission to do that." | Back |
| `CSRF_INVALID` / `ORIGIN_NOT_ALLOWED` 403 | Banner + sign-in action | "We couldn't verify your session. Please sign in again." | Sign in |
| `NOT_FOUND` 404 (event/booking) | Banner in surface | "This event is no longer available." / "We couldn't find that booking." | Refetch/close |
| `EMAIL_EXISTS` 409 | Email field | "An account with this email already exists." + Sign in link | Sign in |
| `EVENT_CODE_EXISTS` 409 | Code field | "That event code is already in use." | Change code |
| `EVENT_STARTED` 409 | Sheet / form / dialog | "This event has already started." | Close |
| `BOOKING_NOT_OPEN` 409 | Sheet | "Bookings for this event haven't opened yet. Opens {date/time with zone}." | Refetch, read-only |
| `SOLD_OUT` 409 | Sheet | "Sorry, this event just sold out." | Back to events |
| `INSUFFICIENT_SEATS` 409 | Sheet | "Only {N} tickets are left. We've updated your selection." | Re-confirm |
| `ALREADY_CANCELLED` 409 | Bookings dialog | "This booking was already cancelled." | Refetch |
| `CANCELLATION_CLOSED` 409 | Bookings dialog | "This event has already started, so the booking can't be cancelled." | Close |
| `EVENT_HAS_ACTIVE_BOOKINGS` 409 | Delete dialog | "This event has confirmed bookings and can't be deleted." | Close |
| `IDEMPOTENCY_KEY_REUSED` 422 | Sheet | "Something went wrong. Please try again." | New key, retry |
| `RATE_LIMITED` 429 | Auth banner | "Too many attempts. Please wait a while and try again." | Wait (G11) |
| 503 (lock/timeout) | Banner | "We're busy right now. Please try again in a moment." | Retry |
| 5xx / network | Banner or ErrorState | "Something went wrong on our side." / "Check your connection and try again." | Retry |

---

## 10. Responsive behavior

| Area | Mobile (360–767) | Tablet (768–1023) | Desktop (≥ 1024) |
|---|---|---|---|
| Navigation | Top bar + bottom tab bar | Top bar with inline nav | Same, wider gutters |
| Events grid | 1 col | 2 cols | 3 cols (max width 1200) |
| Filters | Drawer from bottom | Inline row, wraps | Inline row |
| Event Sheet | Full-height bottom sheet, sticky CTA footer | Centered dialog, stacked | Centered 2-column dialog |
| My Bookings | 1 col; tabs scroll horizontally if needed | 1–2 cols | 2 cols |
| Admin list | Cards with action menu | Table (condensed) | Full table |
| Event Form | Full-screen sheet, sticky footer | Right drawer | Right drawer + live preview |
| Dialogs | Bottom-anchored | Centered | Centered |
| Toasts | Bottom, above tab bar | Top-right | Top-right |

Rules: no horizontal page scroll at 360 px; tables scroll only inside their container if forced; tap targets ≥ 44 px; text never below 14 px except captions; safe-area padding for sticky bars.

---

## 11. Screen inventory (for design generation and implementation checklist)

| # | Screen | Viewports | States to render |
|---|---|---|---|
| 1 | Splash | M | loading, retry |
| 2 | Login | M, D | idle, validation, pending, invalid credentials, rate limited, post-register banner |
| 3 | Register | M, D | idle, validation, email exists |
| 4 | Events (browse) | M, D | loaded (Coming soon + Open for booking), loading, empty, empty open-for-booking, no-results, error |
| 5 | Filters (drawer/row) | M, D | closed, open, active chips, invalid range |
| 6 | Event Sheet: select | M, D | available, few left, invalid qty |
| 7 | Event Sheet: submitting / error | M, D | pending, booking not open, sold out, insufficient, ambiguous failure |
| 8 | Event Sheet: success | M, D | confirmation |
| 9 | Event Sheet: coming soon / sold out / started (read-only) | M | disabled / info banner |
| 10 | My Bookings | M, D | upcoming, past, cancelled, empty, loading |
| 11 | Cancel confirm dialog | M, D | default, pending, error |
| 12 | Manage events | M, D | table/cards, empty, loading, delete hint |
| 13 | Event Form: create | M, D | pristine, field errors |
| 14 | Event Form: edit | D | pre-filled, sold>0 notice, started-locked |
| 15 | Add capacity dialog | D | preview, error |
| 16 | Delete dialog | D | default, blocked |
| 17 | Not Found / Not Authorized | M | both |

---

## 12. Gaps: design-critical information not in the approved specs

These were **not invented**. Each shows the default this design uses so work can proceed. Confirm or correct before implementation.

| ID | Gap | Design default used |
|---|---|---|
| G1 | No `GET /api/events/:id` and no event-detail route. | Event Sheet overlay populated from list data; no deep links to a single event. |
| G2 | Events have no image, description, or poster fields. | Typographic poster band + category colors; no description text anywhere. |
| G3 | Sort order of `GET /events` and `GET /bookings/me` is unspecified. | Client sorts for display (events by `startsAt` asc; bookings per §P6). |
| G4 | All event endpoints are protected, so logged-out users cannot see events. | Login/Register serve as brand landing with **no event data**. |
| G5 | No "few left" threshold defined. | Presentation only: `seatsAvailable ≤ 10% of totalSeats` (min 1). Confirm or remove. |
| G6 | No brand name, logo, or tagline. | Placeholder "Encore" and a placeholder tagline. |
| G7 | No endpoints for per-event bookings, attendees, revenue; admin list excludes past/deleted events (U-10). | Admin UI shows only list-derived data (`sold = totalSeats − seatsAvailable`). |
| G8 | Shape of `details` in `VALIDATION_ERROR` is unspecified. | Map to fields if present; otherwise banner. |
| G9 | Post-login landing route is unspecified (frontend-only). | Return to originally requested route; else user → `/`, admin → `/admin/events`. |
| G10 | No human-friendly booking reference. | Show first 8 chars of booking `id` (mono) with copy-full-id; labeled "Booking ref". |
| G11 | No `Retry-After`/lockout duration for 429. | Generic wait message. |
| G12 | User object fields are not enumerated. | Assume `name`, `email`, `role` are present. |
| G13 | Max lengths for event name/venue/category are unspecified (only user name 1–100). | No hard input limits besides known ones; UI truncates with tooltips. |
| G14 | Venue time zones are not modeled. | Show times in the viewer's zone with a zone label. |
| G15 | Create-over-cap behavior for `seatsAvailable > 10,000,000` has no named error code. | Client blocks it; server error mapped to generic validation display. |
| G16 | CSRF_INVALID recovery UX not specified. | Ask the user to sign in again. |
| G17 | Registration creates no session (SPEC Part D). | Redirect to Login with success banner; no auto-login. |
| G18 | Responses to list endpoints are unpaginated (v1). | Single scrolling list; revisit only if lists grow large. |

---

## 13. Google Stitch prompt (copy everything in the block)

> Note: I have not verified Stitch's current prompt-length limit. If it truncates, split at the line `--- PART 2 ---` and send Part 2 as a follow-up in the same project, restating "same design system".

```text
Design a complete, consistent responsive web app (mobile 390px and desktop 1440px for every screen) for a general-admission EVENT TICKETING product with the working name "Encore". Users book a QUANTITY of tickets for upcoming events. There are NO seats, NO seat maps, NO payments, NO images of events. Treat all screens as one connected product, not separate mockups. Light theme only.

VISUAL IDENTITY ("ticket stub"): warm paper background #FAF7F2, white cards, deep ink text #14111F, secondary text #5B5670, borders #E6E1D8. Primary action color violet #4B2AAD (hover #3A1F8A, tint #EEE9FB). Signature accent marigold #F2B01E with dark ink text, used for price flags and the active-nav indicator. Status: success #1B7F4D, warning #B45309, danger #B42318. Fonts: Bricolage Grotesque for headings, big date numerals and prices; Inter for UI/body; JetBrains Mono for event codes and booking refs. Radii: cards 20px, buttons 14px, inputs 12px, pills full. Soft shadows, generous whitespace, 44px touch targets. Outline icons (Lucide style). Event and booking cards are TICKET STUBS: a colored poster band with a huge day numeral, month and weekday, over a faint halftone texture, joined to a white body by a dashed perforation line with half-circle notches on both edges. Poster band color by category: concert #A3205E, conference #0B6E75, sports #B8530A, theatre #6B2E8A, others slate #475569. No stock photos, no illustrations of people, no generic admin-dashboard look, no sidebar.

NAVIGATION: Desktop: sticky top bar with "Encore" wordmark, links "Events", "My bookings", and (admin only) "Manage events", plus an account menu (name, role badge, Sign out). Mobile: top bar with wordmark and avatar, plus a bottom tab bar (Events, My bookings, and Manage for admins). Keep identical navigation on every logged-in screen.

SCREENS (render each with realistic Indian-market sample data; prices in INR formatted like ₹1,499 or ₹1,499.50; times like "Sat, 14 Dec · 7:30 PM IST"):
1. Login: desktop split layout, left ink-colored brand panel with tagline "Find your next night out." and the stub motif (no event data), right form card with Email, Password (show/hide), primary "Sign in", link "New here? Create an account". No "forgot password". Also show error banner "Email or password is incorrect."
2. Register: same layout; Name, Email, Password (helper "At least 8 characters"), "Create account". Show email-exists inline error with "Sign in instead".
3. Events (home): heading "Upcoming events" with count; search bar (event name); filter row: Venue, category chips (Concert, Conference, Sports, Theatre), date range, price range ₹ min/max; active filter chips with "Clear all". Mobile: Filters button opening a bottom-sheet drawer. Grid of event stub cards (1/2/3 columns). Each card: poster band, category tag, event name, venue, local time, marigold price flag (or "Free"), a continuous availability progress bar with text "128 of 500 tickets left", event code in mono, and a button: "Book tickets", or disabled "Sold out", or disabled "Event started". Include one "Few left" warning card. Also render loading skeleton, "No events match your filters" empty state with "Clear filters", and an error state with Retry.
4. Event Sheet (desktop: centered two-column dialog; mobile: full-height bottom sheet with sticky footer button): left shows poster band, name, category, code, full date/time, venue, a note "General admission, no assigned seats", availability bar. Right shows a quantity stepper (− 2 +), "₹1,499 × 2", "Estimated total ₹2,998" with helper "Final total is confirmed when you book", primary button "Confirm booking · ₹2,998". Render variants: submitting ("Booking…", disabled), inline error "Only 3 tickets are left. We've updated your selection.", sold-out read-only, and an uncertain-network state with "Try again" and "Check My bookings".
5. Booking success (inside the same sheet): check icon, "You're booked!", stub-style summary (event, date/time, venue, tickets, price per ticket, Total, status Confirmed, booking ref), buttons "View my bookings" and "Keep browsing". Do not mention email.
6. My bookings: tabs Upcoming / Past / Cancelled with counts; booking stub cards (poster band, event, venue, date/time, "2 tickets", price each, Total, status badge, "Booked 10 Dec", booking ref with copy). Upcoming cards have a danger-outline "Cancel booking" button; past ones show "Event started, can't be cancelled"; cancelled ones are muted with cancelled date; include an "Event removed" badge variant. Render empty states per tab with "Browse events" button.
7. Cancel confirm dialog: "Cancel this booking?" summary, "Your 2 tickets will be released and become available to others. This can't be undone." Buttons "Keep booking" and danger "Cancel booking". Never mention refunds.

--- PART 2 ---
8. Manage events (admin): heading, primary "New event"; desktop table with columns Event (name, mono code, category tag), Date & time, Venue, Price, Capacity (progress bar + "sold / total"), and actions Edit, Add capacity, Delete; mobile uses stacked cards with an actions menu. Delete is disabled with tooltip "Events with bookings can't be deleted" when tickets are sold. Include loading and empty ("Create your first event") states.
9. Event form drawer (right drawer on desktop with live preview of the event stub card; full-screen sheet on mobile): sections Basics (Event code auto-uppercase, Name, Category combobox suggesting concert/conference/sports/theatre), Venue & time (Venue, Date, Time), Pricing (₹ ticket price), Inventory (create only: "Tickets available at launch"). Edit mode: all fields pre-filled, inventory shown read-only with text "Ticket counts change through Add capacity", note "Existing bookings keep the price they paid." Show field-error state "That event code is already in use." and footer buttons "Cancel" and "Save changes"/"Create event".
10. Add capacity dialog: current "120 of 500 tickets left", number input (1 to 1,00,000), preview "Tickets available 120 → 170", button "Add capacity".
11. Delete dialog: danger style, user must type the event code to enable "Delete event"; also the blocked message "This event has confirmed bookings and can't be deleted."
12. Not found / Not authorized pages and a toast set (success, error).

RULES: Every screen shares the same tokens, components and nav. Primary buttons are violet; destructive actions danger red and always confirmed. Show disabled buttons with a spinner and changed label while submitting. Use the words "tickets", "book", "Total" only; never "seat", "checkout", "pay", "refund". Do NOT add: seat maps or seat pickers, countdown timers, live viewer counts, wishlists, sharing, reviews, QR codes, event photos, descriptions, maps, calendar buttons, payment forms, notifications, profile settings, analytics charts, or pagination. Ensure WCAG AA contrast, visible focus rings, and consistent spacing across all screens.
```

---

## 14. Implementation notes for AGENTS compliance
- Frontend logic extracted from this design (availability state function, estimate math in paise, quantity clamping, filter-to-query mapping, grouping of bookings into tabs, error-code → message map) belongs in `src/lib/` or hooks as pure, unit-tested code, written **Red-first** (AGENTS §2, §9).
- Visual components may be generated from Stitch output, but each commit that includes AI-generated UI code carries the co-author trailer(s) (AGENTS §3), and the generating session is exported raw to `prompts/` (AGENTS §4).
- Generated markup must be reviewed against §1.1 guardrails before commit.
