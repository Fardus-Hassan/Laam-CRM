# Laam CRM — Record of Work

**Period:** 25 June 2026 to 8 November 2026  
**Product:** Laam CRM, a multi-tenant operations platform for orders, courier, inventory, HR, and ads  
**Author in git:** Fardus-Hassan (236 of 237 commits; one commit is recorded as `Fardus Hassan`)

This note records what was built, when it landed, and how the main systems work. Dates come from Prisma migrations under `apps/api/prisma/migrations`. Each migration is a dated schema change, so the calendar below is the build history, not a summary of commit titles.

---

## 1. Evidence

| Measure | Count |
|---|---|
| Git commits | 237 (25 June – 8 November) |
| Database migrations | 105 |
| Data models (Prisma) | 119 |
| Schema | 3,155 lines |
| API controllers | 57 |
| Dashboard screens | 134 |
| Order service | `orders.service.ts`, 6,612 lines |
| Automated tests | 64 API specs and 12 Playwright end-to-end specs |
| Diff from the pre-July base | 1,393 files, about 306,200 lines added |

Commits by month. November covers 1–8 November only.

```mermaid
xychart-beta
    title "Commits by month"
    x-axis ["Jun", "Jul", "Aug", "Sep", "Oct", "Nov 1-8"]
    y-axis "Commits" 0 --> 80
    bar [18, 31, 52, 54, 76, 6]
```

Migrations by month. June has commits and no migration; the first schema migration is 19 July.

```mermaid
xychart-beta
    title "Database migrations by month"
    x-axis ["Jul", "Aug", "Sep", "Oct", "Nov 1-8"]
    y-axis "Migrations" 0 --> 40
    bar [32, 17, 35, 16, 5]
```

October is the densest commit month (ads, courier invoice, SMS follow-up). September is the densest migration month (attendance, leave, payroll, employee records). Commit titles are often short (`fix`, `hrm`, `tiktok`). The schema and the screens carry the scope.

---

## 2. What the software is

Laam runs many businesses on one codebase. Every business row is scoped by `organizationId`. One tenant’s orders, customers, stock, and payroll do not appear in another tenant.

```mermaid
flowchart LR
    subgraph clients [Staff and public]
        Web["Next.js dashboard"]
        Kiosk["Leave kiosk"]
        Device["ZKTeco attendance device"]
        Site["WooCommerce-style website"]
    end
    subgraph api [NestJS API]
        Tenant["Tenant middleware"]
        Auth["Auth, OTP, roles"]
        CRM["CRM services"]
    end
    DB[("PostgreSQL")]
    Web --> Tenant
    Kiosk --> Tenant
    Device --> CRM
    Site --> CRM
    Tenant --> Auth
    Auth --> CRM
    CRM --> DB
```

| App | Stack | Role |
|---|---|---|
| Web | Next.js 16, React 19 | Staff dashboard, login, leave kiosk |
| API | NestJS 11 | Business rules, permissions, external services |
| Worker | Node | Background jobs |
| Shared types | Zod (`@laam/types`) | The same payload checks on web and API |

The web app builds on Vercel. The API deploys to a VPS (the deploy workflow uses an SSH action). `TenantMiddleware` resolves the tenant from the request before any CRM handler runs.

---

## 3. What was built, by month

### June — foundation

Repository setup, the Laam name, dashboard structure, roles, and the first order screens. This month produced the monorepo and the UI shell. Live data starts in July.

### July — operations core (32 migrations)

Catalog, purchase, purchase return, mixer and production batch, units of measure. Live order create, lead convert, follow-ups. Pathao booking, Carrybee locations, courier integration status. SMS, order payments, failed orders. Per-organization order statuses. Customers, contacts, suppliers. Chart of accounts. Reports, marketing spend, targets. Tasks, campaigns, automation settings, support tickets, billing. Website order ingest. First incentive hub. Staff login, email OTP through Brevo, and role-based permissions.

### August — order operations, routing, incentive (17 migrations)

Customer statuses, courier phone history, weight and delivery charge, courier inbox read state. Fulfillment warehouse. Courier submit failure stored on the order. Client IP and security blocks. Agent assignment. Stock returned when an order is deleted. Logistic credit and assignment routing. Customer purchase segments. Incentive teams, more than one plan per team, payout PDF. Login page redesign and a tighter layout.

### September — HRM (35 migrations)

Attendance devices (ZKTeco ADMS punches), attendance policy, punch correction, soft-deleted punches. Leave with yearly balance, pending days, an activity log, a manager chain, and a public kiosk. Shift templates, roster, employee roster preferences. Payroll periods, org settings, custom allowances, salary structure. Employee profile, photo, email, career events, assets. Staff product purchases deducted from pay. Pay limited to the employment window. Employee self-service. Incomplete orders and how they were resolved. Landing-page attribution, website auto-sync, ingest log.

### October — ads, courier accounts, automatic SMS (16 migrations)

Meta Ads (location, Conversions API, USD to BDT, audience), TikTok Ads, Google Ads. Courier status placement, Carrybee “returned to merchant”, Pathao courier invoice. A role that sees only orders assigned to that user. Status-based routing rules. SMS follow-up rules and a send log. Late-attendance SMS. Dashboard completion.

### 1–8 November (5 migrations)

Payroll cycle start day. Salary profile working-days rule. Pay items and the salary sheet. Payroll controls and staff loans. Routing that skips disabled members.

---

## 4. How the main systems work

### 4.1 Sign-in and tenant scope

Login is password plus a device check. The auth API covers login, device verification, session, forgot-password (send, resend, verify, reset), password change, and an OTP inbox. A new device requires OTP. Trusted devices and OTP challenges are their own tables (`TrustedDevice`, `OtpChallenge`).

Roles are custom, with permission presets. Pending and Call confirm share one inbox access rule. A role can be limited to orders assigned to that user.

Courier, SMS, website, Meta, TikTok, and Google secrets are not stored in plain text. `credentials-crypto.util.ts` encrypts them with **AES-256-GCM** (a `v1.` prefix, a unique IV, and an auth tag). Screens show a masked value. A security block can stop a phone number or an IP from creating an order.

```mermaid
sequenceDiagram
    participant Staff
    participant Web
    participant API
    participant DB
    Staff->>Web: Email and password
    Web->>API: POST /auth/login
    API->>DB: User, role, trusted device
    alt New device
        API-->>Staff: OTP challenge
        Staff->>API: POST /auth/verify-device
    end
    API-->>Web: Session
    Web->>API: CRM request
    API->>API: Tenant middleware sets organization
    API->>DB: Query filtered by organizationId
```

### 4.2 Orders — one path for a status change

Changing a status does not update a single column and stop. `updateStatus` in `orders.service.ts` applies the stock cut or restock, writes an activity row, and runs courier and SMS side effects on that same path. Deleting an order puts stock back. That behaviour has its own migration and a spec (`orders-restock`).

Each organization defines its own statuses and queues (`OrgOrderStatus`, `OrgOrderQueue`). Routing config decides which agent receives a new order, what a status change should trigger, and that a disabled member is skipped.

Payments are ledger rows (`OrderPayment`), including COD. A paid flag with no row is not how the live path records money.

Failed orders sit apart from the main queue. Incomplete website checkouts are stored, and the field `resolved via` records whether they became a lead or a full order. Website ingest maps the payload, rate-limits the caller, and writes `WebsiteIngestLog`. A bad payload is logged and does not take down the API. Landing-page attribution is saved on the order so ad spend can be compared with Laam sales later.

```mermaid
flowchart TD
    A["Status change request"] --> B{"Permission and org scope"}
    B --> C["updateStatus"]
    C --> D["Write order status"]
    C --> E["Cut or restock inventory"]
    C --> F["Append OrderActivity"]
    C --> G{"Side effects"}
    G --> H["Courier book or sync"]
    G --> I["SMS template or follow-up"]
    G --> J["Meta Conversions API event"]
    D --> K["Queue and agent routing"]
```

### 4.3 Courier

Pathao and Carrybee each have a book path and a status sync. A bulk book calls the same book path as a single order.

`CourierStatusMap` translates the courier’s status into a Laam status. Carrybee’s “returned to merchant” is mapped on its own. Pathao invoices have a separate migration. A failed submit is stored on the order and highlighted in the inbox. `CourierPhoneHistory` shows whether that phone number was delivered or returned before, which the team uses while confirming an order.

```mermaid
flowchart LR
    Order["Order ready to ship"] --> Book["Book path"]
    Book --> Pathao["Pathao"]
    Book --> Carrybee["Carrybee"]
    Pathao --> Sync["Status sync"]
    Carrybee --> Sync
    Sync --> Map["CourierStatusMap"]
    Map --> Laam["Laam order status"]
    Book --> Fail["Submit failure saved on the order"]
```

### 4.4 Inventory and accounts

Products, variants, brands, categories, units and unit conversions, warehouses, lots, stock levels, and stock movements. A purchase can be received in full or in part. Purchase returns, production batches, and mixer recipes are in the schema, including fields to void a batch.

Suppliers link to contacts. Accounting has accounts, journal entries, and journal lines. Reports include marketing spend and performance targets. Catalog and inventory have API specs and Playwright specs (lifecycle, later phases, reports).

### 4.5 Incentive

Teams, plans, slabs, assignments, manual actuals, period runs, and payout lines. Attendance, survey, and channel logs, plus special bonuses. One team can hold more than one plan. Unique keys on a period stop a double payout. The calculation has a unit spec (`incentive-calc`).

### 4.6 HR, attendance, and payroll

This block is the September-to-November build.

The attendance machine posts punches to the `iclock` endpoint (ZKTeco ADMS). A punch can be soft-deleted. A correction request fixes a wrong punch. A late arrival can send SMS (`AttendanceLateSms`).

Leave balance is kept per year. Approval follows a manager chain. The public kiosk is `/leave-kiosk/[slug]`: a fixed link, no staff login.

Roster assignments come from shift templates. An employee can submit roster preferences.

A payroll run moves `draft → approved → paid`. Gross, deductions, incentive, and net are stored as separate totals. A salary profile holds basic, gross, a basic percent, allowances as JSON, a late penalty, and an effective date. The organization sets the cycle start day. Pay items import onto the salary sheet. A staff loan installment is deducted on the payroll run; a cash repayment is a separate source. A product the employee bought is deducted the same way. Days outside the join and exit dates are not paid. Self-service shows the employee their own attendance, roster, leave, and payslip. A profile change is a request row, not a silent edit.

```mermaid
stateDiagram-v2
    [*] --> draft
    draft --> draft: Recalculate salary sheet
    draft --> approved: HR approves
    approved --> paid: Salary paid
    paid --> [*]
```

On calculate, the sheet pulls the salary profile, attendance (late and absence), approved leave, staff product purchases, loan installments, imported incentive, and extra pay items.

### 4.7 Ads

Each network has its own service and sync job.

- **Meta** — campaigns, ad sets, ads, location, audience, a USD to BDT rate, and a server-side Conversions API event when an order converts.
- **TikTok** — campaigns, ad groups, ads, and a real-sales screen.
- **Google** — the same structure: campaigns, ad groups, ads, real sales.

Credentials are encrypted. Settings hold the connection. The ads menu holds the reports. The real-sales screens place Laam orders next to ad spend.

### 4.8 Website orders

`WebsiteStore` keeps each site’s credentials, encrypted. Ingest applies a rate limit and a security check (specs: `website-ingest-rate-limit`, `website-ingest-security`). Auto-sync is a separate utility. Every attempt is an `WebsiteIngestLog` row. Mapping specs cover pulling a district out of a free-text address (`address-location`).

```mermaid
flowchart TD
    Woo["Website checkout"] --> Ingest["Ingest endpoint"]
    Ingest --> Limit{"Rate limit and secret"}
    Limit -->|Rejected| LogOnly["Ingest log only"]
    Limit -->|Accepted| Map["Map phone, address, items"]
    Map --> Dup{"Already in Laam?"}
    Dup -->|Yes| LogDup["Log as duplicate"]
    Dup -->|No| Order["Create order in the org"]
    Order --> Attr["Save landing attribution"]
```

---

## 5. Tests

The 64 API specs sit on the paths where a mistake moves stock or money:

- Order status routing, restock, recovered filter, agent summary
- Pathao and Carrybee sync, courier book errors
- Payroll calculation, pay cycle, pay items, loans
- Attendance day rules, late SMS, roster templates
- Meta ads utilities, incentive calculation
- Website ingest security and rate limit
- Inventory operations, accounting, billing, reports

Playwright covers inventory phases, the hold flow, the incentive hub, attendance, leave, roster, and a UI smoke pass.

Payloads are validated with Zod through `@laam/types`, so the browser and the API reject the same bad body.

---

## 6. Closing

On 25 June the repository was a monorepo shell. By 8 November it was an operations system with eight working areas:

1. Orders, statuses, stock, payments, queues, and agent routing  
2. Pathao and Carrybee booking, status sync, invoices, and phone history  
3. SMS templates, follow-up, and late-attendance SMS  
4. Inventory, purchasing, production, and accounting  
5. Customers, leads, follow-ups, and incentive  
6. HR: machine punches, leave, roster, payroll, loans, and self-service  
7. Meta, TikTok, and Google ads, plus website order ingest  
8. Multi-tenant isolation, roles, OTP, and encrypted credentials  

The 105 migrations are in order: July for orders and courier, August for routing and incentive, September for HR, October for ads and automatic SMS, November for closing the payroll figures. Each step is dated in the repository.
