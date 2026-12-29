import {
  downloadBrandedPdfTable,
  type ReportBrand,
} from '@/lib/export-pdf';

/** Download a pre-built text file in the browser. */
export function downloadTextFile(
  filename: string,
  contents: string,
  mime = 'text/csv;charset=utf-8;',
) {
  const blob = new Blob([contents], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = /\.[a-z0-9]+$/i.test(filename) ? filename : `${filename}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

export type TableCell = string | number | boolean | null | undefined;
export type TableExportFormat = 'csv' | 'excel' | 'pdf';
export type { ReportBrand };

function escapeCsv(value: TableCell) {
  const text = value == null ? '' : String(value);
  if (/[",\n\r]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

function xmlEscape(value: string) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function stem(filename: string) {
  return filename.replace(/\.(csv|xlsx|xls)$/i, '');
}

/** Download rows as a CSV file in the browser. */
export function downloadCsv(
  filename: string,
  headers: string[],
  rows: TableCell[][],
) {
  const lines = [
    headers.map(escapeCsv).join(','),
    ...rows.map((row) => row.map(escapeCsv).join(',')),
  ];
  downloadTextFile(`${stem(filename)}.csv`, `\uFEFF${lines.join('\n')}`);
}

/**
 * Excel-compatible SpreadsheetML (.xls). Opens in Excel, Google Sheets, LibreOffice.
 */
export function downloadExcel(
  filename: string,
  headers: string[],
  rows: TableCell[][],
) {
  const cellXml = (value: TableCell) => {
    if (typeof value === 'number' && Number.isFinite(value)) {
      return `<Cell><Data ss:Type="Number">${value}</Data></Cell>`;
    }
    if (typeof value === 'boolean') {
      return `<Cell><Data ss:Type="Boolean">${value ? 1 : 0}</Data></Cell>`;
    }
    return `<Cell><Data ss:Type="String">${xmlEscape(value == null ? '' : String(value))}</Data></Cell>`;
  };
  const headerRow = `<Row>${headers.map((h) => cellXml(h)).join('')}</Row>`;
  const body = rows.map((row) => `<Row>${row.map(cellXml).join('')}</Row>`).join('');
  const xml = `<?xml version="1.0"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
 <Worksheet ss:Name="Export">
  <Table>
   ${headerRow}
   ${body}
  </Table>
 </Worksheet>
</Workbook>`;
  downloadTextFile(
    `${stem(filename)}.xls`,
    xml,
    'application/vnd.ms-excel;charset=utf-8;',
  );
}

export type ExcelCellStyle =
  | 'header'
  | 'text'
  | 'present'
  | 'late'
  | 'considered'
  | 'absent'
  | 'leave'
  | 'unpaid'
  | 'off'
  | 'total';

export type StyledExcelCell = {
  value: TableCell;
  style?: ExcelCellStyle;
};

const EXCEL_BORDERS = `
   <Borders>
    <Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#8AA094"/>
    <Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#8AA094"/>
    <Border ss:Position="Top" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#8AA094"/>
    <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#8AA094"/>
   </Borders>`;

const EXCEL_STYLES = `
 <Styles>
  <Style ss:ID="header">
   <Alignment ss:Horizontal="Center" ss:Vertical="Center" ss:WrapText="1"/>
   <Font ss:Bold="1" ss:Color="#FFFFFF"/>
   <Interior ss:Color="#127A3B" ss:Pattern="Solid"/>
   ${EXCEL_BORDERS}
  </Style>
  <Style ss:ID="text">
   <Alignment ss:Vertical="Center"/>
   ${EXCEL_BORDERS}
  </Style>
  <Style ss:ID="present">
   <Alignment ss:Horizontal="Center" ss:Vertical="Center" ss:WrapText="1"/>
   <Font ss:Color="#14532D"/>
   ${EXCEL_BORDERS}
  </Style>
  <Style ss:ID="late">
   <Alignment ss:Horizontal="Center" ss:Vertical="Center" ss:WrapText="1"/>
   <Font ss:Bold="1" ss:Color="#C2410C"/>
   <Interior ss:Color="#FFEDD5" ss:Pattern="Solid"/>
   ${EXCEL_BORDERS}
  </Style>
  <Style ss:ID="considered">
   <Alignment ss:Horizontal="Center" ss:Vertical="Center" ss:WrapText="1"/>
   <Font ss:Bold="1" ss:Color="#0F766E"/>
   <Interior ss:Color="#CCFBF1" ss:Pattern="Solid"/>
   ${EXCEL_BORDERS}
  </Style>
  <Style ss:ID="absent">
   <Alignment ss:Horizontal="Center" ss:Vertical="Center" ss:WrapText="1"/>
   <Font ss:Bold="1" ss:Color="#B91C1C"/>
   <Interior ss:Color="#FEE2E2" ss:Pattern="Solid"/>
   ${EXCEL_BORDERS}
  </Style>
  <Style ss:ID="leave">
   <Alignment ss:Horizontal="Center" ss:Vertical="Center" ss:WrapText="1"/>
   <Font ss:Bold="1" ss:Color="#075985"/>
   <Interior ss:Color="#E0F2FE" ss:Pattern="Solid"/>
   ${EXCEL_BORDERS}
  </Style>
  <Style ss:ID="unpaid">
   <Alignment ss:Horizontal="Center" ss:Vertical="Center" ss:WrapText="1"/>
   <Font ss:Bold="1" ss:Color="#6D28D9"/>
   <Interior ss:Color="#EDE9FE" ss:Pattern="Solid"/>
   ${EXCEL_BORDERS}
  </Style>
  <Style ss:ID="off">
   <Alignment ss:Horizontal="Center" ss:Vertical="Center"/>
   <Font ss:Color="#4B5563"/>
   <Interior ss:Color="#F3F4F6" ss:Pattern="Solid"/>
   ${EXCEL_BORDERS}
  </Style>
  <Style ss:ID="total">
   <Alignment ss:Horizontal="Center" ss:Vertical="Center"/>
   <Font ss:Bold="1"/>
   <Interior ss:Color="#ECFDF3" ss:Pattern="Solid"/>
   ${EXCEL_BORDERS}
  </Style>
 </Styles>`;

/** Excel workbook with cell colors. Opens in Excel, Google Sheets, LibreOffice. */
export function downloadStyledExcel(
  filename: string,
  headers: StyledExcelCell[],
  rows: StyledExcelCell[][],
  columnWidths?: number[],
) {
  const cellXml = (cell: StyledExcelCell) => {
    const style = cell.style ? ` ss:StyleID="${cell.style}"` : '';
    const value = cell.value;
    if (typeof value === 'number' && Number.isFinite(value)) {
      return `<Cell${style}><Data ss:Type="Number">${value}</Data></Cell>`;
    }
    const text = xmlEscape(value == null ? '' : String(value)).replace(/\n/g, '&#10;');
    return `<Cell${style}><Data ss:Type="String">${text}</Data></Cell>`;
  };
  const columns = (columnWidths ?? [])
    .map((width) => `<Column ss:Width="${width}"/>`)
    .join('');
  const headerRow = `<Row ss:Height="34">${headers.map(cellXml).join('')}</Row>`;
  const body = rows
    .map((row) => {
      const tall = row.some((cell) => String(cell.value ?? '').includes('\n'));
      return `<Row ss:Height="${tall ? 32 : 22}">${row.map(cellXml).join('')}</Row>`;
    })
    .join('');
  const xml = `<?xml version="1.0"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
${EXCEL_STYLES}
 <Worksheet ss:Name="Attendance">
  <Table>
   ${columns}
   ${headerRow}
   ${body}
  </Table>
 </Worksheet>
</Workbook>`;
  downloadTextFile(
    `${stem(filename)}.xls`,
    xml,
    'application/vnd.ms-excel;charset=utf-8;',
  );
}

export function downloadCsvAndExcel(
  filename: string,
  headers: string[],
  rows: TableCell[][],
  brand?: ReportBrand,
) {
  downloadCsv(filename, headers, rows);
  downloadExcel(filename, headers, rows);
  if (brand) {
    downloadBrandedPdfTable(filename, headers, rows, brand);
  }
}

export function downloadTable(
  filename: string,
  headers: string[],
  rows: TableCell[][],
  format: TableExportFormat,
  brand?: ReportBrand,
) {
  if (format === 'pdf') {
    downloadBrandedPdfTable(
      filename,
      headers,
      rows,
      brand ?? {
        brandName: 'Report',
        title: stem(filename),
        primaryColor: '#127A3B',
      },
    );
    return;
  }
  if (format === 'excel') {
    downloadExcel(filename, headers, rows);
    return;
  }
  downloadCsv(filename, headers, rows);
}

/** Parse a simple CSV body (quoted fields supported) into a table. */
export function parseCsvToTable(csv: string): { headers: string[]; rows: TableCell[][] } {
  const text = csv.replace(/^\uFEFF/, '').trim();
  if (!text) return { headers: [], rows: [] };
  const lines: string[][] = [];
  let current: string[] = [];
  let cell = '';
  let inQuotes = false;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i]!;
    if (ch === '"') {
      if (inQuotes && text[i + 1] === '"') {
        cell += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
      continue;
    }
    if (ch === ',' && !inQuotes) {
      current.push(cell);
      cell = '';
      continue;
    }
    if ((ch === '\n' || ch === '\r') && !inQuotes) {
      if (ch === '\r' && text[i + 1] === '\n') i += 1;
      current.push(cell);
      if (current.some((c) => c.length)) lines.push(current);
      current = [];
      cell = '';
      continue;
    }
    cell += ch;
  }
  current.push(cell);
  if (current.some((c) => c.length)) lines.push(current);
  const headers = lines[0] ?? [];
  const rows = lines.slice(1);
  return { headers, rows };
}

export function downloadCsvText(
  filename: string,
  csv: string,
  format: TableExportFormat = 'csv',
  brand?: ReportBrand,
) {
  const table = parseCsvToTable(csv);
  if (!table.headers.length) {
    if (format === 'pdf') {
      downloadBrandedPdfTable(
        filename,
        ['Content'],
        [[csv.slice(0, 2000)]],
        brand ?? { brandName: 'Report', title: stem(filename) },
      );
      return;
    }
    downloadTextFile(`${stem(filename)}.csv`, csv);
    return;
  }
  downloadTable(filename, table.headers, table.rows, format, brand);
}
