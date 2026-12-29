"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.salaryAccountChanges = salaryAccountChanges;
exports.describeSalaryAccountChange = describeSalaryAccountChange;
exports.formatSalaryAccount = formatSalaryAccount;
const common_1 = require("@nestjs/common");
const types_1 = require("@laam/types");
const payroll_activity_service_1 = require("./payroll-activity.service");
const FIELDS = [
    'paymentMethod',
    'bankName',
    'bankBranch',
    'bankRoutingNumber',
    'bankAccount',
];
const FIELD_LABEL = {
    paymentMethod: 'Payment method',
    bankName: 'Bank',
    bankBranch: 'Branch',
    bankRoutingNumber: 'Routing number',
    bankAccount: 'Account number',
};
/**
 * Salary-account fields that actually change. A masked value sent back by a form
 * ("•••• 7890") means "unchanged". Changing anything needs payroll access.
 */
function salaryAccountChanges(payload, current, canEdit) {
    const out = {};
    for (const field of FIELDS) {
        const raw = payload[field];
        if (raw === undefined)
            continue;
        const value = typeof raw === 'string' ? raw.trim().replace(/\s+/g, ' ') || null : raw;
        if (field === 'bankAccount' && value?.includes('•'))
            continue;
        if (value !== (current?.[field] ?? null))
            out[field] = value;
    }
    if (Object.keys(out).length > 0 && !canEdit) {
        throw new common_1.ForbiddenException('Only payroll staff can change salary account details (needs payroll access).');
    }
    return out;
}
/** Audit text for a salary-account change. Account numbers stay masked. */
function describeSalaryAccountChange(before, changes) {
    return Object.keys(changes)
        .map((field) => {
        const show = (v) => field === 'bankAccount'
            ? ((0, payroll_activity_service_1.maskAccount)(v) ?? '—')
            : field === 'paymentMethod' && v
                ? (types_1.SALARY_PAYMENT_METHOD_LABEL[v] ?? v)
                : v || '—';
        return `${FIELD_LABEL[field]}: ${show(before?.[field])} → ${show(changes[field])}`;
    })
        .join('\n');
}
/** One line for sheets: "DBBL, Gulshan · 1234567" or "bKash · 01712…". */
function formatSalaryAccount(row) {
    const account = row.bankAccount?.trim() ?? '';
    switch (row.paymentMethod) {
        case 'cash':
            return 'Cash';
        case 'bkash':
        case 'nagad':
        case 'rocket': {
            const name = { bkash: 'bKash', nagad: 'Nagad', rocket: 'Rocket' }[row.paymentMethod];
            return account ? `${name} · ${account}` : name;
        }
        default: {
            const bank = [row.bankName, row.bankBranch].filter((v) => v?.trim()).join(', ');
            return [bank, account].filter(Boolean).join(' · ');
        }
    }
}
