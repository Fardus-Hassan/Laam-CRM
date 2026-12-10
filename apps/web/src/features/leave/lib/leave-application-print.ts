import type { LeaveBalance, LeaveRequest } from '@laam/types';

import {
  LEAVE_POLICY_RULES,
  LEAVE_POLICY_TITLE,
} from '@/features/leave/lib/leave-info-copy';

export type LeavePrintOrg = {
  brandName: string;
  logoUrl?: string | null;
  primaryColor?: string | null;
  email?: string | null;
  phone?: string | null;
  address?: string | null;
  district?: string | null;
  website?: string | null;
};

function escapeHtml(value: string) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function absoluteUrl(url: string) {
  if (!url) return '';
  if (
    url.startsWith('http://') ||
    url.startsWith('https://') ||
    url.startsWith('data:')
  ) {
    return url;
  }
  if (typeof window === 'undefined') return url;
  return new URL(url, window.location.origin).href;
}

function text(value: string | null | undefined) {
  const t = value?.trim();
  return t ? escapeHtml(t) : '';
}

function ymd(iso: string | null | undefined) {
  const t = iso?.trim();
  if (!t) return '';
  return escapeHtml(t.slice(0, 10));
}

function nextDay(iso: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!match) return '';
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  date.setUTCDate(date.getUTCDate() + 1);
  return date.toISOString().slice(0, 10);
}

function clip(value: string | null | undefined, max = 300) {
  const t = value?.trim() ?? '';
  if (!t) return '';
  return escapeHtml(t.length > max ? t.slice(0, max).trimEnd() : t);
}

function box(checked: boolean) {
  return checked ? '☑' : '☐';
}

function num(value: number | null | undefined) {
  if (value == null || Number.isNaN(value)) return '';
  return escapeHtml(String(value));
}

function matchesType(code: string, name: string, kind: 'casual' | 'sick' | 'earned') {
  const blob = `${code} ${name}`.toLowerCase();
  if (kind === 'casual') return /\b(casual|cl)\b/.test(blob);
  if (kind === 'sick') return /\b(sick|sl)\b/.test(blob);
  return /\b(earned|annual|el)\b/.test(blob);
}

export function buildLeaveApplicationHtml(
  request: LeaveRequest,
  org: LeavePrintOrg,
  balances: LeaveBalance[] = [],
): string {
  const logo = org.logoUrl ? absoluteUrl(org.logoUrl) : '';
  const addressLine = [org.address, org.district]
    .map((part) => part?.trim())
    .filter(Boolean)
    .join(', ');

  const isCasual = matchesType(request.leaveTypeCode, request.leaveTypeName, 'casual');
  const isSick = matchesType(request.leaveTypeCode, request.leaveTypeName, 'sick');
  const isEarned = matchesType(request.leaveTypeCode, request.leaveTypeName, 'earned');
  const isOther = !isCasual && !isSick && !isEarned;
  const planned = request.reasonKind !== 'unplanned';
  const lastLeave = request.lastLeaveTakenDate?.trim()
    ? ymd(request.lastLeaveTakenDate)
    : 'Not Taken';
  const unpaid = request.withoutPayDays ?? 0;
  const paid = request.paidDays ?? Math.max(0, request.days - unpaid);
  const managerDone =
    request.status === 'pending' ||
    request.status === 'approved' ||
    request.status === 'rejected' ||
    Boolean(request.reviewedByUserId);
  const recommends =
    request.recommendedDays != null &&
    request.status !== 'rejected' &&
    request.status !== 'cancelled';
  const declines = request.status === 'rejected';
  const hrDecided = request.status === 'approved' || request.status === 'rejected';
  const reason = clip(request.reason, 300);

  const balanceFor = (kind: 'casual' | 'sick' | 'earned') =>
    balances.find((row) =>
      matchesType(row.leaveTypeCode, row.leaveTypeName, kind),
    );

  const appliedFor = (kind: 'casual' | 'sick' | 'earned', selected: boolean) => {
    const fromSplit = request.allocations?.find((row) =>
      matchesType(row.leaveTypeCode, row.leaveTypeName, kind),
    );
    if (fromSplit) return fromSplit.days;
    if (!selected) return null;
    return paid;
  };

  const hrRow = (
    label: string,
    kind: 'casual' | 'sick' | 'earned',
    selected: boolean,
    signature: string,
  ) => {
    const balance = balanceFor(kind);
    const allotted = balance?.entitledDays;
    const taken = balance?.usedDays;
    const left =
      balance == null
        ? null
        : (balance.remainingDays ??
          Math.max(0, (balance.entitledDays ?? 0) - (balance.usedDays ?? 0)));
    const applied = appliedFor(kind, selected);
    const due = left == null ? null : Math.max(0, left - (applied ?? 0));
    return `<tr>
      <td>${escapeHtml(label)}</td>
      <td class="num">${num(allotted)}</td>
      <td class="num">${num(taken)}</td>
      <td class="num">${num(left)}</td>
      <td class="num">${num(applied)}</td>
      <td class="num">${num(due)}</td>
      ${signature}
    </tr>`;
  };

  const htmlBody = `
  <div class="sheet">
    <div class="page">
      <header class="head">
        ${
          logo
            ? `<img class="logo" src="${escapeHtml(logo)}" alt="" />`
            : ''
        }
        ${addressLine ? `<div class="addr">${escapeHtml(addressLine)}</div>` : ''}
        <h1>Leave Application Form</h1>
        <p class="hint">Fill this form correctly to apply for leave.</p>
      </header>

      <table class="form">
        <thead>
          <tr><th colspan="4">To be filled by the applicant</th></tr>
        </thead>
        <tbody>
          <tr>
            <td class="k">Employee name</td>
            <td>${text(request.employeeName)}</td>
            <td class="k">ID no.</td>
            <td>${text(request.employeeCode?.trim() || request.devicePin)}</td>
          </tr>
          <tr>
            <td class="k">Department</td>
            <td>${text(request.department)}</td>
            <td class="k">Designation</td>
            <td>${text(request.designation)}</td>
          </tr>
          <tr>
            <td class="k">Reporting senior / manager / head</td>
            <td>${text(request.managerName)}</td>
            <td class="k">Date</td>
            <td>${ymd(request.createdAt)}</td>
          </tr>
          <tr>
            <td class="k">Leave type</td>
            <td colspan="3" class="checks">
              <span>${box(isCasual)} Casual leave</span>
              <span>${box(isSick)} Sick leave</span>
              <span>${box(isEarned)} Earned leave</span>
              <span>${box(isOther)} Other${isOther && request.leaveTypeName ? ` (${escapeHtml(request.leaveTypeName)})` : ''}</span>
            </td>
          </tr>
          <tr>
            <td class="k">Reason for leave</td>
            <td colspan="3">
              <div class="checks">
                <span>${box(planned)} Planned</span>
                <span>${box(!planned)} Unplanned (sudden need)</span>
              </div>
              ${reason ? `<div class="reason">${reason}</div>` : ''}
            </td>
          </tr>
          <tr>
            <td class="k">Last leave taken</td>
            <td colspan="3">${lastLeave}</td>
          </tr>
          <tr>
            <td class="k">From</td>
            <td>${ymd(request.fromDate)}</td>
            <td class="k">To</td>
            <td>${ymd(request.toDate)}</td>
          </tr>
          ${
            (request.selectedDates?.length ?? 0) > 1
              ? `<tr><td class="k">Selected dates</td><td colspan="3">${request
                  .selectedDates!.map((date) => escapeHtml(date))
                  .join(', ')}</td></tr>`
              : ''
          }
          <tr>
            <td class="k">Leave days</td>
            <td>${escapeHtml(String(request.days))}${
              request.dayPart && request.dayPart !== 'full'
                ? ` · ${escapeHtml(request.dayPart.toUpperCase())}`
                : ''
            }</td>
            <td class="k">Rejoining date</td>
            <td>${escapeHtml(nextDay(request.toDate))}</td>
          </tr>
          <tr>
            <td class="k">Applicant signature</td>
            <td colspan="3">${text(request.employeeName)}${
              request.employeeCode?.trim() || request.devicePin
                ? ` · ${text(request.employeeCode?.trim() || request.devicePin)}`
                : ''
            }</td>
          </tr>
        </tbody>
      </table>

      <table class="form">
        <thead>
          <tr><th colspan="4">Handover and contact</th></tr>
        </thead>
        <tbody>
          <tr>
            <td class="k">Colleague in charge</td>
            <td>${text(request.handoverName)}</td>
            <td class="k">Designation</td>
            <td>${text(request.handoverDesignation)}</td>
          </tr>
          <tr>
            <td class="k">Mobile</td>
            <td colspan="3">${text(request.handoverMobile)}</td>
          </tr>
          <tr>
            <td class="k">Address during leave</td>
            <td colspan="3">${text(request.leaveAddress)}</td>
          </tr>
          <tr>
            <td class="k">Emergency contact</td>
            <td>${text(request.emergencyName)}</td>
            <td class="k">Relationship</td>
            <td>${text(request.emergencyRelation)}</td>
          </tr>
          <tr>
            <td class="k">Emergency mobile</td>
            <td colspan="3">${text(request.emergencyMobile)}</td>
          </tr>
        </tbody>
      </table>

      <table class="form">
        <thead>
          <tr><th colspan="3">To be filled by the reporting senior / manager / head</th></tr>
        </thead>
        <tbody>
          <tr>
            <td class="role">
              <div class="k">Reporting</div>
              <div>${box(request.reportingRole === 'senior')} Senior</div>
              <div>${box(request.reportingRole === 'manager')} Manager</div>
              <div>${box(request.reportingRole === 'head')} Head</div>
              ${
                request.managerReviewerName
                  ? `<div class="gap">${escapeHtml(request.managerReviewerName)}${
                      request.managerReviewerCode
                        ? ` · ${escapeHtml(request.managerReviewerCode)}`
                        : ''
                    }</div>`
                  : ''
              }
            </td>
            <td>
              <div>${box(recommends)} I recommend <strong>${
                recommends
                  ? escapeHtml(String(request.recommendedDays ?? paid))
                  : '____'
              }</strong> day(s)</div>
              <div class="gap">${box(declines)} I do not recommend. Reason: ${declines ? clip(request.reviewNote, 180) || '—' : '____________________'}</div>
              <div class="gap">${box(unpaid > 0)} Can be given without pay <strong>${unpaid > 0 ? escapeHtml(String(unpaid)) : '____'}</strong> day(s)</div>
            </td>
            <td class="sign">
              <div class="k">Signature</div>
              <div class="sign-line">${managerDone ? text(request.managerReviewerName || request.reviewedByName || request.managerName) : ''}</div>
            </td>
          </tr>
        </tbody>
      </table>

      <table class="form hr">
        <thead>
          <tr><th colspan="7">To be filled by the HR department</th></tr>
          <tr>
            <th>Leave type</th>
            <th>Leave allotted</th>
            <th>Leave taken</th>
            <th>Leave balance</th>
            <th>Leave applied for</th>
            <th>Due leave</th>
            <th>HR signature</th>
          </tr>
        </thead>
        <tbody>
          ${hrRow(
            'Casual leave (CL)',
            'casual',
            isCasual,
            `<td class="sign" rowspan="3">${hrDecided ? text(request.reviewedByName) : ''}</td>`,
          )}
          ${hrRow('Sick leave (SL)', 'sick', isSick, '')}
          ${hrRow('Earned leave (EL)', 'earned', isEarned, '')}
        </tbody>
      </table>

      <table class="form">
        <thead>
          <tr><th colspan="3">Approved by</th></tr>
        </thead>
        <tbody>
          <tr>
            <td class="k">Head of HR &amp; Admin</td>
            <td class="checks">
              <span>${box(request.status === 'approved')} Approved</span>
              <span>${box(request.status === 'rejected')} Not approved</span>
            </td>
            <td class="sign">
              <div class="k">Signature</div>
              <div class="sign-line">${hrDecided ? text(request.reviewedByName) : ''}</div>
            </td>
          </tr>
        </tbody>
      </table>

      <section class="rules" lang="bn">
        <h2>${escapeHtml(LEAVE_POLICY_TITLE)}</h2>
        <ul>
          ${LEAVE_POLICY_RULES.map((rule) => `<li>${escapeHtml(rule)}</li>`).join('')}
        </ul>
      </section>
    </div>
  </div>`;

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>Leave application — ${escapeHtml(request.employeeName)}</title>
  <style>
    * { box-sizing: border-box; }
    html, body {
      margin: 0;
      padding: 0;
      background: #fff;
      color: #111;
      font-family: "Nirmala UI", "Segoe UI", system-ui, sans-serif;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    @page { size: A4 portrait; margin: 0; }
    .sheet {
      width: 210mm;
      min-height: 297mm;
      padding: 7mm 8mm 6mm;
      margin: 0 auto;
      background: #fff;
    }
    .page { transform-origin: top center; }
    .head { text-align: center; margin-bottom: 8px; }
    .logo { height: 54px; width: auto; max-width: 150px; object-fit: contain; }
    .addr { margin-top: 3px; font-size: 11px; font-weight: 600; }
    h1 { margin: 6px 0 0; font-size: 18px; letter-spacing: 0.01em; }
    .hint { margin: 2px 0 0; font-size: 11px; }
    table.form {
      width: 100%;
      border-collapse: collapse;
      margin-top: 8px;
    }
    table.form th, table.form td {
      border: 1px solid #222;
      padding: 5px 7px;
      vertical-align: top;
      font-size: 12px;
      line-height: 1.4;
    }
    table.form thead th {
      background: #ececec;
      text-align: center;
      font-size: 12.5px;
      font-weight: 700;
    }
    table.hr thead tr:last-child th {
      background: #f7f7f7;
      font-size: 10.5px;
      font-weight: 700;
      text-align: center;
    }
    td.k {
      width: 24%;
      font-weight: 700;
      background: #fafafa;
    }
    td.num { text-align: center; min-width: 14mm; }
    td.role { width: 28mm; }
    td.sign { width: 38mm; }
    .checks { display: flex; flex-wrap: wrap; gap: 3px 10px; }
    .reason { margin-top: 3px; white-space: pre-wrap; }
    .gap { margin-top: 4px; }
    .sign-line { min-height: 22px; margin-top: 10px; font-weight: 700; }
    .rules { margin-top: 10px; }
    .rules h2 { margin: 0 0 4px; font-size: 13px; }
    .rules ul { margin: 0; padding-left: 18px; }
    .rules li { font-size: 12px; line-height: 1.45; margin: 3px 0; }
    @media print {
      html, body { width: 210mm; }
      .sheet { box-shadow: none; }
    }
  </style>
</head>
<body>${htmlBody}</body>
</html>`;
}

export function printLeaveApplication(
  request: LeaveRequest,
  org: LeavePrintOrg,
  balances: LeaveBalance[] = [],
) {
  const html = buildLeaveApplicationHtml(request, org, balances);
  const iframe = document.createElement('iframe');
  iframe.setAttribute('title', 'Leave application print');
  iframe.style.position = 'fixed';
  iframe.style.left = '-10000px';
  iframe.style.top = '0';
  iframe.style.width = '210mm';
  iframe.style.height = '297mm';
  iframe.style.border = '0';
  iframe.style.opacity = '0';
  iframe.style.pointerEvents = 'none';
  document.body.appendChild(iframe);

  const frameWindow = iframe.contentWindow;
  const frameDocument = iframe.contentDocument ?? frameWindow?.document;
  if (!frameWindow || !frameDocument) {
    iframe.remove();
    throw new Error('Could not create print frame');
  }

  frameDocument.open();
  frameDocument.write(html);
  frameDocument.close();

  const cleanup = () => iframe.remove();
  const triggerPrint = () => {
    try {
      const page = frameDocument.querySelector('.page') as HTMLElement | null;
      const sheet = frameDocument.querySelector('.sheet') as HTMLElement | null;
      if (page && sheet) {
        const available = sheet.clientHeight;
        const content = page.scrollHeight;
        if (available > 0 && content > available) {
          const scale = Math.max(0.72, available / content);
          page.style.transform = `scale(${scale})`;
          page.style.width = `${100 / scale}%`;
        }
      }
      frameWindow.focus();
      frameWindow.print();
    } finally {
      window.setTimeout(cleanup, 1500);
    }
  };

  window.setTimeout(triggerPrint, 450);
}
