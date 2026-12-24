import type {
  AttendanceDailyRow,
  AttendancePeriodSummary,
} from '@laam/types';
import { jsPDF } from 'jspdf';

import {
  LIGHT_MODE_LOGO_PATH,
  sameOriginPdfAssetUrl,
} from '@/features/brand/lib/pdf-logo';
import { downloadStyledExcel } from '@/lib/export-csv';

const TIMEZONE = 'Asia/Dhaka';

export type EmployeeAttendanceExportInput = {
  employeeName: string;
  employeeCode: string;
  department?: string | null;
  designation?: string | null;
  from: string;
  to: string;
  rows: AttendanceDailyRow[];
  summary?: AttendancePeriodSummary | null;
  brandName: string;
  logoUrl?: string | null;
};

type Tone = 'text' | 'present' | 'late' | 'absent' | 'leave' | 'unpaid' | 'off';

function xmlDate(ymd: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd);
  if (!match) return ymd;
  return `${match[3]}/${match[2]}/${match[1]}`;
}

function weekday(ymd: string) {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: TIMEZONE,
    weekday: 'short',
  }).format(new Date(`${ymd}T12:00:00+06:00`));
}

function clock(iso: string | null) {
  if (!iso) return '—';
  return new Intl.DateTimeFormat('en-US', {
    timeZone: TIMEZONE,
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).format(new Date(iso));
}

function schedule(label: string) {
  if (/AM|PM/i.test(label)) return label;
  const match = label.match(/(\d{1,2}:\d{2})\s*[–-]\s*(\d{1,2}:\d{2})/);
  if (!match?.[1] || !match[2]) return label || '—';
  const to12 = (hm: string) => {
    const [hRaw, mRaw] = hm.split(':');
    const hour = Number(hRaw);
    const minute = Number(mRaw);
    if (!Number.isFinite(hour) || !Number.isFinite(minute)) return hm;
    const period = hour >= 12 ? 'PM' : 'AM';
    return `${hour % 12 || 12}:${String(minute).padStart(2, '0')} ${period}`;
  };
  return `${to12(match[1])} – ${to12(match[2])}`;
}

function worked(minutes: number) {
  if (!minutes) return '—';
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  if (!hours) return `${mins}m`;
  return `${hours}h ${String(mins).padStart(2, '0')}m`;
}

function statusLabel(row: AttendanceDailyRow) {
  if (row.isLate && row.lateConsidered) return 'Late · considered';
  if (row.status === 'present' && row.isLate) return 'Late';
  if (row.isEarlyLeave && row.status === 'present') return 'Early leave';
  return row.displayStatus?.trim() || row.status;
}

function statusTone(row: AttendanceDailyRow): Tone {
  if (row.status === 'weekend' || row.status === 'holiday' || row.status === 'no_shift') {
    return 'off';
  }
  if (row.status === 'absent' || row.halfDayAbsent) return 'absent';
  if (row.status === 'leave') return row.leaveIsUnpaid ? 'unpaid' : 'leave';
  if (row.isLate && !row.lateConsidered) return 'late';
  if (row.status === 'present') return 'present';
  return 'text';
}

export function employeeAttendanceExportRows(rows: AttendanceDailyRow[]) {
  return rows
    .filter((row) => row.status !== 'not_employed' && row.status !== 'upcoming')
    .slice()
    .sort((a, b) => a.date.localeCompare(b.date));
}

function sheetRows(rows: AttendanceDailyRow[]) {
  return employeeAttendanceExportRows(rows).map((row) => ({
    tone: statusTone(row),
    late: row.isLate && !row.lateConsidered,
    cells: [
      xmlDate(row.date),
      weekday(row.date),
      schedule(row.scheduleLabel),
      statusLabel(row),
      clock(row.checkInAt),
      clock(row.checkOutAt),
      worked(row.workedMinutes),
      row.lateMinutes ? String(row.lateMinutes) : '—',
      row.earlyLeaveMinutes ? String(row.earlyLeaveMinutes) : '—',
    ],
  }));
}

const HEADERS = [
  'Date',
  'Day',
  'Schedule',
  'Status',
  'Check-in',
  'Check-out',
  'Worked',
  'Late (min)',
  'Early (min)',
];

function identityLine(input: EmployeeAttendanceExportInput) {
  return [input.employeeName, input.employeeCode, input.designation, input.department]
    .map((part) => part?.trim())
    .filter(Boolean)
    .join(' · ');
}

function summaryLine(summary: AttendancePeriodSummary | null | undefined) {
  if (!summary) return '';
  return `Present ${summary.totalPresent} · Late ${summary.totalLate} · Absent ${summary.totalAbsent} · Leave ${summary.totalApprovedLeave} · Early ${summary.totalEarlyLeave}`;
}

export function downloadEmployeeAttendanceExcel(input: EmployeeAttendanceExportInput) {
  const rows = sheetRows(input.rows);
  downloadStyledExcel(
    `attendance-${input.employeeCode || 'employee'}-${input.from}_${input.to}`,
    HEADERS.map((value) => ({ value, style: 'header' as const })),
    rows.map((row) =>
      row.cells.map((value, index) => ({
        value,
        style:
          index === 3
            ? row.tone
            : index === 4 && row.late
              ? ('late' as const)
              : ('text' as const),
      })),
    ),
    [78, 42, 110, 140, 70, 70, 62, 58, 62],
  );
}

async function loadLogo(urls: Array<string | null | undefined>) {
  for (const raw of urls) {
    const url = raw?.trim();
    if (!url) continue;
    try {
      const response = await fetch(sameOriginPdfAssetUrl(url));
      if (!response.ok) continue;
      const blob = await response.blob();
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(blob);
      });
      return dataUrl;
    } catch {
      // Try the next logo.
    }
  }
  return null;
}

const PDF_TONE: Record<Tone, { fill: [number, number, number] | null; text: [number, number, number] }> = {
  text: { fill: null, text: [20, 28, 24] },
  present: { fill: null, text: [20, 83, 45] },
  late: { fill: [255, 237, 213], text: [194, 65, 12] },
  absent: { fill: [254, 226, 226], text: [185, 28, 28] },
  leave: { fill: [224, 242, 254], text: [7, 89, 133] },
  unpaid: { fill: [237, 233, 254], text: [109, 40, 217] },
  off: { fill: [243, 244, 246], text: [75, 85, 99] },
};

export async function buildEmployeeAttendancePdf(input: EmployeeAttendanceExportInput) {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 10;
  const logo = await loadLogo([input.logoUrl, LIGHT_MODE_LOGO_PATH]);
  const widths = [24, 16, 42, 62, 28, 28, 24, 22, 24];
  const rows = sheetRows(input.rows);

  const drawHeader = () => {
    if (logo) {
      try {
        doc.addImage(logo, 'PNG', margin, 7, 26, 9);
      } catch {
        // Logo is optional.
      }
    }
    const left = margin + (logo ? 30 : 0);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    doc.setTextColor(18, 32, 24);
    doc.text('Attendance Report', left, 11);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(70, 80, 74);
    doc.text(input.brandName, left, 16);
    doc.text(identityLine(input), left, 21);
    doc.text(`${xmlDate(input.from)} – ${xmlDate(input.to)}`, pageW - margin, 11, {
      align: 'right',
    });
    const summary = summaryLine(input.summary);
    if (summary) doc.text(summary, pageW - margin, 16, { align: 'right' });
  };

  const drawHead = (y: number) => {
    let x = margin;
    HEADERS.forEach((label, index) => {
      doc.setFillColor(18, 122, 59);
      doc.rect(x, y, widths[index]!, 8, 'F');
      doc.setDrawColor(15, 92, 44);
      doc.rect(x, y, widths[index]!, 8, 'S');
      doc.setTextColor(255, 255, 255);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7);
      doc.text(label, x + widths[index]! / 2, y + 5.2, { align: 'center' });
      x += widths[index]!;
    });
    return y + 8;
  };

  drawHeader();
  let y = drawHead(26);

  rows.forEach((row, rowIndex) => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    const lines = row.cells.map((cell, index) =>
      doc.splitTextToSize(cell, widths[index]! - 2) as string[],
    );
    const rowH = Math.max(7, 3 + Math.max(...lines.map((line) => line.length)) * 3.2);
    if (y + rowH > pageH - 12) {
      doc.addPage();
      drawHeader();
      y = drawHead(26);
    }
    let x = margin;
    row.cells.forEach((_cell, index) => {
      const tone =
        index === 3
          ? PDF_TONE[row.tone]
          : index === 4 && row.late
            ? PDF_TONE.late
            : PDF_TONE.text;
      if (tone.fill) {
        doc.setFillColor(tone.fill[0], tone.fill[1], tone.fill[2]);
        doc.rect(x, y, widths[index]!, rowH, 'F');
      } else if (rowIndex % 2 === 1) {
        doc.setFillColor(248, 250, 249);
        doc.rect(x, y, widths[index]!, rowH, 'F');
      }
      doc.setDrawColor(138, 160, 148);
      doc.setLineWidth(0.2);
      doc.rect(x, y, widths[index]!, rowH, 'S');
      doc.setTextColor(tone.text[0], tone.text[1], tone.text[2]);
      doc.setFont('helvetica', index === 3 || (index === 4 && row.late) ? 'bold' : 'normal');
      doc.setFontSize(7.5);
      lines[index]!.forEach((line, lineIndex) => {
        doc.text(line, x + 1.2, y + 4.4 + lineIndex * 3.2);
      });
      x += widths[index]!;
    });
    y += rowH;
  });

  const pages = doc.getNumberOfPages();
  for (let page = 1; page <= pages; page += 1) {
    doc.setPage(page);
    doc.setFontSize(7);
    doc.setTextColor(90, 100, 94);
    doc.text(`Times are Asia/Dhaka · ${page}/${pages}`, margin, pageH - 6);
  }

  return doc.output('blob');
}

export function employeeAttendanceFilename(input: {
  employeeCode: string;
  from: string;
  to: string;
}) {
  const code = input.employeeCode.trim().replace(/[^\w.-]+/g, '-') || 'employee';
  return `attendance-${code}-${input.from}_${input.to}`;
}
