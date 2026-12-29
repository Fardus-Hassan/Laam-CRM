"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.IncentiveController = void 0;
const tslib_1 = require("tslib");
const common_1 = require("@nestjs/common");
const swagger_1 = require("@nestjs/swagger");
const class_validator_1 = require("class-validator");
const class_transformer_1 = require("class-transformer");
const decorators_1 = require("../common/decorators");
const effective_permissions_1 = require("../common/effective-permissions");
const permission_resolver_service_1 = require("../common/permission-resolver.service");
const incentive_service_1 = require("./incentive.service");
const METRIC_TYPES = [
    'order_count',
    'cross_sell_count',
    'return_ratio',
    'recovery_count',
    'survey_count',
    'channel_activity',
    'manual',
];
const HR_STATUSES = [
    'active',
    'warning',
    'final_warning',
    'terminated',
];
const INCENTIVE_CHANNELS = [
    'call',
    'facebook_comment',
    'messenger',
    'whatsapp',
];
class SlabDto {
}
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", Object)
], SlabDto.prototype, "label", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsNumber)(),
    tslib_1.__metadata("design:type", Object)
], SlabDto.prototype, "dailyTarget", void 0);
tslib_1.__decorate([
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsNumber)(),
    (0, class_validator_1.Min)(0),
    tslib_1.__metadata("design:type", Number)
], SlabDto.prototype, "monthlyTarget", void 0);
tslib_1.__decorate([
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsNumber)(),
    (0, class_validator_1.Min)(0),
    tslib_1.__metadata("design:type", Number)
], SlabDto.prototype, "incentiveBdt", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsNumber)(),
    tslib_1.__metadata("design:type", Number)
], SlabDto.prototype, "sortOrder", void 0);
class CreateTeamDto {
}
tslib_1.__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    tslib_1.__metadata("design:type", String)
], CreateTeamDto.prototype, "name", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], CreateTeamDto.prototype, "slug", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", Object)
], CreateTeamDto.prototype, "description", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsNumber)(),
    tslib_1.__metadata("design:type", Number)
], CreateTeamDto.prototype, "sortOrder", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsBoolean)(),
    tslib_1.__metadata("design:type", Boolean)
], CreateTeamDto.prototype, "isActive", void 0);
class UpdateTeamDto {
}
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    tslib_1.__metadata("design:type", String)
], UpdateTeamDto.prototype, "name", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], UpdateTeamDto.prototype, "slug", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", Object)
], UpdateTeamDto.prototype, "description", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsNumber)(),
    tslib_1.__metadata("design:type", Number)
], UpdateTeamDto.prototype, "sortOrder", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsBoolean)(),
    tslib_1.__metadata("design:type", Boolean)
], UpdateTeamDto.prototype, "isActive", void 0);
class CreatePlanDto {
}
tslib_1.__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    tslib_1.__metadata("design:type", String)
], CreatePlanDto.prototype, "name", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], CreatePlanDto.prototype, "slug", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", Object)
], CreatePlanDto.prototype, "teamId", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", Object)
], CreatePlanDto.prototype, "description", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsIn)(METRIC_TYPES),
    tslib_1.__metadata("design:type", String)
], CreatePlanDto.prototype, "metricType", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    tslib_1.__metadata("design:type", Object)
], CreatePlanDto.prototype, "metricConfig", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsNumber)(),
    (0, class_validator_1.Min)(0),
    tslib_1.__metadata("design:type", Object)
], CreatePlanDto.prototype, "teamMonthlyTarget", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsBoolean)(),
    tslib_1.__metadata("design:type", Boolean)
], CreatePlanDto.prototype, "isActive", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsBoolean)(),
    tslib_1.__metadata("design:type", Boolean)
], CreatePlanDto.prototype, "prorataAboveTop", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsNumber)(),
    tslib_1.__metadata("design:type", Number)
], CreatePlanDto.prototype, "sortOrder", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsArray)(),
    (0, class_validator_1.ValidateNested)({ each: true }),
    (0, class_transformer_1.Type)(() => SlabDto),
    tslib_1.__metadata("design:type", Array)
], CreatePlanDto.prototype, "slabs", void 0);
class UpdatePlanDto {
}
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    tslib_1.__metadata("design:type", String)
], UpdatePlanDto.prototype, "name", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], UpdatePlanDto.prototype, "slug", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", Object)
], UpdatePlanDto.prototype, "teamId", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", Object)
], UpdatePlanDto.prototype, "description", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsIn)(METRIC_TYPES),
    tslib_1.__metadata("design:type", String)
], UpdatePlanDto.prototype, "metricType", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    tslib_1.__metadata("design:type", Object)
], UpdatePlanDto.prototype, "metricConfig", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsNumber)(),
    (0, class_validator_1.Min)(0),
    tslib_1.__metadata("design:type", Object)
], UpdatePlanDto.prototype, "teamMonthlyTarget", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsBoolean)(),
    tslib_1.__metadata("design:type", Boolean)
], UpdatePlanDto.prototype, "isActive", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsBoolean)(),
    tslib_1.__metadata("design:type", Boolean)
], UpdatePlanDto.prototype, "prorataAboveTop", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsNumber)(),
    tslib_1.__metadata("design:type", Number)
], UpdatePlanDto.prototype, "sortOrder", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsArray)(),
    (0, class_validator_1.ValidateNested)({ each: true }),
    (0, class_transformer_1.Type)(() => SlabDto),
    tslib_1.__metadata("design:type", Array)
], UpdatePlanDto.prototype, "slabs", void 0);
class CreateAssignmentDto {
}
tslib_1.__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    tslib_1.__metadata("design:type", String)
], CreateAssignmentDto.prototype, "planId", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    tslib_1.__metadata("design:type", String)
], CreateAssignmentDto.prototype, "agentName", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", Object)
], CreateAssignmentDto.prototype, "userId", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", Object)
], CreateAssignmentDto.prototype, "shift", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], CreateAssignmentDto.prototype, "startsOn", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", Object)
], CreateAssignmentDto.prototype, "endsOn", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsBoolean)(),
    tslib_1.__metadata("design:type", Boolean)
], CreateAssignmentDto.prototype, "isActive", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsIn)(HR_STATUSES),
    tslib_1.__metadata("design:type", Object)
], CreateAssignmentDto.prototype, "hrStatus", void 0);
class UpdateAssignmentDto {
}
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], UpdateAssignmentDto.prototype, "planId", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    tslib_1.__metadata("design:type", String)
], UpdateAssignmentDto.prototype, "agentName", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", Object)
], UpdateAssignmentDto.prototype, "userId", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", Object)
], UpdateAssignmentDto.prototype, "shift", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], UpdateAssignmentDto.prototype, "startsOn", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", Object)
], UpdateAssignmentDto.prototype, "endsOn", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsBoolean)(),
    tslib_1.__metadata("design:type", Boolean)
], UpdateAssignmentDto.prototype, "isActive", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsIn)(HR_STATUSES),
    tslib_1.__metadata("design:type", Object)
], UpdateAssignmentDto.prototype, "hrStatus", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(0),
    tslib_1.__metadata("design:type", Number)
], UpdateAssignmentDto.prototype, "consecutiveMissMonths", void 0);
class SalaryDto {
}
tslib_1.__decorate([
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsNumber)(),
    (0, class_validator_1.Min)(0),
    tslib_1.__metadata("design:type", Number)
], SalaryDto.prototype, "basicBdt", void 0);
tslib_1.__decorate([
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsNumber)(),
    (0, class_validator_1.Min)(0),
    tslib_1.__metadata("design:type", Number)
], SalaryDto.prototype, "houseRentBdt", void 0);
tslib_1.__decorate([
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsNumber)(),
    (0, class_validator_1.Min)(0),
    tslib_1.__metadata("design:type", Number)
], SalaryDto.prototype, "medicalBdt", void 0);
tslib_1.__decorate([
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsNumber)(),
    (0, class_validator_1.Min)(0),
    tslib_1.__metadata("design:type", Number)
], SalaryDto.prototype, "conveyanceBdt", void 0);
tslib_1.__decorate([
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsNumber)(),
    (0, class_validator_1.Min)(0),
    tslib_1.__metadata("design:type", Number)
], SalaryDto.prototype, "grossBdt", void 0);
tslib_1.__decorate([
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsNumber)(),
    (0, class_validator_1.Min)(0),
    tslib_1.__metadata("design:type", Number)
], SalaryDto.prototype, "attendanceBonusBdt", void 0);
tslib_1.__decorate([
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsNumber)(),
    (0, class_validator_1.Min)(0),
    tslib_1.__metadata("design:type", Number)
], SalaryDto.prototype, "lunchBdt", void 0);
tslib_1.__decorate([
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsNumber)(),
    (0, class_validator_1.Min)(0),
    tslib_1.__metadata("design:type", Number)
], SalaryDto.prototype, "totalBdt", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], SalaryDto.prototype, "notes", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsNumber)(),
    (0, class_validator_1.Min)(1),
    tslib_1.__metadata("design:type", Number)
], SalaryDto.prototype, "expectedWorkingDays", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(1),
    (0, class_validator_1.Max)(28),
    tslib_1.__metadata("design:type", Number)
], SalaryDto.prototype, "payoutDay", void 0);
class ShiftTemplateDto {
}
tslib_1.__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    tslib_1.__metadata("design:type", String)
], ShiftTemplateDto.prototype, "id", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    tslib_1.__metadata("design:type", String)
], ShiftTemplateDto.prototype, "name", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], ShiftTemplateDto.prototype, "startTime", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], ShiftTemplateDto.prototype, "endTime", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], ShiftTemplateDto.prototype, "reportingTime", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], ShiftTemplateDto.prototype, "notes", void 0);
class ShiftsDto {
}
tslib_1.__decorate([
    (0, class_validator_1.IsArray)(),
    (0, class_validator_1.ValidateNested)({ each: true }),
    (0, class_transformer_1.Type)(() => ShiftTemplateDto),
    tslib_1.__metadata("design:type", Array)
], ShiftsDto.prototype, "shifts", void 0);
class ManualActualDto {
}
tslib_1.__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    tslib_1.__metadata("design:type", String)
], ManualActualDto.prototype, "assignmentId", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], ManualActualDto.prototype, "yearMonth", void 0);
tslib_1.__decorate([
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsNumber)(),
    tslib_1.__metadata("design:type", Number)
], ManualActualDto.prototype, "actualValue", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", Object)
], ManualActualDto.prototype, "note", void 0);
class AttendanceDto {
}
tslib_1.__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    tslib_1.__metadata("design:type", String)
], AttendanceDto.prototype, "agentName", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", Object)
], AttendanceDto.prototype, "userId", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], AttendanceDto.prototype, "yearMonth", void 0);
tslib_1.__decorate([
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsNumber)(),
    (0, class_validator_1.Min)(0),
    tslib_1.__metadata("design:type", Number)
], AttendanceDto.prototype, "presentDays", void 0);
tslib_1.__decorate([
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsNumber)(),
    (0, class_validator_1.Min)(1),
    tslib_1.__metadata("design:type", Number)
], AttendanceDto.prototype, "workingDays", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(0),
    tslib_1.__metadata("design:type", Number)
], AttendanceDto.prototype, "lateCount", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(0),
    tslib_1.__metadata("design:type", Number)
], AttendanceDto.prototype, "earlyLeaveCount", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(0),
    tslib_1.__metadata("design:type", Number)
], AttendanceDto.prototype, "unapprovedAbsence", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", Object)
], AttendanceDto.prototype, "note", void 0);
class SurveyDto {
}
tslib_1.__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    tslib_1.__metadata("design:type", String)
], SurveyDto.prototype, "agentName", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", Object)
], SurveyDto.prototype, "assignmentId", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], SurveyDto.prototype, "yearMonth", void 0);
tslib_1.__decorate([
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsNumber)(),
    (0, class_validator_1.Min)(0),
    tslib_1.__metadata("design:type", Number)
], SurveyDto.prototype, "surveyCount", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", Object)
], SurveyDto.prototype, "note", void 0);
class ChannelDto {
}
tslib_1.__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    tslib_1.__metadata("design:type", String)
], ChannelDto.prototype, "agentName", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", Object)
], ChannelDto.prototype, "assignmentId", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], ChannelDto.prototype, "yearMonth", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsIn)(INCENTIVE_CHANNELS),
    tslib_1.__metadata("design:type", Object)
], ChannelDto.prototype, "channel", void 0);
tslib_1.__decorate([
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsNumber)(),
    (0, class_validator_1.Min)(0),
    tslib_1.__metadata("design:type", Number)
], ChannelDto.prototype, "activityCount", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", Object)
], ChannelDto.prototype, "note", void 0);
class SpecialBonusDto {
}
tslib_1.__decorate([
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], SpecialBonusDto.prototype, "yearMonth", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    tslib_1.__metadata("design:type", String)
], SpecialBonusDto.prototype, "agentName", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", Object)
], SpecialBonusDto.prototype, "assignmentId", void 0);
tslib_1.__decorate([
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsNumber)(),
    (0, class_validator_1.Min)(0),
    tslib_1.__metadata("design:type", Number)
], SpecialBonusDto.prototype, "amountBdt", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    tslib_1.__metadata("design:type", String)
], SpecialBonusDto.prototype, "reason", void 0);
class UpdateSpecialBonusDto {
}
tslib_1.__decorate([
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsNumber)(),
    (0, class_validator_1.Min)(0),
    tslib_1.__metadata("design:type", Number)
], UpdateSpecialBonusDto.prototype, "amountBdt", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    tslib_1.__metadata("design:type", String)
], UpdateSpecialBonusDto.prototype, "reason", void 0);
let IncentiveController = class IncentiveController {
    constructor(incentive, permissions) {
        this.incentive = incentive;
        this.permissions = permissions;
    }
    async viewer(user) {
        const perms = await this.permissions.resolveForUserId(user.userId);
        return {
            userId: user.userId,
            name: user.name,
            systemRole: user.systemRole,
            manage: (0, effective_permissions_1.hasPermission)(perms, 'incentive.manage'),
        };
    }
    overview(user) {
        this.incentive.requireOrg(user.organizationId);
        return this.viewer(user).then((viewer) => this.incentive.overview(user.organizationId, viewer));
    }
    performance(user, yearMonth, from, to) {
        this.incentive.requireOrg(user.organizationId);
        const now = new Date();
        const ym = yearMonth?.trim() ||
            (to?.trim().slice(0, 7) && /^\d{4}-(0[1-9]|1[0-2])$/.test(to.trim().slice(0, 7))
                ? to.trim().slice(0, 7)
                : `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`);
        const range = from?.trim() || to?.trim()
            ? { from: from?.trim(), to: to?.trim() }
            : undefined;
        return this.viewer(user).then((viewer) => this.incentive.performance(user.organizationId, ym, viewer, range));
    }
    mySummary(user, yearMonth) {
        this.incentive.requireOrg(user.organizationId);
        return this.incentive.mySummary(user.organizationId, { userId: user.userId, name: user.name }, yearMonth);
    }
    exportPayroll(user, yearMonth) {
        this.incentive.requireOrg(user.organizationId);
        return this.incentive.exportPayrollCsv(user.organizationId, yearMonth);
    }
    getOps(user, yearMonth) {
        this.incentive.requireOrg(user.organizationId);
        const now = new Date();
        const ym = yearMonth?.trim() ||
            `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`;
        return this.viewer(user).then((viewer) => this.incentive.getOps(user.organizationId, ym, viewer));
    }
    upsertAttendance(user, body) {
        this.incentive.requireOrg(user.organizationId);
        return this.incentive.upsertAttendance(user.organizationId, body);
    }
    patchAttendance(user, body) {
        return this.upsertAttendance(user, body);
    }
    upsertSurvey(user, body) {
        this.incentive.requireOrg(user.organizationId);
        return this.incentive.upsertSurvey(user.organizationId, body);
    }
    patchSurvey(user, body) {
        return this.upsertSurvey(user, body);
    }
    upsertChannel(user, body) {
        this.incentive.requireOrg(user.organizationId);
        return this.incentive.upsertChannel(user.organizationId, body);
    }
    patchChannel(user, body) {
        return this.upsertChannel(user, body);
    }
    createSpecialBonus(user, body) {
        this.incentive.requireOrg(user.organizationId);
        return this.incentive.createSpecialBonus(user.organizationId, body, user);
    }
    updateSpecialBonus(user, id, body) {
        this.incentive.requireOrg(user.organizationId);
        return this.incentive.updateSpecialBonus(user.organizationId, id, body);
    }
    deleteSpecialBonus(user, id) {
        this.incentive.requireOrg(user.organizationId);
        return this.incentive.deleteSpecialBonus(user.organizationId, id);
    }
    listPeriods(user) {
        this.incentive.requireOrg(user.organizationId);
        return this.viewer(user).then((viewer) => this.incentive.listPeriods(user.organizationId, viewer));
    }
    getPeriod(user, yearMonth) {
        this.incentive.requireOrg(user.organizationId);
        return this.viewer(user).then((viewer) => this.incentive.getPeriod(user.organizationId, yearMonth, viewer));
    }
    generatePeriod(user, yearMonth) {
        this.incentive.requireOrg(user.organizationId);
        return this.incentive.generatePeriod(user.organizationId, yearMonth, user);
    }
    approvePeriod(user, yearMonth) {
        this.incentive.requireOrg(user.organizationId);
        return this.incentive.approvePeriod(user.organizationId, yearMonth, user);
    }
    lockMonth(user, yearMonth) {
        this.incentive.requireOrg(user.organizationId);
        return this.incentive.lockMonth(user.organizationId, yearMonth, user);
    }
    unlockMonth(user, yearMonth) {
        this.incentive.requireOrg(user.organizationId);
        return this.incentive.unlockMonth(user.organizationId, yearMonth);
    }
    markPeriodPaid(user, yearMonth) {
        this.incentive.requireOrg(user.organizationId);
        return this.incentive.markPeriodPaid(user.organizationId, yearMonth, user);
    }
    seedDefaults(user) {
        this.incentive.requireOrg(user.organizationId);
        return this.incentive.seedDefaults(user.organizationId);
    }
    syncMissingSeed(user) {
        this.incentive.requireOrg(user.organizationId);
        return this.incentive.syncMissingSeed(user.organizationId);
    }
    listTeams(user) {
        this.incentive.requireOrg(user.organizationId);
        return this.incentive.listTeams(user.organizationId);
    }
    createTeam(user, body) {
        this.incentive.requireOrg(user.organizationId);
        return this.incentive.createTeam(user.organizationId, body);
    }
    updateTeam(user, id, body) {
        this.incentive.requireOrg(user.organizationId);
        return this.incentive.updateTeam(user.organizationId, id, body);
    }
    deleteTeam(user, id) {
        this.incentive.requireOrg(user.organizationId);
        return this.incentive.deleteTeam(user.organizationId, id);
    }
    listPlans(user) {
        this.incentive.requireOrg(user.organizationId);
        return this.incentive.listPlans(user.organizationId);
    }
    createPlan(user, body) {
        this.incentive.requireOrg(user.organizationId);
        return this.incentive.createPlan(user.organizationId, body);
    }
    updatePlan(user, id, body) {
        this.incentive.requireOrg(user.organizationId);
        return this.incentive.updatePlan(user.organizationId, id, body);
    }
    deletePlan(user, id) {
        this.incentive.requireOrg(user.organizationId);
        return this.incentive.deletePlan(user.organizationId, id);
    }
    listAssignments(user) {
        this.incentive.requireOrg(user.organizationId);
        return this.viewer(user).then((viewer) => this.incentive.listAssignments(user.organizationId, viewer));
    }
    createAssignment(user, body) {
        this.incentive.requireOrg(user.organizationId);
        return this.incentive.createAssignment(user.organizationId, body);
    }
    updateAssignment(user, id, body) {
        this.incentive.requireOrg(user.organizationId);
        return this.incentive.updateAssignment(user.organizationId, id, body);
    }
    deleteAssignment(user, id) {
        this.incentive.requireOrg(user.organizationId);
        return this.incentive.deleteAssignment(user.organizationId, id);
    }
    upsertSalary(user, body) {
        this.incentive.requireOrg(user.organizationId);
        return this.incentive.upsertSalary(user.organizationId, body);
    }
    upsertShifts(user, body) {
        this.incentive.requireOrg(user.organizationId);
        return this.incentive.upsertShifts(user.organizationId, body.shifts);
    }
    putManualActual(user, body) {
        this.incentive.requireOrg(user.organizationId);
        return this.incentive.upsertManualActual(user.organizationId, body, user);
    }
    patchManualActual(user, body) {
        this.incentive.requireOrg(user.organizationId);
        return this.incentive.upsertManualActual(user.organizationId, body, user);
    }
};
exports.IncentiveController = IncentiveController;
tslib_1.__decorate([
    (0, common_1.Get)('overview'),
    (0, decorators_1.RequirePermissions)('incentive.view'),
    (0, swagger_1.ApiOperation)({ summary: 'Incentive hub overview' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object]),
    tslib_1.__metadata("design:returntype", void 0)
], IncentiveController.prototype, "overview", null);
tslib_1.__decorate([
    (0, common_1.Get)('performance'),
    (0, decorators_1.RequirePermissions)('incentive.view'),
    (0, swagger_1.ApiOperation)({ summary: 'Monthly incentive performance from CRM orders' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Query)('yearMonth')),
    tslib_1.__param(2, (0, common_1.Query)('from')),
    tslib_1.__param(3, (0, common_1.Query)('to')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, String, String]),
    tslib_1.__metadata("design:returntype", void 0)
], IncentiveController.prototype, "performance", null);
tslib_1.__decorate([
    (0, common_1.Get)('my-summary'),
    (0, decorators_1.RequirePermissions)('incentive.view', 'dashboard.view'),
    (0, swagger_1.ApiOperation)({ summary: 'Signed-in agent incentive summary (dashboard)' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Query)('yearMonth')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String]),
    tslib_1.__metadata("design:returntype", void 0)
], IncentiveController.prototype, "mySummary", null);
tslib_1.__decorate([
    (0, common_1.Get)('periods/:yearMonth/export'),
    (0, decorators_1.RequirePermissions)('incentive.manage'),
    (0, swagger_1.ApiOperation)({
        summary: 'Payroll-ready CSV for an approved/paid incentive period',
    }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('yearMonth')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String]),
    tslib_1.__metadata("design:returntype", void 0)
], IncentiveController.prototype, "exportPayroll", null);
tslib_1.__decorate([
    (0, common_1.Get)('ops'),
    (0, decorators_1.RequirePermissions)('incentive.view'),
    (0, swagger_1.ApiOperation)({
        summary: 'Monthly attendance, survey, channel, and bonus operations',
    }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Query)('yearMonth')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String]),
    tslib_1.__metadata("design:returntype", void 0)
], IncentiveController.prototype, "getOps", null);
tslib_1.__decorate([
    (0, common_1.Put)('attendance'),
    (0, decorators_1.RequirePermissions)('incentive.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, AttendanceDto]),
    tslib_1.__metadata("design:returntype", void 0)
], IncentiveController.prototype, "upsertAttendance", null);
tslib_1.__decorate([
    (0, common_1.Patch)('attendance'),
    (0, decorators_1.RequirePermissions)('incentive.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, AttendanceDto]),
    tslib_1.__metadata("design:returntype", void 0)
], IncentiveController.prototype, "patchAttendance", null);
tslib_1.__decorate([
    (0, common_1.Put)('surveys'),
    (0, decorators_1.RequirePermissions)('incentive.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, SurveyDto]),
    tslib_1.__metadata("design:returntype", void 0)
], IncentiveController.prototype, "upsertSurvey", null);
tslib_1.__decorate([
    (0, common_1.Patch)('surveys'),
    (0, decorators_1.RequirePermissions)('incentive.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, SurveyDto]),
    tslib_1.__metadata("design:returntype", void 0)
], IncentiveController.prototype, "patchSurvey", null);
tslib_1.__decorate([
    (0, common_1.Put)('channels'),
    (0, decorators_1.RequirePermissions)('incentive.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, ChannelDto]),
    tslib_1.__metadata("design:returntype", void 0)
], IncentiveController.prototype, "upsertChannel", null);
tslib_1.__decorate([
    (0, common_1.Patch)('channels'),
    (0, decorators_1.RequirePermissions)('incentive.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, ChannelDto]),
    tslib_1.__metadata("design:returntype", void 0)
], IncentiveController.prototype, "patchChannel", null);
tslib_1.__decorate([
    (0, common_1.Post)('special-bonuses'),
    (0, decorators_1.RequirePermissions)('incentive.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, SpecialBonusDto]),
    tslib_1.__metadata("design:returntype", void 0)
], IncentiveController.prototype, "createSpecialBonus", null);
tslib_1.__decorate([
    (0, common_1.Patch)('special-bonuses/:id'),
    (0, decorators_1.RequirePermissions)('incentive.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__param(2, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, UpdateSpecialBonusDto]),
    tslib_1.__metadata("design:returntype", void 0)
], IncentiveController.prototype, "updateSpecialBonus", null);
tslib_1.__decorate([
    (0, common_1.Delete)('special-bonuses/:id'),
    (0, decorators_1.RequirePermissions)('incentive.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String]),
    tslib_1.__metadata("design:returntype", void 0)
], IncentiveController.prototype, "deleteSpecialBonus", null);
tslib_1.__decorate([
    (0, common_1.Get)('periods'),
    (0, decorators_1.RequirePermissions)('incentive.view'),
    (0, swagger_1.ApiOperation)({ summary: 'List generated incentive periods' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object]),
    tslib_1.__metadata("design:returntype", void 0)
], IncentiveController.prototype, "listPeriods", null);
tslib_1.__decorate([
    (0, common_1.Get)('periods/:yearMonth'),
    (0, decorators_1.RequirePermissions)('incentive.view'),
    (0, swagger_1.ApiOperation)({ summary: 'Get a generated incentive period' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('yearMonth')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String]),
    tslib_1.__metadata("design:returntype", void 0)
], IncentiveController.prototype, "getPeriod", null);
tslib_1.__decorate([
    (0, common_1.Post)('periods/:yearMonth/generate'),
    (0, decorators_1.RequirePermissions)('incentive.manage'),
    (0, swagger_1.ApiOperation)({ summary: 'Generate or refresh a draft incentive period' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('yearMonth')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String]),
    tslib_1.__metadata("design:returntype", void 0)
], IncentiveController.prototype, "generatePeriod", null);
tslib_1.__decorate([
    (0, common_1.Patch)('periods/:yearMonth/approve'),
    (0, decorators_1.RequirePermissions)('incentive.manage'),
    (0, swagger_1.ApiOperation)({ summary: 'Approve a draft incentive period' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('yearMonth')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String]),
    tslib_1.__metadata("design:returntype", void 0)
], IncentiveController.prototype, "approvePeriod", null);
tslib_1.__decorate([
    (0, common_1.Post)('periods/:yearMonth/lock'),
    (0, decorators_1.RequirePermissions)('incentive.manage'),
    (0, swagger_1.ApiOperation)({ summary: 'Snapshot and lock a month so KPI totals no longer move' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('yearMonth')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String]),
    tslib_1.__metadata("design:returntype", void 0)
], IncentiveController.prototype, "lockMonth", null);
tslib_1.__decorate([
    (0, common_1.Post)('periods/:yearMonth/unlock'),
    (0, decorators_1.RequirePermissions)('incentive.manage'),
    (0, swagger_1.ApiOperation)({ summary: 'Reopen a locked month (not paid) for live recalculation' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('yearMonth')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String]),
    tslib_1.__metadata("design:returntype", void 0)
], IncentiveController.prototype, "unlockMonth", null);
tslib_1.__decorate([
    (0, common_1.Patch)('periods/:yearMonth/paid'),
    (0, decorators_1.RequirePermissions)('incentive.manage'),
    (0, swagger_1.ApiOperation)({ summary: 'Mark an approved incentive period paid' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('yearMonth')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String]),
    tslib_1.__metadata("design:returntype", void 0)
], IncentiveController.prototype, "markPeriodPaid", null);
tslib_1.__decorate([
    (0, common_1.Post)('seed-defaults'),
    (0, decorators_1.RequirePermissions)('incentive.manage'),
    (0, swagger_1.ApiOperation)({ summary: 'Seed Laam-style default teams/plans (once)' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object]),
    tslib_1.__metadata("design:returntype", void 0)
], IncentiveController.prototype, "seedDefaults", null);
tslib_1.__decorate([
    (0, common_1.Post)('seed-sync-missing'),
    (0, decorators_1.RequirePermissions)('incentive.manage'),
    (0, swagger_1.ApiOperation)({
        summary: 'Add missing Laam seed teams and plans without wiping data',
    }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object]),
    tslib_1.__metadata("design:returntype", void 0)
], IncentiveController.prototype, "syncMissingSeed", null);
tslib_1.__decorate([
    (0, common_1.Get)('teams'),
    (0, decorators_1.RequirePermissions)('incentive.view'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object]),
    tslib_1.__metadata("design:returntype", void 0)
], IncentiveController.prototype, "listTeams", null);
tslib_1.__decorate([
    (0, common_1.Post)('teams'),
    (0, decorators_1.RequirePermissions)('incentive.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, CreateTeamDto]),
    tslib_1.__metadata("design:returntype", void 0)
], IncentiveController.prototype, "createTeam", null);
tslib_1.__decorate([
    (0, common_1.Patch)('teams/:id'),
    (0, decorators_1.RequirePermissions)('incentive.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__param(2, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, UpdateTeamDto]),
    tslib_1.__metadata("design:returntype", void 0)
], IncentiveController.prototype, "updateTeam", null);
tslib_1.__decorate([
    (0, common_1.Delete)('teams/:id'),
    (0, decorators_1.RequirePermissions)('incentive.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String]),
    tslib_1.__metadata("design:returntype", void 0)
], IncentiveController.prototype, "deleteTeam", null);
tslib_1.__decorate([
    (0, common_1.Get)('plans'),
    (0, decorators_1.RequirePermissions)('incentive.view'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object]),
    tslib_1.__metadata("design:returntype", void 0)
], IncentiveController.prototype, "listPlans", null);
tslib_1.__decorate([
    (0, common_1.Post)('plans'),
    (0, decorators_1.RequirePermissions)('incentive.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, CreatePlanDto]),
    tslib_1.__metadata("design:returntype", void 0)
], IncentiveController.prototype, "createPlan", null);
tslib_1.__decorate([
    (0, common_1.Patch)('plans/:id'),
    (0, decorators_1.RequirePermissions)('incentive.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__param(2, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, UpdatePlanDto]),
    tslib_1.__metadata("design:returntype", void 0)
], IncentiveController.prototype, "updatePlan", null);
tslib_1.__decorate([
    (0, common_1.Delete)('plans/:id'),
    (0, decorators_1.RequirePermissions)('incentive.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String]),
    tslib_1.__metadata("design:returntype", void 0)
], IncentiveController.prototype, "deletePlan", null);
tslib_1.__decorate([
    (0, common_1.Get)('assignments'),
    (0, decorators_1.RequirePermissions)('incentive.view'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object]),
    tslib_1.__metadata("design:returntype", void 0)
], IncentiveController.prototype, "listAssignments", null);
tslib_1.__decorate([
    (0, common_1.Post)('assignments'),
    (0, decorators_1.RequirePermissions)('incentive.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, CreateAssignmentDto]),
    tslib_1.__metadata("design:returntype", void 0)
], IncentiveController.prototype, "createAssignment", null);
tslib_1.__decorate([
    (0, common_1.Patch)('assignments/:id'),
    (0, decorators_1.RequirePermissions)('incentive.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__param(2, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, UpdateAssignmentDto]),
    tslib_1.__metadata("design:returntype", void 0)
], IncentiveController.prototype, "updateAssignment", null);
tslib_1.__decorate([
    (0, common_1.Delete)('assignments/:id'),
    (0, decorators_1.RequirePermissions)('incentive.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String]),
    tslib_1.__metadata("design:returntype", void 0)
], IncentiveController.prototype, "deleteAssignment", null);
tslib_1.__decorate([
    (0, common_1.Patch)('salary'),
    (0, decorators_1.RequirePermissions)('incentive.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, SalaryDto]),
    tslib_1.__metadata("design:returntype", void 0)
], IncentiveController.prototype, "upsertSalary", null);
tslib_1.__decorate([
    (0, common_1.Patch)('shifts'),
    (0, decorators_1.RequirePermissions)('incentive.manage'),
    (0, swagger_1.ApiOperation)({ summary: 'Update organization incentive shift templates' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, ShiftsDto]),
    tslib_1.__metadata("design:returntype", void 0)
], IncentiveController.prototype, "upsertShifts", null);
tslib_1.__decorate([
    (0, common_1.Put)('manual-actuals'),
    (0, decorators_1.RequirePermissions)('incentive.manage'),
    (0, swagger_1.ApiOperation)({
        summary: 'Create or replace a monthly manual incentive actual',
    }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, ManualActualDto]),
    tslib_1.__metadata("design:returntype", void 0)
], IncentiveController.prototype, "putManualActual", null);
tslib_1.__decorate([
    (0, common_1.Patch)('manual-actuals'),
    (0, decorators_1.RequirePermissions)('incentive.manage'),
    (0, swagger_1.ApiOperation)({
        summary: 'Create or update a monthly manual incentive actual',
    }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, ManualActualDto]),
    tslib_1.__metadata("design:returntype", void 0)
], IncentiveController.prototype, "patchManualActual", null);
exports.IncentiveController = IncentiveController = tslib_1.__decorate([
    (0, swagger_1.ApiTags)('CRM — Incentive'),
    (0, common_1.Controller)('crm/incentive'),
    tslib_1.__metadata("design:paramtypes", [incentive_service_1.IncentiveService,
        permission_resolver_service_1.PermissionResolverService])
], IncentiveController);
