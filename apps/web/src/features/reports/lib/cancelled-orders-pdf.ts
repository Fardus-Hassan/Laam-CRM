import type { CancelledOrdersReport, CourierReport } from '@laam/types';
import { jsPDF } from 'jspdf';

import {
  LIGHT_MODE_LOGO_PATH,
  sameOriginPdfAssetUrl,
} from '@/features/brand/lib/pdf-logo';

export type ReasonOrdersPdfInput = {
  report: CancelledOrdersReport;
  brandName: string;
  logoUrl?: string | null;
  generatedAt: Date;
  periodLabel: string;
  reportTitle: string;
  emptyMessage: string;
  groupHeader?: string;
};

export type CancelledOrdersPdfInput = Omit<
  ReasonOrdersPdfInput,
  'reportTitle' | 'emptyMessage' | 'groupHeader'
>;

const PAGE_W = 297;
const PAGE_H = 210;
const MARGIN = 16;
const TABLE_W = PAGE_W - MARGIN * 2;
const ROW_H = 9;
const FOOTER_Y = PAGE_H - 10;
const BRAND = { r: 18, g: 122, b: 59 };
const INK = { r: 28, g: 36, b: 32 };
const MUTED = { r: 90, g: 102, b: 96 };

const COL = {
  serial: MARGIN + 4,
  reason: MARGIN + 28,
  count: PAGE_W - MARGIN - 52,
  percent: PAGE_W - MARGIN - 4,
};

function formatGenerated(date: Date) {
  return new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).format(date);
}

function formatPercent(value: number) {
  return `${value.toFixed(1)}%`;
}

function addressLine(report: ReasonOrdersPdfInput['report']) {
  return [report.organization.address, report.organization.district]
    .map((part) => part.trim())
    .filter(Boolean)
    .join(', ');
}

function contactLine(report: ReasonOrdersPdfInput['report']) {
  return [addressLine(report), report.organization.phone.trim()]
    .filter(Boolean)
    .join('  ·  ');
}

function arrayBufferToBase64(buffer: ArrayBuffer) {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

async function loadBengaliFont(doc: jsPDF) {
  const response = await fetch('/fonts/HindSiliguri-Regular.ttf');
  if (!response.ok) return false;
  const base64 = arrayBufferToBase64(await response.arrayBuffer());
  doc.addFileToVFS('HindSiliguri-Regular.ttf', base64);
  doc.addFont('HindSiliguri-Regular.ttf', 'HindSiliguri', 'normal');
  doc.setFont('HindSiliguri', 'normal');
  return true;
}

async function loadLogo(urls: Array<string | null | undefined>) {
  for (const url of urls) {
    const loaded = await loadOneLogo(url);
    if (loaded) return loaded;
  }
  return null;
}

async function loadOneLogo(url: string | null | undefined) {
  if (!url) return null;
  try {
    const absolute = sameOriginPdfAssetUrl(url);
    const response = await fetch(absolute, { credentials: 'include' });
    if (!response.ok) return null;
    const blob = await response.blob();
    const sourceUrl = URL.createObjectURL(blob);
    try {
      const image = await new Promise<HTMLImageElement>((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () => reject(new Error('Logo failed'));
        img.src = sourceUrl;
      });
      const maxPx = 520;
      const scale = Math.min(1, maxPx / Math.max(image.naturalWidth, 1));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
      return {
        dataUrl: canvas.toDataURL('image/png'),
        format: 'PNG' as const,
        w: canvas.width,
        h: canvas.height,
      };
    } finally {
      URL.revokeObjectURL(sourceUrl);
    }
  } catch {
    return null;
  }
}

function setInk(doc: jsPDF) {
  doc.setTextColor(INK.r, INK.g, INK.b);
}

function setMuted(doc: jsPDF) {
  doc.setTextColor(MUTED.r, MUTED.g, MUTED.b);
}

function drawHeader(
  doc: jsPDF,
  input: ReasonOrdersPdfInput,
  logo: Awaited<ReturnType<typeof loadLogo>>,
) {
  doc.setFillColor(BRAND.r, BRAND.g, BRAND.b);
  doc.rect(0, 0, PAGE_W, 3.2, 'F');

  let y = 12;
  if (logo) {
    const maxH = 18;
    const maxW = 58;
    const scale = Math.min(maxW / logo.w, maxH / logo.h);
    const w = logo.w * scale;
    const h = logo.h * scale;
    doc.addImage(logo.dataUrl, logo.format, (PAGE_W - w) / 2, y, w, h);
    y += h + 5;
  } else {
    setInk(doc);
    doc.setFontSize(15);
    doc.text(input.brandName || input.report.organization.name || 'Report', PAGE_W / 2, y + 6, {
      align: 'center',
    });
    y += 12;
  }

  const contact = contactLine(input.report);
  if (contact) {
    setMuted(doc);
    doc.setFontSize(9.5);
    doc.text(contact, PAGE_W / 2, y, { align: 'center' });
    y += 6;
  }

  doc.setDrawColor(214, 222, 216);
  doc.setLineWidth(0.3);
  doc.line(MARGIN + 36, y, PAGE_W - MARGIN - 36, y);
  y += 8;

  setInk(doc);
  doc.setFontSize(16);
  doc.text(input.reportTitle, PAGE_W / 2, y, { align: 'center' });
  y += 7;

  setMuted(doc);
  doc.setFontSize(10);
  doc.text(
    `Date: ${input.periodLabel}    ·    Generated: ${formatGenerated(input.generatedAt)}`,
    PAGE_W / 2,
    y,
    { align: 'center' },
  );
  y += 8;
  return y;
}

function drawTableHeader(doc: jsPDF, y: number, groupHeader = 'Reason') {
  doc.setFillColor(BRAND.r, BRAND.g, BRAND.b);
  doc.roundedRect(MARGIN, y, TABLE_W, ROW_H, 1.2, 1.2, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(10);
  doc.text('Serial', COL.serial, y + 6);
  doc.text(groupHeader, COL.reason, y + 6);
  doc.text('Count', COL.count, y + 6, { align: 'right' });
  doc.text('Percentage', COL.percent, y + 6, { align: 'right' });
  setInk(doc);
  return y + ROW_H;
}

function drawRow(
  doc: jsPDF,
  y: number,
  cells: { serial: string; reason: string; count: string; percentage: string },
  tone: 'plain' | 'alt' | 'total',
) {
  if (tone === 'total') {
    doc.setFillColor(232, 242, 235);
    doc.rect(MARGIN, y, TABLE_W, ROW_H, 'F');
    doc.setDrawColor(BRAND.r, BRAND.g, BRAND.b);
    doc.setLineWidth(0.4);
    doc.line(MARGIN, y, PAGE_W - MARGIN, y);
  } else if (tone === 'alt') {
    doc.setFillColor(246, 249, 247);
    doc.rect(MARGIN, y, TABLE_W, ROW_H, 'F');
  }

  setInk(doc);
  doc.setFontSize(tone === 'total' ? 10.5 : 10);
  doc.text(cells.serial, COL.serial, y + 6);
  doc.text(cells.reason, COL.reason, y + 6, { maxWidth: 160 });
  doc.text(cells.count, COL.count, y + 6, { align: 'right' });
  doc.text(cells.percentage, COL.percent, y + 6, { align: 'right' });
  return y + ROW_H;
}

function drawFooter(doc: jsPDF, input: ReasonOrdersPdfInput, page: number, pages: number) {
  doc.setDrawColor(214, 222, 216);
  doc.setLineWidth(0.3);
  doc.line(MARGIN, FOOTER_Y - 4, PAGE_W - MARGIN, FOOTER_Y - 4);
  setMuted(doc);
  doc.setFontSize(8.5);
  const brand = input.brandName || input.report.organization.name || 'Laam';
  doc.text(brand, MARGIN, FOOTER_Y);
  doc.text(input.reportTitle, PAGE_W / 2, FOOTER_Y, { align: 'center' });
  doc.text(`Page ${page} of ${pages}`, PAGE_W - MARGIN, FOOTER_Y, { align: 'right' });
}

function ensureSpace(
  doc: jsPDF,
  input: ReasonOrdersPdfInput,
  logo: Awaited<ReturnType<typeof loadLogo>>,
  y: number,
  needed: number,
) {
  if (y + needed <= FOOTER_Y - 8) return y;
  doc.addPage();
  const next = drawHeader(doc, input, logo);
  return drawTableHeader(doc, next, input.groupHeader);
}

export async function buildReasonOrdersPdf(input: ReasonOrdersPdfInput) {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  doc.setProperties({
    title: input.reportTitle,
    subject: input.periodLabel,
    creator: input.brandName || input.report.organization.name || 'Laam',
  });
  const hasFont = await loadBengaliFont(doc);
  if (!hasFont) doc.setFont('helvetica', 'normal');
  const logo = await loadLogo([
    input.logoUrl,
    input.report.organization.logoUrl,
    LIGHT_MODE_LOGO_PATH,
  ]);

  let y = drawHeader(doc, input, logo);
  y = drawTableHeader(doc, y, input.groupHeader);

  const rows = input.report.rows;
  if (rows.length === 0) {
    y = ensureSpace(doc, input, logo, y, ROW_H);
    setMuted(doc);
    doc.setFontSize(10);
    doc.text(input.emptyMessage, PAGE_W / 2, y + 6, {
      align: 'center',
    });
    y += ROW_H;
  }

  rows.forEach((row, index) => {
    y = ensureSpace(doc, input, logo, y, ROW_H);
    y = drawRow(
      doc,
      y,
      {
        serial: String(row.serial),
        reason: row.reason,
        count: String(row.count),
        percentage: formatPercent(row.percentage),
      },
      index % 2 === 0 ? 'plain' : 'alt',
    );
  });

  y = ensureSpace(doc, input, logo, y, ROW_H);
  const totalPercent = input.report.total > 0 ? 100 : 0;
  drawRow(
    doc,
    y,
    {
      serial: '',
      reason: 'Total',
      count: String(input.report.total),
      percentage: formatPercent(totalPercent),
    },
    'total',
  );

  const pages = doc.getNumberOfPages();
  for (let page = 1; page <= pages; page += 1) {
    doc.setPage(page);
    if (hasFont) doc.setFont('HindSiliguri', 'normal');
    drawFooter(doc, input, page, pages);
  }

  return doc.output('blob');
}

export async function buildCancelledOrdersPdf(input: CancelledOrdersPdfInput) {
  return buildReasonOrdersPdf({
    ...input,
    reportTitle: 'Cancelled Orders Report',
    emptyMessage: 'No cancelled orders in this period.',
  });
}

export function reasonOrdersPdfName(prefix: string, from: string, to: string) {
  return from === to ? `${prefix}-${from}.pdf` : `${prefix}-${from}_${to}.pdf`;
}

export function cancelledOrdersPdfName(from: string, to: string) {
  return reasonOrdersPdfName('cancelled-orders-report', from, to);
}

export function cancelledOrdersShareText(periodLabel: string) {
  return `Cancelled Orders Report · ${periodLabel}`;
}

export function onHoldOrdersPdfName(from: string, to: string) {
  return reasonOrdersPdfName('on-hold-orders-report', from, to);
}

export function onHoldOrdersShareText(periodLabel: string) {
  return `On Hold Orders Report · ${periodLabel}`;
}

export async function buildOnHoldOrdersPdf(input: CancelledOrdersPdfInput) {
  return buildReasonOrdersPdf({
    ...input,
    reportTitle: 'On Hold Orders Report',
    emptyMessage: 'No on hold orders in this period.',
  });
}

export function unreachableOrdersPdfName(from: string, to: string) {
  return reasonOrdersPdfName('unreachable-orders-report', from, to);
}

export function unreachableOrdersShareText(periodLabel: string) {
  return `Unreachable Orders Report · ${periodLabel}`;
}

export async function buildUnreachableOrdersPdf(input: CancelledOrdersPdfInput) {
  return buildReasonOrdersPdf({
    ...input,
    reportTitle: 'Unreachable Orders Report',
    emptyMessage: 'No unreachable orders in this period.',
    groupHeader: 'Status',
  });
}

export function courierReportPdfName(from: string, to: string) {
  return reasonOrdersPdfName('courier-report', from, to);
}

export function courierReportShareText(periodLabel: string) {
  return `Courier Report · ${periodLabel}`;
}

export async function buildCourierReportPdf(input: {
  report: CourierReport;
  brandName: string;
  logoUrl?: string | null;
  generatedAt: Date;
  periodLabel: string;
}) {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const reportTitle = 'Courier Report';
  doc.setProperties({
    title: reportTitle,
    subject: input.periodLabel,
    creator: input.brandName || input.report.organization.name || 'Laam',
  });
  const hasFont = await loadBengaliFont(doc);
  if (!hasFont) doc.setFont('helvetica', 'normal');
  const logo = await loadLogo([
    input.logoUrl,
    input.report.organization.logoUrl,
    LIGHT_MODE_LOGO_PATH,
  ]);

  const headerInput: ReasonOrdersPdfInput = {
    report: {
      from: input.report.from,
      to: input.report.to,
      total: input.report.totals.total,
      rows: [],
      organization: input.report.organization,
    },
    brandName: input.brandName,
    logoUrl: input.logoUrl,
    generatedAt: input.generatedAt,
    periodLabel: input.periodLabel,
    reportTitle,
    emptyMessage: '',
  };

  const columns = input.report.columns;
  const courierW = 36;
  const totalW = 18;
  const statusW =
    columns.length > 0 ? (TABLE_W - courierW - totalW) / columns.length : TABLE_W - courierW;
  const statusX = (index: number) => MARGIN + courierW + statusW * (index + 1) - 2;
  const totalX = PAGE_W - MARGIN - 2;
  const cellText = (cell: { count: number; percentage: number } | undefined) =>
    `${cell?.count ?? 0} (${formatPercent(cell?.percentage ?? 0)})`;

  const drawCourierHeader = (y: number) => {
    doc.setFillColor(BRAND.r, BRAND.g, BRAND.b);
    doc.roundedRect(MARGIN, y, TABLE_W, ROW_H, 1.2, 1.2, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(columns.length > 6 ? 7 : 8.5);
    doc.text('Courier', MARGIN + 3, y + 6);
    columns.forEach((column, index) => {
      doc.text(column.label, statusX(index), y + 6, {
        align: 'right',
        maxWidth: Math.max(12, statusW - 2),
      });
    });
    doc.text('Total', totalX, y + 6, { align: 'right' });
    setInk(doc);
    return y + ROW_H;
  };

  const drawCourierRow = (
    y: number,
    label: string,
    counts: Record<string, { count: number; percentage: number }>,
    total: number,
    tone: 'plain' | 'alt' | 'total',
  ) => {
    if (tone === 'total') {
      doc.setFillColor(232, 242, 235);
      doc.rect(MARGIN, y, TABLE_W, ROW_H, 'F');
      doc.setDrawColor(BRAND.r, BRAND.g, BRAND.b);
      doc.setLineWidth(0.4);
      doc.line(MARGIN, y, PAGE_W - MARGIN, y);
    } else if (tone === 'alt') {
      doc.setFillColor(246, 249, 247);
      doc.rect(MARGIN, y, TABLE_W, ROW_H, 'F');
    }
    setInk(doc);
    doc.setFontSize(columns.length > 6 ? 7 : 8.5);
    doc.text(label, MARGIN + 3, y + 6, { maxWidth: courierW - 4 });
    columns.forEach((column, index) => {
      doc.text(cellText(counts[column.slug]), statusX(index), y + 6, {
        align: 'right',
      });
    });
    doc.text(String(total), totalX, y + 6, { align: 'right' });
    return y + ROW_H;
  };

  let y = drawHeader(doc, headerInput, logo);
  y = drawCourierHeader(y);

  if (input.report.rows.length === 0) {
    setMuted(doc);
    doc.setFontSize(10);
    doc.text('No courier orders in this period.', PAGE_W / 2, y + 6, {
      align: 'center',
    });
    y += ROW_H;
  }

  input.report.rows.forEach((row, index) => {
    if (y + ROW_H > FOOTER_Y - 8) {
      doc.addPage();
      y = drawHeader(doc, headerInput, logo);
      y = drawCourierHeader(y);
    }
    y = drawCourierRow(
      y,
      row.courierLabel,
      row.counts,
      row.total,
      index % 2 === 0 ? 'plain' : 'alt',
    );
  });

  if (y + ROW_H > FOOTER_Y - 8) {
    doc.addPage();
    y = drawHeader(doc, headerInput, logo);
    y = drawCourierHeader(y);
  }
  drawCourierRow(
    y,
    'Total',
    input.report.totals.counts,
    input.report.totals.total,
    'total',
  );

  const pages = doc.getNumberOfPages();
  for (let page = 1; page <= pages; page += 1) {
    doc.setPage(page);
    if (hasFont) doc.setFont('HindSiliguri', 'normal');
    drawFooter(doc, headerInput, page, pages);
  }

  return doc.output('blob');
}

export function downloadPdfBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
