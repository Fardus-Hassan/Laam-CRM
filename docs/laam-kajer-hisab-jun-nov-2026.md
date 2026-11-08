# Laam CRM — Work update

**Period:** 25 June 2026 to 8 November 2026  
**Prepared by:** Fardus Hassan

This update lists the work completed on Laam CRM in this period, and what the office can do with it now.

---

## Summary

Laam is the office system for taking orders, sending them by courier, keeping stock, running ads, and paying staff. More than one company can use it. Each company sees only its own data.

| Month | Saved updates | Main work |
|---|---|---|
| June | 18 | Project setup and first screens |
| July | 31 | Orders, stock, courier, SMS, customers |
| August | 52 | Order assignment, incentive, courier follow-up |
| September | 54 | Attendance, leave, roster, salary |
| October | 76 | Meta, TikTok, Google ads, automatic SMS |
| 1–8 November | 6 | Salary cycle, loans, order assignment |

```mermaid
xychart-beta
    title "Work by month"
    x-axis ["Jun", "Jul", "Aug", "Sep", "Oct", "Nov 1-8"]
    y-axis "Updates" 0 --> 80
    bar [18, 31, 52, 54, 76, 6]
```

In this period the system grew to:

- **About 130 office screens**, plus login and the public leave link
- **105 database updates** as new areas were added (orders, salary, ads, and others)
- **76 test files** that run on their own, so stock and salary stay correct after a change

---

## What the office can do now

### Orders

- Take an order with name, phone, address, products, and amount.
- Move it through steps: pending, confirmed, shipped, delivered, returned, or any step the company adds.
- Assign it to an agent. A person who is switched off does not receive new orders.
- Limit some roles to the orders assigned to them.
- Set the company’s own order steps and queues.
- Put an order on hold, then bring it back for follow-up.
- Block a phone number or an internet address.
- Record cash on delivery and other payments as their own payment lines.
- Apply a coupon.
- Save an unfinished website checkout, then close it as a lead or a full order.
- Check the customer’s old courier record before confirming (BD Courier): success and cancel counts from Pathao, Steadfast, RedX, Carrybee, Paperfly, and others. Booking itself is Pathao and Carrybee.

Changing an order step also updates stock and writes a note on the order. Stock is reduced when the order is confirmed. When needed, it books the courier or sends an SMS. Cancelling a booked order cancels the courier parcel as well. If the order is removed, or marked returned, the stock goes back.

### Courier

- Book Pathao or Carrybee, for one order or for many.
- Bring back the latest status: delivered, returned, or returned to the merchant.
- Show the earlier courier history of that phone number.
- Show a failed booking on the order, so it does not look shipped.
- Keep Pathao invoice charges for later matching.
- Open a courier dashboard for bookings and status.

### SMS

- Send a message from a saved template.
- Follow up on a rule. Each send is logged.
- Message a staff member who arrives late, from the attendance record.

### Customers and incentive

- Save customers, leads, and follow-ups.
- Set the company’s own customer labels and purchase groups.
- Run incentive by team, plan, and slab, then pay out for the month.
- One team can have more than one plan.

### Stock and accounts

- Keep products, brands, categories, and pack sizes.
- See stock by warehouse and by batch.
- Adjust stock and reconcile the count.
- Receive a purchase in full or in part, and record a purchase return.
- Run a simple production batch from a recipe, and cancel a batch when needed.
- Keep accounts: income, expenses, ledger, what customers owe, what the company owes, cash and bank, profit and loss, and balance sheet.
- See reports for sales, products, team performance, district sales, and targets.

### Website orders

- Receive orders from the shop website.
- Slow down a connection that sends too many requests.
- Log each try: saved, duplicate, or rejected.
- Save the page link, so the sale can be tied to the ad.

### Ads

- Meta (Facebook and Instagram): campaigns, ad sets, ads, and a sale sent back to Meta when an order converts.
- TikTok: campaigns, ad groups, ads, and sales next to spend.
- Google: the same kind of view.
- For Meta, show dollar spend in taka, using a saved rate.

### Attendance, leave, and salary

- Take punches from a ZKTeco machine.
- Let staff request a correction for a wrong punch.
- Keep leave by year. A manager approves it. Staff can also apply from a public link, without the full office login.
- Build a roster from shift patterns. Staff can submit a preference.
- Calculate salary, approve it, then mark it paid.
- The sheet includes basic pay, allowances, late penalty, attendance, leave, incentive, products the employee bought, and loan installments.
- Record a staff loan as a salary deduction, or as cash paid back.
- Prepare the salary payment list for bank, bKash, Nagad, Rocket, or cash.
- Let an employee open their own attendance, roster, leave, and payslip.
- Skip days outside the join date and the exit date.

```mermaid
flowchart LR
    A["Calculate salary"] --> B["Manager approves"]
    B --> C["Marked paid"]
```

### Login

- Staff sign in with email and password.
- A new phone or computer asks for a one-time code.
- Courier, SMS, and ad-account keys stay hidden on screen.
- Status changes, punches, and salary approval are stored with a time.
- Add users and set what each role can see.
- Set the company name and logo, and arrange the sidebar.
- Recover deleted orders and other records from the recycle bin.
- Use tasks, notifications, support tickets, and follow-ups in the same office.

---

## Work by month

### June

- Set up the project and named it Laam.
- Built the first dashboard and order screens.
- Started staff roles.

### July

- Products, stock, purchases, and returns.
- Live orders, leads, and follow-ups.
- Pathao booking and Carrybee areas.
- SMS, payments, and failed orders.
- Customers and suppliers.
- Accounts, reports, tasks, campaigns, support, and billing.
- Orders from the website.
- First version of incentive.
- Login with a one-time code, and permissions by role.

### August

- Customer labels and purchase groups.
- Courier phone history, weight, and delivery charge.
- Warehouse on the order.
- Failed courier booking kept on the order.
- Block list for phone numbers and internet addresses.
- Orders assigned to an agent.
- Stock returned when an order is removed.
- Incentive teams, more than one plan per team, and a payout PDF.
- Login page updated.

### September

- Attendance machine connected.
- Punch correction.
- Leave, with manager approval and a public apply link.
- Shifts and roster.
- Salary structure, allowances, and the employee profile (photo, email, career, company assets).
- Staff product purchases deducted from pay.
- Employee view for attendance, leave, and payslip.
- Unfinished website orders saved.

### October

- Meta, TikTok, and Google connected.
- A completed sale can be sent back to Meta.
- Pathao invoice and clearer courier statuses.
- Some roles see only their assigned orders.
- Rules for who receives an order in each status.
- Automatic SMS follow-up.
- SMS when someone is late.
- Main dashboard completed.

### 1–8 November

- Salary period can start on a chosen day, not only the 1st.
- Extra pay items on the salary sheet.
- Staff loans and repayments.
- Switched-off team members are left out when new orders are assigned.

---

## How an order moves

```mermaid
flowchart TD
    A["Customer order"] --> B["Agent confirms"]
    B --> C["Stock is reduced"]
    C --> D["Book Pathao or Carrybee"]
    D --> E["Courier status comes back"]
    E --> F["Delivered, returned, or failed"]
    F --> G["SMS if a rule says so"]
```

- Stock, courier, and the order step stay together.
- A failed booking stays visible on the order.
- The payment is stored as its own line.

---

## Completed in this period

- Orders, stock, payments, coupons, and hold follow-up
- Pathao and Carrybee booking, plus a BD Courier customer check
- SMS, including automatic follow-up
- Customers, leads, incentive, tasks, and support
- Reports and accounts
- Website orders
- Meta, TikTok, and Google ads
- Attendance, leave, roster, and salary, including a bank or mobile-wallet payment list
- Separate data for each company, with login, roles, and hidden keys
