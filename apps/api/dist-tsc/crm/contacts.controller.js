"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ContactsController = void 0;
const tslib_1 = require("tslib");
const common_1 = require("@nestjs/common");
const swagger_1 = require("@nestjs/swagger");
const class_validator_1 = require("class-validator");
const decorators_1 = require("../common/decorators");
const contacts_service_1 = require("./contacts.service");
class CreateContactDto {
}
tslib_1.__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    (0, class_validator_1.MaxLength)(200),
    tslib_1.__metadata("design:type", String)
], CreateContactDto.prototype, "name", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    (0, class_validator_1.MaxLength)(40),
    tslib_1.__metadata("design:type", String)
], CreateContactDto.prototype, "phone", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.ValidateIf)((_, v) => v !== '' && v != null),
    (0, class_validator_1.IsEmail)(),
    tslib_1.__metadata("design:type", String)
], CreateContactDto.prototype, "email", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsIn)(['customer', 'supplier', 'partner', 'other']),
    tslib_1.__metadata("design:type", String)
], CreateContactDto.prototype, "contactType", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(200),
    tslib_1.__metadata("design:type", String)
], CreateContactDto.prototype, "organizationName", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(120),
    tslib_1.__metadata("design:type", String)
], CreateContactDto.prototype, "roleLabel", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], CreateContactDto.prototype, "source", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(120),
    tslib_1.__metadata("design:type", String)
], CreateContactDto.prototype, "area", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(120),
    tslib_1.__metadata("design:type", String)
], CreateContactDto.prototype, "district", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(500),
    tslib_1.__metadata("design:type", String)
], CreateContactDto.prototype, "address", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(120),
    tslib_1.__metadata("design:type", String)
], CreateContactDto.prototype, "assignedAgentName", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(2000),
    tslib_1.__metadata("design:type", String)
], CreateContactDto.prototype, "notes", void 0);
class BulkContactsDto {
}
tslib_1.__decorate([
    (0, class_validator_1.IsArray)(),
    (0, class_validator_1.IsString)({ each: true }),
    tslib_1.__metadata("design:type", Array)
], BulkContactsDto.prototype, "contactIds", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], BulkContactsDto.prototype, "note", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], BulkContactsDto.prototype, "assignedAgentName", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], BulkContactsDto.prototype, "followUpDue", void 0);
let ContactsController = class ContactsController {
    constructor(contacts) {
        this.contacts = contacts;
    }
    list(user, segment, contactType, source, search, page = '1', pageSize = '20') {
        this.contacts.requireOrg(user.organizationId);
        return this.contacts.list(user.organizationId, {
            segment,
            contactType: contactType,
            source: source,
            search,
            page: Number(page) || 1,
            pageSize: Number(pageSize) || 20,
        });
    }
    bulk(user, body) {
        this.contacts.requireOrg(user.organizationId);
        return this.contacts.bulkAction(user.organizationId, body);
    }
    get(user, id) {
        this.contacts.requireOrg(user.organizationId);
        return this.contacts.get(user.organizationId, id);
    }
    create(user, body) {
        this.contacts.requireOrg(user.organizationId);
        const payload = {
            name: body.name,
            phone: body.phone,
            email: body.email,
            contactType: body.contactType ?? 'other',
            organizationName: body.organizationName,
            roleLabel: body.roleLabel,
            source: body.source ?? 'call',
            area: body.area,
            district: body.district,
            address: body.address,
            assignedAgentName: body.assignedAgentName,
            notes: body.notes,
        };
        return this.contacts.create(user.organizationId, payload);
    }
    update(user, id, body) {
        this.contacts.requireOrg(user.organizationId);
        return this.contacts.update(user.organizationId, id, body);
    }
    async remove(user, id) {
        this.contacts.requireOrg(user.organizationId);
        await this.contacts.remove(user.organizationId, id);
    }
};
exports.ContactsController = ContactsController;
tslib_1.__decorate([
    (0, common_1.Get)(),
    (0, decorators_1.RequirePermissions)('contacts.view'),
    (0, swagger_1.ApiOperation)({ summary: 'List contacts (suppliers, partners, other)' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Query)('segment')),
    tslib_1.__param(2, (0, common_1.Query)('contactType')),
    tslib_1.__param(3, (0, common_1.Query)('source')),
    tslib_1.__param(4, (0, common_1.Query)('search')),
    tslib_1.__param(5, (0, common_1.Query)('page')),
    tslib_1.__param(6, (0, common_1.Query)('pageSize')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, String, String, String, Object, Object]),
    tslib_1.__metadata("design:returntype", void 0)
], ContactsController.prototype, "list", null);
tslib_1.__decorate([
    (0, common_1.Post)('bulk'),
    (0, decorators_1.RequirePermissions)('contacts.edit'),
    (0, swagger_1.ApiOperation)({ summary: 'Bulk update contacts' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, BulkContactsDto]),
    tslib_1.__metadata("design:returntype", void 0)
], ContactsController.prototype, "bulk", null);
tslib_1.__decorate([
    (0, common_1.Get)(':id'),
    (0, decorators_1.RequirePermissions)('contacts.view'),
    (0, swagger_1.ApiOperation)({ summary: 'Get contact' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String]),
    tslib_1.__metadata("design:returntype", void 0)
], ContactsController.prototype, "get", null);
tslib_1.__decorate([
    (0, common_1.Post)(),
    (0, decorators_1.RequirePermissions)('contacts.create'),
    (0, swagger_1.ApiOperation)({ summary: 'Create contact' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, CreateContactDto]),
    tslib_1.__metadata("design:returntype", void 0)
], ContactsController.prototype, "create", null);
tslib_1.__decorate([
    (0, common_1.Patch)(':id'),
    (0, decorators_1.RequirePermissions)('contacts.edit'),
    (0, swagger_1.ApiOperation)({ summary: 'Update contact' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__param(2, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, CreateContactDto]),
    tslib_1.__metadata("design:returntype", void 0)
], ContactsController.prototype, "update", null);
tslib_1.__decorate([
    (0, common_1.Delete)(':id'),
    (0, decorators_1.RequirePermissions)('contacts.delete'),
    (0, common_1.HttpCode)(204),
    (0, swagger_1.ApiOperation)({ summary: 'Delete contact' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String]),
    tslib_1.__metadata("design:returntype", Promise)
], ContactsController.prototype, "remove", null);
exports.ContactsController = ContactsController = tslib_1.__decorate([
    (0, swagger_1.ApiTags)('CRM — Contacts'),
    (0, common_1.Controller)('crm/contacts'),
    tslib_1.__metadata("design:paramtypes", [contacts_service_1.ContactsService])
], ContactsController);
