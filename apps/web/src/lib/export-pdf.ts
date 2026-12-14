import type { TableCell } from '@/lib/export-csv';

export type ReportBrand = {
  brandName: string;
  logoUrl?: string | null;
  primaryColor?: string | null;
  /** Shown under the brand name (report title). */
  title: string;
  subtitle?: string;
};

function escapeHtml(value: string) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function cellText(value: TableCell) {
  if (value == null) return '';
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  return String(value);
}

function stem(filename: string) {
  return filename.replace(/\.(csv|xlsx|xls|pdf)$/i, '');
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

function printHtmlDocument(html: string) {
  const iframe = document.createElement('iframe');
  iframe.setAttribute('title', 'Export PDF');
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
      frameWindow.focus();
      frameWindow.print();
    } finally {
      window.setTimeout(cleanup, 1500);
    }
  };
  window.setTimeout(triggerPrint, 400);
}

/**
 * Opens the system print dialog with a branded table report.
 * Choose “Save as PDF” in the dialog to download — same pattern as order invoices.
 */
export function downloadBrandedPdfTable(
  filename: string,
  headers: string[],
  rows: TableCell[][],
  brand: ReportBrand,
) {
  const primary = brand.primaryColor?.trim() || '#127A3B';
  const brandName = brand.brandName?.trim() || 'Report';
  const title = brand.title?.trim() || stem(filename);
  const logo = brand.logoUrl ? absoluteUrl(brand.logoUrl) : '';
  const generated = new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).format(new Date());

  const headerCells = headers
    .map((h) => `<th>${escapeHtml(h)}</th>`)
    .join('');
  const bodyRows = rows
    .map(
      (row) =>
        `<tr>${headers
          .map((_, i) => {
            const raw = cellText(row[i]);
            const isNum =
              typeof row[i] === 'number' ||
              (/^-?\d+(\.\d+)?$/.test(raw) && raw.length < 18);
            return `<td class="${isNum ? 'num' : ''}">${escapeHtml(raw)}</td>`;
          })
          .join('')}</tr>`,
    )
    .join('');

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(title)} — ${escapeHtml(brandName)}</title>
  <style>
    :root { --print-primary: ${escapeHtml(primary)}; }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 20px;
      font-family: "Segoe UI", system-ui, -apple-system, sans-serif;
      color: #111;
      background: #fff;
      font-size: 11px;
      line-height: 1.4;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    @page { size: A4 landscape; margin: 10mm; }
    .header {
      display: flex;
      justify-content: space-between;
      gap: 16px;
      align-items: flex-start;
      border-bottom: 2px solid var(--print-primary);
      padding-bottom: 12px;
      margin-bottom: 14px;
    }
    .brand { display: flex; gap: 12px; align-items: center; min-width: 0; }
    .logo { height: 42px; width: auto; max-width: 160px; object-fit: contain; }
    .brand-name {
      font-size: 18px;
      font-weight: 700;
      letter-spacing: -0.02em;
      color: var(--print-primary);
    }
    .doc-type { margin: 2px 0 0; color: #555; font-size: 12px; }
    .meta { text-align: right; color: #555; font-size: 11px; }
    .meta strong { color: #111; font-size: 13px; }
    table { width: 100%; border-collapse: collapse; }
    th {
      text-align: left;
      font-size: 9px;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      color: #fff;
      background: var(--print-primary);
      padding: 7px 6px;
      white-space: nowrap;
    }
    td {
      padding: 6px;
      border-bottom: 1px solid #e8ebe9;
      vertical-align: top;
    }
    tr:nth-child(even) td { background: #f7faf8; }
    .num { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
    .footer {
      margin-top: 14px;
      padding-top: 8px;
      border-top: 1px dashed #ccc;
      color: #666;
      font-size: 10px;
      display: flex;
      justify-content: space-between;
      gap: 12px;
    }
  </style>
</head>
<body>
  <div class="header">
    <div class="brand">
      ${
        logo
          ? `<img class="logo" src="${escapeHtml(logo)}" alt="${escapeHtml(brandName)}" />`
          : ''
      }
      <div>
        <div class="brand-name">${escapeHtml(brandName)}</div>
        <p class="doc-type">${escapeHtml(title)}</p>
        ${
          brand.subtitle
            ? `<p class="doc-type">${escapeHtml(brand.subtitle)}</p>`
            : ''
        }
      </div>
    </div>
    <div class="meta">
      <div><strong>${escapeHtml(stem(filename))}</strong></div>
      <div>Generated ${escapeHtml(generated)}</div>
      <div>${rows.length} row${rows.length === 1 ? '' : 's'}</div>
    </div>
  </div>
  <table>
    <thead><tr>${headerCells}</tr></thead>
    <tbody>${bodyRows || `<tr><td colspan="${headers.length || 1}">No data</td></tr>`}</tbody>
  </table>
  <div class="footer">
    <span>${escapeHtml(brandName)} · branded export</span>
    <span>Use “Save as PDF” in the print dialog</span>
  </div>
</body>
</html>`;

  printHtmlDocument(html);
}

export type BrandedPdfSection = {
  heading?: string;
  headers: string[];
  rows: TableCell[][];
};

/** Multi-table branded PDF (e.g. payroll + incentive detail). */
export function downloadBrandedPdfSections(
  filename: string,
  sections: BrandedPdfSection[],
  brand: ReportBrand,
) {
  const primary = brand.primaryColor?.trim() || '#127A3B';
  const brandName = brand.brandName?.trim() || 'Report';
  const title = brand.title?.trim() || stem(filename);
  const logo = brand.logoUrl ? absoluteUrl(brand.logoUrl) : '';
  const generated = new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).format(new Date());

  const renderTable = (section: BrandedPdfSection) => {
    const headerCells = section.headers
      .map((h) => `<th>${escapeHtml(h)}</th>`)
      .join('');
    const bodyRows = section.rows
      .map(
        (row) =>
          `<tr>${section.headers
            .map((_, i) => {
              const raw = cellText(row[i]);
              const isNum =
                typeof row[i] === 'number' ||
                (/^-?\d+(\.\d+)?$/.test(raw) && raw.length < 18);
              return `<td class="${isNum ? 'num' : ''}">${escapeHtml(raw)}</td>`;
            })
            .join('')}</tr>`,
      )
      .join('');
    return `
      ${
        section.heading
          ? `<h2 class="section-title">${escapeHtml(section.heading)}</h2>`
          : ''
      }
      <table>
        <thead><tr>${headerCells}</tr></thead>
        <tbody>${
          bodyRows ||
          `<tr><td colspan="${section.headers.length || 1}">No data</td></tr>`
        }</tbody>
      </table>`;
  };

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(title)} — ${escapeHtml(brandName)}</title>
  <style>
    :root { --print-primary: ${escapeHtml(primary)}; }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 20px;
      font-family: "Segoe UI", system-ui, -apple-system, sans-serif;
      color: #111;
      background: #fff;
      font-size: 11px;
      line-height: 1.4;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    @page { size: A4 landscape; margin: 10mm; }
    .header {
      display: flex;
      justify-content: space-between;
      gap: 16px;
      align-items: flex-start;
      border-bottom: 2px solid var(--print-primary);
      padding-bottom: 12px;
      margin-bottom: 14px;
    }
    .brand { display: flex; gap: 12px; align-items: center; min-width: 0; }
    .logo { height: 42px; width: auto; max-width: 160px; object-fit: contain; }
    .brand-name {
      font-size: 18px;
      font-weight: 700;
      letter-spacing: -0.02em;
      color: var(--print-primary);
    }
    .doc-type { margin: 2px 0 0; color: #555; font-size: 12px; }
    .meta { text-align: right; color: #555; font-size: 11px; }
    .meta strong { color: #111; font-size: 13px; }
    .section-title {
      margin: 18px 0 8px;
      font-size: 13px;
      color: var(--print-primary);
    }
    table { width: 100%; border-collapse: collapse; margin-bottom: 8px; }
    th {
      text-align: left;
      font-size: 9px;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      color: #fff;
      background: var(--print-primary);
      padding: 7px 6px;
      white-space: nowrap;
    }
    td {
      padding: 6px;
      border-bottom: 1px solid #e8ebe9;
      vertical-align: top;
    }
    tr:nth-child(even) td { background: #f7faf8; }
    .num { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
    .footer {
      margin-top: 14px;
      padding-top: 8px;
      border-top: 1px dashed #ccc;
      color: #666;
      font-size: 10px;
      display: flex;
      justify-content: space-between;
      gap: 12px;
    }
  </style>
</head>
<body>
  <div class="header">
    <div class="brand">
      ${
        logo
          ? `<img class="logo" src="${escapeHtml(logo)}" alt="${escapeHtml(brandName)}" />`
          : ''
      }
      <div>
        <div class="brand-name">${escapeHtml(brandName)}</div>
        <p class="doc-type">${escapeHtml(title)}</p>
        ${
          brand.subtitle
            ? `<p class="doc-type">${escapeHtml(brand.subtitle)}</p>`
            : ''
        }
      </div>
    </div>
    <div class="meta">
      <div><strong>${escapeHtml(stem(filename))}</strong></div>
      <div>Generated ${escapeHtml(generated)}</div>
    </div>
  </div>
  ${sections.map(renderTable).join('\n')}
  <div class="footer">
    <span>${escapeHtml(brandName)} · branded export</span>
    <span>Use “Save as PDF” in the print dialog</span>
  </div>
</body>
</html>`;

  printHtmlDocument(html);
}
