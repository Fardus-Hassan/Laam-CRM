import type { IncentiveShiftTemplate } from '@laam/types';
export declare const LAAM_SHIFT_TEMPLATES: IncentiveShiftTemplate[];
/** Default template mirrored from Laam Salary/Incentive/KPI PDF — tenants customize after seed. */
export declare const LAAM_INCENTIVE_SEED: {
    salary: {
        basicBdt: number;
        houseRentBdt: number;
        medicalBdt: number;
        conveyanceBdt: number;
        grossBdt: number;
        attendanceBonusBdt: number;
        lunchBdt: number;
        totalBdt: number;
        expectedWorkingDays: number;
        notes: string;
    };
    shifts: {
        id: string;
        name: string;
        startTime: string;
        endTime: string;
        reportingTime?: string | undefined;
        notes?: string | undefined;
    }[];
    teams: ({
        name: string;
        slug: string;
        description: string;
        plan: {
            name: string;
            slug: string;
            metricType: "order_count";
            metricConfig: {
                includeStatuses: string[];
                excludeStatuses: string[];
                entryDailyTarget: number;
                maxAgentReturnRatioPct: number;
                minItems?: undefined;
                orderTags?: undefined;
                direction?: undefined;
                deliveredStatuses?: undefined;
                returnedStatuses?: undefined;
                recoveryFromStatuses?: undefined;
                channels?: undefined;
            };
            prorataAboveTop: true;
            slabs: {
                label: string;
                dailyTarget: number;
                monthlyTarget: number;
                incentiveBdt: number;
            }[];
            teamMonthlyTarget?: undefined;
            description?: undefined;
        };
    } | {
        name: string;
        slug: string;
        description: string;
        plan: {
            name: string;
            slug: string;
            metricType: "cross_sell_count";
            teamMonthlyTarget: number;
            metricConfig: {
                minItems: number;
                orderTags: string[];
                excludeStatuses: string[];
                includeStatuses?: undefined;
                entryDailyTarget?: undefined;
                maxAgentReturnRatioPct?: undefined;
                direction?: undefined;
                deliveredStatuses?: undefined;
                returnedStatuses?: undefined;
                recoveryFromStatuses?: undefined;
                channels?: undefined;
            };
            slabs: {
                label: string;
                dailyTarget: number;
                monthlyTarget: number;
                incentiveBdt: number;
            }[];
            prorataAboveTop?: undefined;
            description?: undefined;
        };
    } | {
        name: string;
        slug: string;
        description: string;
        plan: {
            name: string;
            slug: string;
            metricType: "order_count";
            metricConfig: {
                includeStatuses: string[];
                excludeStatuses: string[];
                entryDailyTarget?: undefined;
                maxAgentReturnRatioPct?: undefined;
                minItems?: undefined;
                orderTags?: undefined;
                direction?: undefined;
                deliveredStatuses?: undefined;
                returnedStatuses?: undefined;
                recoveryFromStatuses?: undefined;
                channels?: undefined;
            };
            slabs: {
                label: string;
                dailyTarget: number;
                monthlyTarget: number;
                incentiveBdt: number;
            }[];
            prorataAboveTop?: undefined;
            teamMonthlyTarget?: undefined;
            description?: undefined;
        };
    } | {
        name: string;
        slug: string;
        description: string;
        plan: {
            name: string;
            slug: string;
            metricType: "return_ratio";
            metricConfig: {
                direction: "lower";
                deliveredStatuses: string[];
                returnedStatuses: string[];
                includeStatuses?: undefined;
                excludeStatuses?: undefined;
                entryDailyTarget?: undefined;
                maxAgentReturnRatioPct?: undefined;
                minItems?: undefined;
                orderTags?: undefined;
                recoveryFromStatuses?: undefined;
                channels?: undefined;
            };
            slabs: {
                label: string;
                monthlyTarget: number;
                incentiveBdt: number;
            }[];
            prorataAboveTop?: undefined;
            teamMonthlyTarget?: undefined;
            description?: undefined;
        };
    } | {
        name: string;
        slug: string;
        description: string;
        plan: {
            name: string;
            slug: string;
            metricType: "recovery_count";
            metricConfig: {
                includeStatuses: string[];
                recoveryFromStatuses: string[];
                excludeStatuses: string[];
                entryDailyTarget?: undefined;
                maxAgentReturnRatioPct?: undefined;
                minItems?: undefined;
                orderTags?: undefined;
                direction?: undefined;
                deliveredStatuses?: undefined;
                returnedStatuses?: undefined;
                channels?: undefined;
            };
            slabs: {
                label: string;
                dailyTarget: number;
                monthlyTarget: number;
                incentiveBdt: number;
            }[];
            prorataAboveTop?: undefined;
            teamMonthlyTarget?: undefined;
            description?: undefined;
        };
    } | {
        name: string;
        slug: string;
        description: string;
        plan: {
            name: string;
            slug: string;
            metricType: "survey_count";
            description: string;
            slabs: {
                label: string;
                monthlyTarget: number;
                incentiveBdt: number;
            }[];
            metricConfig?: undefined;
            prorataAboveTop?: undefined;
            teamMonthlyTarget?: undefined;
        };
    } | {
        name: string;
        slug: string;
        description: string;
        plan: {
            name: string;
            slug: string;
            metricType: "channel_activity";
            metricConfig: {
                channels: ("call" | "whatsapp" | "facebook_comment" | "messenger")[];
                includeStatuses?: undefined;
                excludeStatuses?: undefined;
                entryDailyTarget?: undefined;
                maxAgentReturnRatioPct?: undefined;
                minItems?: undefined;
                orderTags?: undefined;
                direction?: undefined;
                deliveredStatuses?: undefined;
                returnedStatuses?: undefined;
                recoveryFromStatuses?: undefined;
            };
            slabs: {
                label: string;
                monthlyTarget: number;
                incentiveBdt: number;
            }[];
            prorataAboveTop?: undefined;
            teamMonthlyTarget?: undefined;
            description?: undefined;
        };
    })[];
};
//# sourceMappingURL=incentive-seed.d.ts.map