# Laam CRM — What was built

**From:** 25 June 2026  
**To:** 8 November 2026  
**Built by:** Fardus-Hassan (237 saved updates in the project history)

This note is for readers who do not write code. Each point says what people can do in the software, then one short line on why it matters.

---

## How we know the work is real

The project keeps a dated history. Every saved update has a date and a name. The database also has 105 dated change files. Those dates run from July through November. They cannot be written as one day’s work.

- **237 saved updates** — almost all under the name Fardus-Hassan.
- **105 database changes** — each one is a new piece of the business (orders, salary, ads, and so on).
- **134 screens** — pages staff open in the browser.
- **119 kinds of records** — orders, customers, stock, leave, salary, ads, and the rest.
- **76 automatic checks** — the computer re-runs these so a change does not break stock or salary.

Work by month (November is only 1–8 November):

```mermaid
xychart-beta
    title "Saved updates by month"
    x-axis ["Jun", "Jul", "Aug", "Sep", "Oct", "Nov 1-8"]
    y-axis "Updates" 0 --> 80
    bar [18, 31, 52, 54, 76, 6]
```

| Month | Updates | What that month was for |
|---|---|---|
| June | 18 | Set up the project and the first screens |
| July | 31 | Orders, stock, courier, SMS, customers |
| August | 52 | Who gets which order, incentive, safer delivery |
| September | 54 | Attendance, leave, roster, salary |
| October | 76 | Facebook/Meta, TikTok, Google ads, auto SMS |
| 1–8 November | 6 | Salary cycle, loans, fair order assignment |

---

## What Laam is

Laam is the office system for a sales team that takes orders, sends them by courier, and pays staff.

- **Many companies, one software.** Each company sees only its own orders, stock, and salary.
- **Staff log in.** A new phone or computer asks for a one-time code before it lets them in.
- **Passwords and shop keys stay hidden.** Courier, SMS, and ad-account keys are stored locked. The screen never shows the full key.
- **Every important action leaves a trail.** Status changes, punches, and salary approval are recorded with a time.

---

## What staff can do today

### Orders

- **Take an order** — name, phone, address, products, and amount.
- **Move it through steps** — pending, confirmed, shipped, delivered, returned, and any step the company adds.
- **Give it to an agent** — new orders are shared by rules. A person who is switched off does not get new orders.
- **See only your own orders** — some roles are limited to orders assigned to them.
- **Block a bad number or a bad internet address** — that source cannot place another order.
- **Keep the money record** — cash on delivery and other payments are real entries, not a tick mark.
- **Catch unfinished website orders** — a half-filled checkout is saved, then closed as a lead or a full order.

When someone changes an order step, the software does the linked jobs together: update stock, write a note on the order, and, when needed, call the courier or send an SMS. Stock goes back if the order is removed.

### Courier

- **Book with Pathao or Carrybee** — one order or many orders, same booking path.
- **Pull the latest courier status** — delivered, returned, and “returned to merchant” update the order.
- **See old history of that phone number** — was this customer delivered before, or returned?
- **Keep a failed booking visible** — if Pathao or Carrybee rejects it, the order shows the failure instead of looking shipped.
- **Pathao invoice** — courier charges can be matched later.

### Messages

- **Send SMS from a saved template.**
- **Follow up automatically** — rules decide who gets a message and when. Each send is logged.
- **Text staff who arrive late** — tied to the attendance record.

### Customers and sales

- **Save customers, leads, and follow-ups.**
- **Mark customer type** — the company sets its own labels and purchase groups.
- **Incentive** — teams, plans, slabs, and a payout for the month. One team can have more than one plan. The same month is not paid twice.

### Stock and accounts

- **Products, brands, categories, and pack sizes.**
- **Warehouses and batches** — how many pieces are where.
- **Purchases and returns** — receive all of a purchase, or only part of it.
- **Simple production** — a recipe and a batch, including a cancelled batch.
- **Accounts** — a chart of accounts and journal entries.
- **Reports** — sales targets and ad spend next to results.

### Website

- **A shop site can send orders into Laam.**
- **Too many hits are slowed down** — a bad or noisy connection does not flood the office.
- **Every try is logged** — success, duplicate, or rejected.
- **The ad link is saved** — so a sale can be tied back to the page the customer opened.

### Ads

- **Meta (Facebook and Instagram)** — campaigns, ad sets, ads, and a sale sent back to Meta when an order converts.
- **TikTok** — campaigns, ad groups, ads, and real sales beside spend.
- **Google** — the same kind of view.
- **Dollar spend shown in taka** — a rate is stored so reports are in BDT.

### HR and salary

- **Fingerprint or face machine** — punches come in from a ZKTeco device.
- **Fix a wrong punch** — staff request a correction. A punch can be removed without wiping history.
- **Leave** — balance by year, a manager must approve, and there is a public link (kiosk) so staff can apply without the full office login.
- **Roster** — shift patterns, who works which day, and staff can submit a preference.
- **Salary** — a month (or a custom cycle) is calculated, approved, then marked paid.
- **The sheet includes** — basic pay, allowances, late penalty, attendance, leave, incentive, products the employee bought, and loan installments.
- **Staff loans** — deducted from salary, or recorded as paid back in cash.
- **Self-service** — an employee sees their own attendance, roster, leave, and payslip.
- **Join and exit dates** — days outside the job are not paid.

```mermaid
flowchart LR
    A["Calculate salary"] --> B["Manager approves"]
    B --> C["Marked paid"]
```

---

## Month by month

### June — the shell

- Project created and named Laam.
- First dashboard and order screens.
- Staff roles started.
- Nothing live yet. The real business data starts in July.

### July — daily operations

- Products, stock, purchases, and returns.
- Live orders, leads, and follow-ups.
- Pathao booking and Carrybee areas.
- SMS, payments, and failed orders.
- Customers and suppliers.
- Accounts, reports, tasks, campaigns, support, and billing.
- Orders coming in from a website.
- First version of incentive.
- Login with a one-time code, and permissions by role.

### August — fair assignment and safer shipping

- Customer labels and purchase groups.
- Courier phone history, weight, and delivery charge.
- Warehouse on the order.
- Failed courier booking kept on the order.
- Block list for numbers and internet addresses.
- Orders assigned to an agent.
- Stock returned when an order is deleted.
- Incentive: teams, more than one plan, and a PDF payout.
- Login page redesigned.

### September — HR

- Attendance machine connected.
- Punch correction.
- Leave, with a manager chain and a kiosk link.
- Shifts and roster.
- Salary structure, allowances, and employee profile (photo, email, career, company assets).
- Products bought by staff, deducted from pay.
- Employees can open their own attendance, leave, and payslip.
- Half-finished website orders saved.

### October — ads and automatic messages

- Meta, TikTok, and Google connected.
- A sale can be sent back to Meta.
- Pathao invoice and clearer courier statuses.
- Some staff see only their assigned orders.
- Rules for who receives an order in each status.
- Automatic SMS follow-up.
- SMS when someone is late.
- Main dashboard finished.

### 1–8 November — salary closed properly

- Salary month can start on a chosen day, not only the 1st.
- Extra pay items on the salary sheet.
- Staff loans and repayments.
- Disabled team members are skipped when new orders are handed out.

---

## Short picture of a normal order

```mermaid
flowchart TD
    A["Customer order"] --> B["Agent confirms"]
    B --> C["Stock is reduced"]
    C --> D["Book Pathao or Carrybee"]
    D --> E["Courier status comes back"]
    E --> F["Delivered, returned, or failed"]
    F --> G["SMS if a rule says so"]
```

- The order, the stock, and the courier stay in step.
- If booking fails, the screen shows the failure.
- Payment is stored as its own line.

---

## Closing

From a blank project on 25 June to a working office system on 8 November:

- Orders, stock, and payments
- Pathao and Carrybee
- SMS, including automatic follow-up
- Customers, leads, and incentive
- Website orders
- Meta, TikTok, and Google ads
- Attendance, leave, roster, and salary
- Separate data for each company, with login codes and locked keys

The history is spread across five months. July built the sales desk. August made assignment and courier safer. September built HR. October connected ads and automatic SMS. Early November closed the salary rules.
