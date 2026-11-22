import type { LeaveBalance, LeaveRequest } from '@laam/types';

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

function dash(value: string | null | undefined) {
  const t = value?.trim();
  return t ? escapeHtml(t) : '—';
}

function dashClamped(value: string | null | undefined, max = 260) {
  const t = value?.trim();
  if (!t) return '—';
  const cut = t.length > max ? `${t.slice(0, max - 1).trimEnd()}…` : t;
  return escapeHtml(cut);
}

function statusLabel(status: LeaveRequest['status']) {
  if (status === 'approved') return 'Approved';
  if (status === 'rejected') return 'Rejected';
  if (status === 'cancelled') return 'Cancelled';
  if (status === 'pending_manager') return 'Pending — Manager';
  if (status === 'pending') return 'Pending — HR';
  return status;
}

function statusTone(status: LeaveRequest['status']) {
  if (status === 'approved')
    return { bg: '#dcfce7', fg: '#166534', border: '#86efac' };
  if (status === 'rejected')
    return { bg: '#fee2e2', fg: '#991b1b', border: '#fca5a5' };
  if (status === 'cancelled')
    return { bg: '#f3f4f6', fg: '#4b5563', border: '#d1d5db' };
  return { bg: '#fef3c7', fg: '#92400e', border: '#fcd34d' };
}

function formatAppliedOn(iso: string) {
  try {
    return new Intl.DateTimeFormat('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }).format(new Date(iso));
  } catch {
    return iso.slice(0, 10);
  }
}

function field(label: string, value: string, wide = false) {
  return `<div class="field${wide ? ' wide' : ''}">
    <div class="label">${escapeHtml(label)}</div>
    <div class="value">${value}</div>
  </div>`;
}

function checkbox(label: string, checked: boolean) {
  return `<span class="check${checked ? ' on' : ''}">${checked ? '☑' : '☐'} ${escapeHtml(label)}</span>`;
}

export function buildLeaveApplicationHtml(
  request: LeaveRequest,
  org: LeavePrintOrg,
  balances: LeaveBalance[] = [],
): string {
  const primary = org.primaryColor?.trim() || '#127A3B';
  const brandName = org.brandName?.trim() || 'Organization';
  const logo = org.logoUrl ? absoluteUrl(org.logoUrl) : '';
  const tone = statusTone(request.status);
  const addressLine = [org.address, org.district]
    .map((x) => x?.trim())
    .filter(Boolean)
    .join(', ');
  const contactLine = [org.phone, org.email, org.website]
    .map((x) => x?.trim())
    .filter(Boolean)
    .join(' · ');

  const dayPart =
    request.dayPart && request.dayPart !== 'full'
      ? request.dayPart.toUpperCase()
      : 'Full day(s)';

  const typeBlob = `${request.leaveTypeCode || ''} ${request.leaveTypeName || ''}`;
  const isCasual = /\b(casual|cl)\b/i.test(typeBlob);
  const isSick = /\b(sick|sl)\b/i.test(typeBlob);
  const isAnnual = /\b(annual|earned|el)\b/i.test(typeBlob);
  const isOther = !isCasual && !isSick && !isAnnual;
  const leaveTypeChecks = [
    checkbox('Casual (CL)', isCasual),
    checkbox('Sick (SL)', isSick),
    checkbox('Annual / EL', isAnnual),
    checkbox(isOther ? request.leaveTypeName || 'Other' : 'Other', isOther),
  ].join(' ');

  const balanceRows =
    balances.length > 0
      ? balances
          .map((b) => {
            const left = Math.max(
              0,
              (b.entitledDays ?? 0) - (b.usedDays ?? 0) - (b.pendingDays ?? 0),
            );
            return `<tr>
              <td>${escapeHtml(b.leaveTypeName || b.leaveTypeCode || '—')}</td>
              <td class="num">${b.entitledDays ?? 0}</td>
              <td class="num">${b.usedDays ?? 0}</td>
              <td class="num">${b.pendingDays ?? 0}</td>
              <td class="num">${left}</td>
            </tr>`;
          })
          .join('')
      : `<tr><td colspan="5" class="muted">Balance snapshot not attached</td></tr>`;

  const managerFilled =
    request.status === 'approved' ||
    request.status === 'rejected' ||
    Boolean(request.reviewedByUserId);

  const recommendation =
    request.status === 'rejected'
      ? 'Not recommended / Rejected'
      : managerFilled && request.status === 'approved'
        ? 'Recommended / Approved'
        : request.status === 'pending_manager'
          ? 'Awaiting manager'
          : request.status === 'pending'
            ? 'Forwarded to HR'
            : '—';

  const htmlBody = `
  <div class="sheet">
    <div class="page">
      <header class="header">
        <div class="brand">
          ${
            logo
              ? `<img class="logo" src="${escapeHtml(logo)}" alt="${escapeHtml(brandName)}" />`
              : `<div class="logo-fallback">${escapeHtml(brandName.slice(0, 1))}</div>`
          }
          <div>
            <div class="brand-name">${escapeHtml(brandName)}</div>
            ${addressLine ? `<div class="addr">${escapeHtml(addressLine)}</div>` : ''}
            ${contactLine ? `<div class="addr">${escapeHtml(contactLine)}</div>` : ''}
          </div>
        </div>
        <div class="doc-meta">
          <div class="doc-title">Leave Application Form</div>
          <div class="doc-sub">ছুটির আবেদন ফরম</div>
          <div class="status" style="background:${tone.bg};color:${tone.fg};border-color:${tone.border}">
            ${escapeHtml(statusLabel(request.status))}
          </div>
        </div>
      </header>

      <div class="bar">
        <div class="bar-item"><span class="muted">Application date</span><strong>${escapeHtml(formatAppliedOn(request.createdAt))}</strong></div>
        <div class="bar-item"><span class="muted">Request ID</span><strong class="mono">${escapeHtml(request.id.slice(-10).toUpperCase())}</strong></div>
        <div class="bar-item"><span class="muted">Working days</span><strong>${request.days}${request.dayPart && request.dayPart !== 'full' ? ` · ${escapeHtml(dayPart)}` : ''}</strong></div>
      </div>

      <div class="body">
        <section class="section">
          <h2>1. Applicant details <span>/ আবেদনকারীর তথ্য</span></h2>
          <div class="grid">
            ${field('Name / নাম', dash(request.employeeName))}
            ${field('Employee ID / আইডি', dash(request.employeeCode?.trim() || request.devicePin))}
            ${field('Department / বিভাগ', dash(request.department))}
            ${field('Designation / পদবি', dash(request.designation))}
            ${field('Reporting manager / রিপোর্টিং ম্যানেজার', dash(request.managerName))}
            ${field('Joining date / যোগদান', dash(request.joiningDate))}
          </div>
        </section>

        <section class="section">
          <h2>2. Leave details <span>/ ছুটির বিবরণ</span></h2>
          <div class="checks">${leaveTypeChecks}</div>
          <div class="grid">
            ${field('Nature', escapeHtml(request.reasonKind === 'unplanned' ? 'Unplanned / Emergency' : 'Planned'))}
            ${field('From', escapeHtml(request.fromDate))}
            ${field('To', escapeHtml(request.toDate))}
            ${field('Day part', escapeHtml(dayPart))}
            ${field('Last leave taken', dash(request.lastLeaveTakenDate))}
            ${field('Leave type', escapeHtml(request.leaveTypeName))}
            ${field('Reason / কারণ', dashClamped(request.reason, 260), true)}
          </div>
        </section>

        <section class="section">
          <h2>3. Handover &amp; contact <span>/ দায়িত্ব হস্তান্তর ও যোগাযোগ</span></h2>
          <div class="grid">
            ${field('Colleague in charge', dash(request.handoverName))}
            ${field('Colleague designation', dash(request.handoverDesignation))}
            ${field('Colleague mobile', dash(request.handoverMobile))}
            ${field('Address during leave', dash(request.leaveAddress), true)}
            ${field('Emergency contact', dash(request.emergencyName))}
            ${field('Relationship', dash(request.emergencyRelation))}
            ${field('Emergency mobile', dash(request.emergencyMobile))}
          </div>
        </section>

        <section class="section">
          <h2>4. Manager review <span>/ ম্যানেজার সুপারিশ</span></h2>
          <div class="grid">
            ${field('Recommendation', escapeHtml(recommendation))}
            ${field('Manager note', dashClamped(request.reviewNote, 180), true)}
          </div>
          ${
            request.withoutPayDays != null && request.withoutPayDays > 0
              ? `<div class="lwp-box">
            <div class="lwp-row">
              <span class="lwp-label">LWP / Without pay</span>
              <strong>${escapeHtml(String(request.withoutPayDays))} day${
                  request.withoutPayDays === 1 ? '' : 's'
                }</strong>
            </div>
            <div class="lwp-row">
              <span class="lwp-label">Est. salary cut</span>
              <strong>Finalized in payroll (daily rate × LWP)</strong>
            </div>
            <p class="lwp-hint">Paid leave balance is not reduced for LWP days.</p>
          </div>`
              : ''
          }
        </section>

        <section class="section">
          <h2>5. HR balance check <span>/ এইচআর ব্যালেন্স</span></h2>
          <table>
            <thead>
              <tr>
                <th>Leave type</th>
                <th class="num">Entitled</th>
                <th class="num">Used</th>
                <th class="num">Pending</th>
                <th class="num">Left</th>
              </tr>
            </thead>
            <tbody>${balanceRows}</tbody>
          </table>
        </section>

        <section class="section signatures">
          <h2>6. Signatures <span>/ স্বাক্ষর (Name + Employee ID)</span></h2>
          <div class="sig-grid">
            <div class="sig">
              <div class="sig-label">Applicant</div>
              <div class="sig-name">${dash(request.employeeName)}</div>
              <div class="sig-id">Employee ID: ${dash(request.employeeCode?.trim() || request.devicePin)}</div>
              <div class="sig-date">Date: ${escapeHtml(formatAppliedOn(request.createdAt))}</div>
            </div>
            <div class="sig">
              <div class="sig-label">Reviewer / Approver</div>
              <div class="sig-name">${dash(request.reviewedByName)}</div>
              <div class="sig-id">Employee ID: ${dash(request.reviewedByEmployeeCode)}</div>
              <div class="sig-date">Date: ${
                request.reviewedAt
                  ? escapeHtml(formatAppliedOn(request.reviewedAt))
                  : '—'
              }</div>
            </div>
          </div>
        </section>
      </div>

      <footer class="footer">
        Generated from ${escapeHtml(brandName)} CRM · One-page leave application · ${escapeHtml(statusLabel(request.status))}
      </footer>
    </div>
  </div>`;

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>Leave application — ${escapeHtml(request.employeeName)} — ${escapeHtml(brandName)}</title>
  <style>
    :root { --print-primary: ${escapeHtml(primary)}; }
    * { box-sizing: border-box; }
    html, body {
      margin: 0;
      padding: 0;
      background: #fff;
      color: #111;
      font-family: "Segoe UI", "Noto Sans Bengali", system-ui, sans-serif;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    @page { size: A4 portrait; margin: 0; }
    .sheet {
      width: 210mm;
      height: 297mm;
      padding: 9mm 10mm;
      margin: 0 auto;
      background: #fff;
      overflow: hidden;
    }
    .page {
      height: 100%;
      display: flex;
      flex-direction: column;
      transform-origin: top center;
    }
    .header {
      display: flex;
      justify-content: space-between;
      gap: 14px;
      align-items: flex-start;
      border-bottom: 2.5px solid var(--print-primary);
      padding-bottom: 8px;
      flex: 0 0 auto;
    }
    .brand { display: flex; gap: 10px; align-items: center; min-width: 0; }
    .logo { height: 46px; width: auto; max-width: 150px; object-fit: contain; }
    .logo-fallback {
      width: 42px; height: 42px; border-radius: 9px;
      background: var(--print-primary); color: #fff;
      display: flex; align-items: center; justify-content: center;
      font-size: 18px; font-weight: 700;
    }
    .brand-name {
      font-size: 17px; font-weight: 700; color: var(--print-primary);
      letter-spacing: -0.02em;
    }
    .addr { color: #222; font-size: 9.5px; margin-top: 2px; font-weight: 600; }
    .doc-meta { text-align: right; }
    .doc-title { font-size: 15px; font-weight: 700; color: #111; }
    .doc-sub { color: #111; font-size: 11px; margin-top: 2px; font-weight: 700; }
    .status {
      display: inline-block; margin-top: 6px;
      padding: 3px 10px; border-radius: 999px;
      border: 1px solid; font-size: 9.5px; font-weight: 700;
      text-transform: uppercase; letter-spacing: 0.04em;
    }
    .bar {
      display: flex;
      flex-direction: row;
      flex-wrap: nowrap;
      align-items: baseline;
      justify-content: space-between;
      gap: 12px 18px;
      background: #f4f8f5; border: 1px solid #d9e7dd; border-radius: 8px;
      padding: 8px 12px; margin-top: 10px; flex: 0 0 auto;
    }
    .bar-item {
      display: flex;
      flex-direction: row;
      flex-wrap: nowrap;
      align-items: baseline;
      gap: 6px;
      min-width: 0;
      flex: 1 1 0;
    }
    .bar .muted {
      display: inline;
      font-size: 9px;
      text-transform: uppercase;
      letter-spacing: 0.03em;
      color: #555;
      font-weight: 700;
      white-space: nowrap;
    }
    .bar strong {
      font-size: 12px;
      font-weight: 700;
      color: #111;
      white-space: nowrap;
    }
    .lwp-box {
      margin-top: 8px;
      padding: 8px 10px;
      border: 1px solid #f0d9a8;
      background: #fffbeb;
      border-radius: 8px;
    }
    .lwp-row {
      display: flex;
      flex-direction: row;
      align-items: baseline;
      justify-content: space-between;
      gap: 12px;
      font-size: 11px;
    }
    .lwp-row + .lwp-row { margin-top: 4px; }
    .lwp-label { color: #92400e; font-weight: 700; }
    .lwp-hint {
      margin: 6px 0 0;
      font-size: 9.5px;
      color: #78716c;
    }
    .mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; letter-spacing: 0.03em; }
    .body {
      flex: 1 1 auto;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      gap: 8px;
      margin-top: 10px;
      min-height: 0;
    }
    .section { flex: 0 0 auto; }
    .section h2 {
      margin: 0 0 6px;
      font-size: 10.5px;
      font-weight: 800;
      color: var(--print-primary);
      border-bottom: 1.5px solid #c5d8cc;
      padding-bottom: 4px;
      text-transform: uppercase;
      letter-spacing: 0.03em;
    }
    .section h2 span {
      color: #111;
      font-weight: 700;
      text-transform: none;
      letter-spacing: 0;
    }
    .grid {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 8px 12px;
    }
    .field.wide { grid-column: 1 / -1; }
    .label {
      font-size: 9px;
      text-transform: uppercase;
      letter-spacing: 0.03em;
      color: #111;
      font-weight: 700;
      margin-bottom: 3px;
    }
    .value {
      min-height: 18px;
      font-size: 11px;
      font-weight: 600;
      color: #111;
      border-bottom: 1px solid #d7e2db;
      padding: 2px 0 4px;
      line-height: 1.35;
      word-break: break-word;
    }
    .field.wide .value {
      min-height: 34px;
      max-height: 52px;
      overflow: hidden;
    }
    .checks {
      display: flex;
      flex-wrap: wrap;
      gap: 8px 14px;
      margin-bottom: 8px;
      font-size: 10.5px;
      font-weight: 700;
      color: #111;
    }
    .check.on { color: var(--print-primary); font-weight: 800; }
    table { width: 100%; border-collapse: collapse; }
    th, td { border: 1px solid #cfdcd5; padding: 5px 7px; text-align: left; }
    th {
      background: var(--print-primary);
      color: #fff;
      font-size: 9px;
      text-transform: uppercase;
      font-weight: 700;
      letter-spacing: 0.02em;
    }
    td { font-size: 10.5px; font-weight: 600; color: #111; }
    td.num, th.num { text-align: right; font-variant-numeric: tabular-nums; }
    td.muted { color: #333; text-align: center; font-weight: 600; }
    .sig-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
    .sig {
      border: 1px dashed #a9c4b4;
      border-radius: 8px;
      padding: 10px 12px;
      min-height: 72px;
      background: #fbfdfc;
    }
    .sig-label {
      font-size: 9px;
      text-transform: uppercase;
      color: #111;
      font-weight: 700;
      letter-spacing: 0.03em;
    }
    .sig-name { margin-top: 6px; font-size: 12.5px; font-weight: 700; color: #111; }
    .sig-id, .sig-date { margin-top: 2px; font-size: 10px; color: #111; font-weight: 600; }
    .footer {
      margin-top: 8px;
      padding-top: 6px;
      border-top: 1px solid #d0d8d3;
      color: #222;
      font-size: 9px;
      font-weight: 600;
      text-align: center;
      flex: 0 0 auto;
    }
    @media print {
      html, body { width: 210mm; height: 297mm; overflow: hidden; }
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
        // Fit exactly inside the A4 sheet: scale down only if needed.
        const available = sheet.clientHeight;
        const content = page.scrollHeight;
        if (available > 0 && content > available) {
          const scale = Math.max(0.78, available / content);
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
