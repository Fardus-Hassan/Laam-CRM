import type { AttendanceReport } from '@laam/types';
import { jsPDF } from 'jspdf';

import {
  LIGHT_MODE_LOGO_PATH,
  sameOriginPdfAssetUrl,
} from '@/features/brand/lib/pdf-logo';
import {
  attendanceReportCell,
  attendanceReportDateLabel,
  attendanceReportMonthLabel,
  attendanceReportWeekday,
  formatJoinDate,
  formatReportCount,
  teamAndDepartment,
  type AttendanceReportCellTone,
} from '@/features/attendance/lib/attendance-report-sheet';

type PdfCellTone = AttendanceReportCellTone | 'text' | 'total';

const PDF_TONE: Record<
  PdfCellTone,
  { fill: [number, number, number] | null; text: [number, number, number]; bold: boolean }
> = {
  blank: { fill: null, text: [20, 28, 24], bold: false },
  text: { fill: null, text: [20, 28, 24], bold: false },
  present: { fill: null, text: [20, 83, 45], bold: false },
  late: { fill: [255, 237, 213], text: [194, 65, 12], bold: true },
  considered: { fill: [204, 251, 241], text: [15, 118, 110], bold: true },
  absent: { fill: [254, 226, 226], text: [185, 28, 28], bold: true },
  leave: { fill: [224, 242, 254], text: [7, 89, 133], bold: true },
  unpaid: { fill: [237, 233, 254], text: [109, 40, 217], bold: true },
  off: { fill: [243, 244, 246], text: [75, 85, 99], bold: false },
  total: { fill: [236, 253, 243], text: [20, 28, 24], bold: true },
};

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
      // Try the next logo source.
    }
  }
  return null;
}

export async function buildAttendanceReportPdf(input: {
  report: AttendanceReport;
  brandName: string;
  logoUrl?: string | null;
  generatedAt: Date;
  periodLabel: string;
  filterLabel: string;
}) {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a3' });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 8;
  const tableW = pageW - margin * 2;
  const logo = await loadLogo([input.logoUrl, LIGHT_MODE_LOGO_PATH]);

  const fixed = [7, 15, 26, 18, 13, 24];
  const totalsW = [9, 8, 9, 9, 12];
  const fixedW = fixed.reduce((sum, n) => sum + n, 0);
  const totalsSum = totalsW.reduce((sum, n) => sum + n, 0);
  const dateW =
    input.report.dates.length > 0
      ? (tableW - fixedW - totalsSum) / input.report.dates.length
      : 8;
  const dateFont = dateW >= 9.3 ? 5.5 : dateW >= 8.6 ? 5 : dateW >= 7.8 ? 4.5 : 4;
  const dateStart = fixed.length;
  const dateEnd = dateStart + input.report.dates.length;

  const pdfLines = (value: string, index: number) => {
    const lines = value.split('\n').filter(Boolean);
    if (index < dateStart || index >= dateEnd) return lines;
    return lines.flatMap((line) => {
      const match = /^(\d{1,2}:\d{2}) (AM|PM)$/.exec(line);
      if (!match) return [line];
      doc.setFontSize(dateFont);
      if (doc.getTextWidth(line) <= dateW - 1) return [line];
      return [match[1]!, match[2]!];
    });
  };

  const drawHeader = () => {
    if (logo) {
      try {
        doc.addImage(logo, 'PNG', margin, 6, 28, 10);
      } catch {
        // Logo is optional.
      }
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(18, 32, 24);
    doc.text('Attendance Report', margin + (logo ? 32 : 0), 11);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(70, 80, 74);
    doc.text(input.brandName, margin + (logo ? 32 : 0), 16);
    doc.text(input.periodLabel, pageW - margin, 11, { align: 'right' });
    doc.text(input.filterLabel, pageW - margin, 16, { align: 'right' });
  };

  const headers = [
    'SL',
    'ID',
    'Name',
    'Designation',
    'DOJ',
    'Team / Dept',
    ...input.report.dates.map((date) => {
      const label = attendanceReportDateLabel(date);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(5);
      if (doc.getTextWidth(label) <= dateW - 0.8) {
        return `${label}\n${attendanceReportWeekday(date)}`;
      }
      return `${date.slice(8, 10)}\n${attendanceReportMonthLabel(date)}`;
    }),
    'P',
    'L',
    'A',
    'Lv',
    'Off',
  ];
  const widths = [...fixed, ...input.report.dates.map(() => dateW), ...totalsW];

  const drawTableHead = (y: number) => {
    const headH = 10;
    let x = margin;
    headers.forEach((label, index) => {
      doc.setFillColor(18, 122, 59);
      doc.rect(x, y, widths[index]!, headH, 'F');
      doc.setDrawColor(15, 92, 44);
      doc.rect(x, y, widths[index]!, headH, 'S');
      doc.setTextColor(255, 255, 255);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(5);
      const lines = label.split('\n');
      lines.forEach((line, lineIndex) => {
        const textY = lines.length === 1 ? y + 6.2 : y + 4.1 + lineIndex * 3.2;
        doc.text(line, x + widths[index]! / 2, textY, {
          align: 'center',
          maxWidth: widths[index]! - 0.6,
        });
      });
      x += widths[index]!;
    });
    return y + headH;
  };

  drawHeader();
  let y = drawTableHead(22);

  doc.setFont('helvetica', 'normal');
  for (const employee of input.report.employees) {
    const byDate = new Map(employee.days.map((day) => [day.date, day]));
    const dateCells = input.report.dates.map((date) => attendanceReportCell(byDate.get(date)));
    const cells = [
      String(employee.serial),
      employee.idNo,
      employee.name,
      employee.designation || '—',
      formatJoinDate(employee.joiningDate),
      teamAndDepartment(employee.team, employee.department),
      ...dateCells.map((cell) => cell.lines.filter(Boolean).join('\n')),
      formatReportCount(employee.totals.present),
      String(employee.totals.late),
      formatReportCount(employee.totals.absent),
      formatReportCount(employee.totals.leave),
      String(employee.totals.off),
    ];
    const tones: PdfCellTone[] = [
      'text',
      'text',
      'text',
      'text',
      'text',
      'text',
      ...dateCells.map((cell) => cell.tone),
      'total',
      'total',
      'total',
      'total',
      'total',
    ];
    const lineSets = cells.map((cell, index) => pdfLines(cell, index));
    const maxLines = Math.max(1, ...lineSets.map((lines) => lines.length));
    const rowH = maxLines === 1 ? 6 : 3.2 + maxLines * 2.6;
    if (y + rowH > pageH - 10) {
      doc.addPage();
      drawHeader();
      y = drawTableHead(22);
      doc.setFont('helvetica', 'normal');
    }
    let x = margin;
    cells.forEach((_cell, index) => {
      const tone = PDF_TONE[tones[index] ?? 'text'];
      if (tone.fill) {
        doc.setFillColor(tone.fill[0], tone.fill[1], tone.fill[2]);
        doc.rect(x, y, widths[index]!, rowH, 'F');
      }
      doc.setDrawColor(138, 160, 148);
      doc.setLineWidth(0.2);
      doc.rect(x, y, widths[index]!, rowH, 'S');
      const [textR, textG, textB] = tone.text;
      doc.setTextColor(textR, textG, textB);
      doc.setFont('helvetica', tone.bold ? 'bold' : 'normal');
      const isDate = index >= dateStart && index < dateEnd;
      doc.setFontSize(isDate ? dateFont : 5.5);
      lineSets[index]!.forEach((line, lineIndex) => {
        doc.text(line, x + 0.5, y + 3.4 + lineIndex * 2.6, {
          maxWidth: widths[index]! - 1,
        });
      });
      x += widths[index]!;
    });
    y += rowH;
  }

  const pages = doc.getNumberOfPages();
  for (let page = 1; page <= pages; page += 1) {
    doc.setPage(page);
    doc.setFontSize(7);
    doc.setTextColor(90, 100, 94);
    doc.text(
      `W weekly off · HL holiday · A absent · leave code from settings · ${page}/${pages}`,
      margin,
      pageH - 5,
    );
  }

  return doc.output('blob');
}
