/** Detailed hover copy for Leave / LWP (i) icons. */

export const LEAVE_INFO = {
  lwpGeneral: `Leave Without Pay (LWP): days that do not reduce the leave-type balance (Casual/Sick/etc.). Example: 5-day Casual + 3 LWP → only 2 days are deducted from Casual. Attendance still shows you on leave for all days; the last working days of the request are marked unpaid for payroll.`,

  chargeTable: `LWP notice shows unpaid days and an estimated salary cut (daily rate × LWP). Only non-LWP days reduce the leave-type balance. LWP is allocated from the end of the leave (last working days) for attendance/payroll.`,

  applyLwp: `Employees do not set LWP when applying. Manager/HR may assign LWP on review if balance is short or policy requires unpaid days.`,

  approveLwp: `Set how many days are without pay. Only paid days (Total − LWP) hit the leave balance. Clearing the field to 0 removes LWP. Must be a multiple of 0.5 and ≤ total days. Estimated salary cut is finalized in payroll.`,

  adjustLwp: `HR can change LWP after approval. Increasing paid days needs available balance; decreasing paid days restores used balance. Attendance unpaid marks update from the new LWP.`,

  bulkLwp: `Optional: apply the same LWP value to every request approved in this bulk action. Leave empty to keep each request’s own LWP (or 0).`,

  balanceUsed: `“Used” counts only paid leave days. LWP never increases used. “Pending” is the paid portion reserved while a request awaits approval.`,

  yearSplit: `If leave crosses Dec→Jan, unpaid (LWP) is carved from the later calendar year first, then earlier years — so current-year balance is preferred for paid days.`,

  printCharge: `When LWP is set, the print form shows unpaid days and that the salary cut is finalized in payroll (daily rate × LWP). Paid days reduce leave balance; LWP days do not.`,
} as const;
