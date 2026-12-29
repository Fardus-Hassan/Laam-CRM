"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PayrollPayItemImportService = void 0;
exports.parseAmount = parseAmount;
const tslib_1 = require("tslib");
const common_1 = require("@nestjs/common");
const exceljs_1 = tslib_1.__importDefault(require("exceljs"));
const prisma_service_1 = require("../prisma/prisma.service");
const payroll_line_calc_util_1 = require("./payroll-line-calc.util");
const payroll_service_1 = require("./payroll.service");
const SYSTEM_ID_HEADER = 'System ID (do not edit)';
const MAX_ROWS = 5000;
function cellText(value) {
    if (value == null)
        return '';
    if (typeof value === 'object') {
        if ('result' in value)
            return cellText(value.result);
        if ('richText' in value)
            return value.richText.map((t) => t.text).join('');
        if ('text' in value)
            return String(value.text);
    }
    return String(value).trim();
}
/** Blank = no amount. Returns null for anything that is not a non-negative number. */
function parseAmount(value) {
    const text = cellText(value).replace(/[,৳\s]/g, '').replace(/^tk/i, '');
    if (text === '' || text === '-')
        return 0;
    const n = Number(text);
    return Number.isFinite(n) && n >= 0 ? (0, payroll_line_calc_util_1.roundMoney)(n) : null;
}
let PayrollPayItemImportService = class PayrollPayItemImportService {
    constructor(prisma, payroll) {
        this.prisma = prisma;
        this.payroll = payroll;
    }
    async manualTypes(organizationId) {
        const types = await this.payroll.listPayItemTypes(organizationId);
        return types.filter((t) => t.isActive && t.calcMode === 'manual');
    }
    async salariedEmployees(organizationId) {
        const profiles = await this.prisma.employeeSalaryProfile.findMany({
            where: { organizationId, employee: { isActive: true } },
            select: { employeeId: true },
            distinct: ['employeeId'],
        });
        return this.prisma.attendanceEmployee.findMany({
            where: { organizationId, id: { in: profiles.map((p) => p.employeeId) } },
            select: { id: true, name: true, employeeCode: true },
            orderBy: { name: 'asc' },
        });
    }
    /** This month's amounts as an editable sheet: one column per "enter each month" item. */
    async template(organizationId, yearMonth) {
        const [types, employees, entries] = await Promise.all([
            this.manualTypes(organizationId),
            this.salariedEmployees(organizationId),
            this.payroll.listPayItemEntries(organizationId, yearMonth),
        ]);
        if (types.length === 0) {
            throw new common_1.BadRequestException('No "enter amount each month" pay items are turned on. Add one under Payroll → Rules.');
        }
        const amount = new Map(entries.map((e) => [`${e.employeeId}:${e.typeId}`, e.amountBdt]));
        const wb = new exceljs_1.default.Workbook();
        const ws = wb.addWorksheet('Monthly amounts', { views: [{ state: 'frozen', xSplit: 2, ySplit: 1 }] });
        const headers = ['Employee ID', 'Name', ...types.map((t) => t.name), SYSTEM_ID_HEADER];
        ws.addRow(headers);
        for (const e of employees) {
            ws.addRow([
                e.employeeCode ?? '',
                e.name,
                ...types.map((t) => amount.get(`${e.id}:${t.id}`) ?? null),
                e.id,
            ]);
        }
        headers.forEach((h, i) => {
            const col = ws.getColumn(i + 1);
            col.width = i === 1 ? 26 : h === SYSTEM_ID_HEADER ? 28 : 14;
            const cell = ws.getRow(1).getCell(i + 1);
            cell.font = { bold: true };
            cell.alignment = { wrapText: true, vertical: 'middle' };
            cell.fill = {
                type: 'pattern',
                pattern: 'solid',
                fgColor: { argb: i >= 2 && i < headers.length - 1 ? 'FFE2EFDA' : 'FFF2F2F2' },
            };
            if (i >= 2 && i < headers.length - 1)
                col.numFmt = '#,##0.##';
        });
        ws.getColumn(headers.length).hidden = true;
        const help = wb.addWorksheet('How to use');
        [
            `Monthly amounts for ${yearMonth}`,
            '',
            '1. Type each employee\'s amount in the green columns. Blank or 0 = none.',
            '2. Do not rename or move the column headings.',
            '3. Upload the file on Payroll → Payroll run → Monthly amounts → Upload Excel.',
            '4. You see a preview first. Nothing saves if any row has an error.',
            '5. Regenerate the draft payroll after uploading.',
        ].forEach((line, i) => {
            help.getCell(i + 1, 1).value = line;
            if (i === 0)
                help.getCell(1, 1).font = { bold: true, size: 13 };
        });
        help.getColumn(1).width = 90;
        const out = await wb.xlsx.writeBuffer();
        return Buffer.from(out);
    }
    async import(organizationId, userId, yearMonth, file, dryRun) {
        const period = await this.prisma.payrollPeriod.findFirst({
            where: { organizationId, yearMonth },
            select: { status: true },
        });
        if (period && period.status !== 'draft') {
            throw new common_1.BadRequestException(`${yearMonth} payroll is already ${period.status}, so its amounts are locked.`);
        }
        const wb = new exceljs_1.default.Workbook();
        try {
            await wb.xlsx.load(file);
        }
        catch {
            throw new common_1.BadRequestException('Could not read the file. Upload the .xlsx template.');
        }
        const ws = wb.getWorksheet('Monthly amounts') ?? wb.worksheets[0];
        if (!ws)
            throw new common_1.BadRequestException('The file has no sheet');
        const [types, employees, entries] = await Promise.all([
            this.manualTypes(organizationId),
            this.prisma.attendanceEmployee.findMany({
                where: { organizationId },
                select: { id: true, employeeCode: true },
            }),
            this.payroll.listPayItemEntries(organizationId, yearMonth),
        ]);
        const typeByName = new Map(types.map((t) => [t.name.trim().toLowerCase(), t]));
        const validIds = new Set(employees.map((e) => e.id));
        const idByCode = new Map();
        for (const e of employees) {
            const code = e.employeeCode?.trim().toLowerCase();
            if (!code)
                continue;
            idByCode.set(code, idByCode.has(code) ? null : e.id);
        }
        const before = new Map(entries.map((e) => [`${e.employeeId}:${e.typeId}`, e.amountBdt]));
        const errors = [];
        const header = ws.getRow(1);
        let codeCol = 0;
        let systemCol = 0;
        const typeCols = [];
        header.eachCell((cell, col) => {
            const name = cellText(cell.value);
            const key = name.toLowerCase();
            if (key === 'employee id')
                codeCol = col;
            else if (key === SYSTEM_ID_HEADER.toLowerCase())
                systemCol = col;
            else if (key === 'name' || !key)
                return;
            else {
                const type = typeByName.get(key);
                if (type)
                    typeCols.push({ col, typeId: type.id });
                else
                    errors.push({ row: 1, message: `Column "${name}" is not an "enter amount each month" pay item` });
            }
        });
        if (!codeCol && !systemCol) {
            errors.push({ row: 1, message: 'Need an "Employee ID" column' });
        }
        if (typeCols.length === 0) {
            errors.push({ row: 1, message: 'No pay item columns found. Download a fresh template.' });
        }
        const changes = [];
        const seen = new Set();
        let rows = 0;
        let unchanged = 0;
        if (errors.length === 0) {
            if (ws.rowCount - 1 > MAX_ROWS) {
                throw new common_1.BadRequestException(`At most ${MAX_ROWS} employees per file`);
            }
            for (let r = 2; r <= ws.rowCount; r += 1) {
                const row = ws.getRow(r);
                const systemId = systemCol ? cellText(row.getCell(systemCol).value) : '';
                const code = codeCol ? cellText(row.getCell(codeCol).value) : '';
                const cells = typeCols.map((t) => row.getCell(t.col).value);
                if (!systemId && !code && cells.every((v) => cellText(v) === ''))
                    continue;
                rows += 1;
                let employeeId = null;
                if (systemId && validIds.has(systemId))
                    employeeId = systemId;
                else if (code) {
                    const match = idByCode.get(code.toLowerCase());
                    if (match === null) {
                        errors.push({ row: r, message: `Employee ID "${code}" is used by more than one employee` });
                        continue;
                    }
                    employeeId = match ?? null;
                }
                if (!employeeId) {
                    errors.push({ row: r, message: `Employee "${code || systemId}" not found` });
                    continue;
                }
                if (seen.has(employeeId)) {
                    errors.push({ row: r, message: `Employee "${code || systemId}" appears twice` });
                    continue;
                }
                seen.add(employeeId);
                typeCols.forEach((t, i) => {
                    const amountBdt = parseAmount(cells[i]);
                    if (amountBdt === null) {
                        errors.push({
                            row: r,
                            message: `"${cellText(cells[i])}" is not a valid amount (${cellText(header.getCell(t.col).value)})`,
                        });
                        return;
                    }
                    if (amountBdt === (before.get(`${employeeId}:${t.typeId}`) ?? 0)) {
                        unchanged += 1;
                        return;
                    }
                    changes.push({ employeeId: employeeId, typeId: t.typeId, amountBdt });
                });
            }
        }
        if (errors.length > 0 || dryRun || changes.length === 0) {
            return {
                dryRun: true,
                rows,
                changes: changes.length,
                unchanged,
                errors: errors.slice(0, 200),
                needsRegenerate: false,
            };
        }
        const saved = await this.payroll.savePayItemEntries(organizationId, userId, { yearMonth, entries: changes }, 'excel');
        return {
            dryRun: false,
            rows,
            changes: changes.length,
            unchanged,
            errors: [],
            needsRegenerate: saved.needsRegenerate,
        };
    }
};
exports.PayrollPayItemImportService = PayrollPayItemImportService;
exports.PayrollPayItemImportService = PayrollPayItemImportService = tslib_1.__decorate([
    (0, common_1.Injectable)(),
    tslib_1.__metadata("design:paramtypes", [prisma_service_1.PrismaService,
        payroll_service_1.PayrollService])
], PayrollPayItemImportService);
