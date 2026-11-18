/** Detailed hover copy for Leave / LWP (i) icons. */

export const LEAVE_INFO = {
  lwpGeneral: `Leave Without Pay (LWP): days that do not reduce the leave-type balance (Casual/Sick/etc.). Example: 5-day Casual + 3 LWP → only 2 days are deducted from Casual. Attendance still shows you on leave for all days; the last working days of the request are marked unpaid for payroll.`,

  chargeTable: `Charge table meaning:
• Total — working days in this request (weekends/holidays excluded)
• Paid (balance) — days deducted from the leave type
• LWP — unpaid days (not charged to balance)
LWP is allocated from the end of the leave (last working days) for attendance/payroll.`,

  applyLwp: `Optional expected LWP when applying. Pending balance reserves only the paid portion (Total − LWP), so you can apply even if entitlement is lower than total days — as long as paid days fit. Manager/HR can change LWP on review.`,

  approveLwp: `Set how many days are without pay. Only Paid days hit the leave balance. Clearing the field to 0 removes a prior LWP recommendation. Must be a multiple of 0.5 and ≤ total days.`,

  adjustLwp: `HR can change LWP after approval. Increasing paid days needs available balance; decreasing paid days restores used balance. Attendance unpaid marks update from the new LWP.`,

  bulkLwp: `Optional: apply the same LWP value to every request approved in this bulk action. Leave empty to keep each request’s own LWP (or 0).`,

  balanceUsed: `“Used” counts only paid leave days. LWP never increases used. “Pending” is the paid portion reserved while a request awaits approval.`,

  yearSplit: `If leave crosses Dec→Jan, unpaid (LWP) is carved from the later calendar year first, then earlier years — so current-year balance is preferred for paid days.`,

  printCharge: `This table is the official charge breakdown for the application form. Paid days reduce leave balance; LWP days do not.`,
} as const;
