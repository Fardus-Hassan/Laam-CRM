import { z } from 'zod';

import type { Permission } from './permission-catalog.js';

export const notificationTypeSchema = z.enum([
  'failed_login',
  'system',
  'low_stock',
  'overdue_followup',
  'courier_update',
  'ticket',
  'payment_due',
  'attendance_alert',
  'leave_request',
  /** Employee-facing leave approve / reject / revoke */
  'leave_update',
  /** Probation/intern/trainee end or promotion review approaching */
  'hr_career_due',
  /** Employee self-service profile change waiting for HR approval */
  'hr_profile_request',
  /** New purchase waiting for cost + stock approval */
  'purchase_approval',
  /** Purchase was approved — notify the creator */
  'purchase_approved',
]);
export type NotificationType = z.infer<typeof notificationTypeSchema>;

export const NOTIFICATION_TYPES: NotificationType[] = [
  'failed_login',
  'system',
  'low_stock',
  'overdue_followup',
  'courier_update',
  'ticket',
  'payment_due',
  'attendance_alert',
  'leave_request',
  'leave_update',
  'hr_career_due',
  'hr_profile_request',
  'purchase_approval',
  'purchase_approved',
];

export const appNotificationSchema = z.object({
  id: z.string(),
  type: notificationTypeSchema,
  title: z.string(),
  body: z.string(),
  href: z.string().optional(),
  createdAt: z.string(),
  isRead: z.boolean(),
});
export type AppNotification = z.infer<typeof appNotificationSchema>;

export const notificationListPageSchema = z.object({
  items: z.array(appNotificationSchema),
  nextCursor: z.string().nullable(),
});
export type NotificationListPage = z.infer<typeof notificationListPageSchema>;

/** Maps notification type → RBAC permission used for role-based delivery. */
export const NOTIFICATION_TYPE_PERMISSION: Record<NotificationType, Permission> = {
  failed_login: 'notifications.failed_login',
  system: 'notifications.system',
  low_stock: 'notifications.low_stock',
  overdue_followup: 'notifications.overdue_followup',
  courier_update: 'notifications.courier_update',
  ticket: 'notifications.ticket',
  payment_due: 'notifications.payment_due',
  attendance_alert: 'notifications.attendance',
  leave_request: 'leave.manage',
  leave_update: 'leave.view',
  hr_career_due: 'attendance.manage',
  hr_profile_request: 'attendance.manage',
  purchase_approval: 'inventory.approve',
  purchase_approved: 'inventory.approve',
};

export function permissionForNotificationType(type: NotificationType): Permission {
  return NOTIFICATION_TYPE_PERMISSION[type];
}

/** Anyone who can open My leave should see personal leave decision alerts. */
function canSeeLeaveUpdates(permissions: ReadonlySet<string>): boolean {
  return (
    permissions.has('leave.view') ||
    permissions.has('leave.manage') ||
    permissions.has('dashboard.view') ||
    permissions.has('attendance.view')
  );
}

export function notificationTypesForPermissions(
  permissions: readonly string[],
): NotificationType[] {
  const set = new Set(permissions);
  const types = NOTIFICATION_TYPES.filter((type) =>
    set.has(NOTIFICATION_TYPE_PERMISSION[type]),
  );
  if (!types.includes('leave_update') && canSeeLeaveUpdates(set)) {
    types.push('leave_update');
  }
  // Legacy custom roles may still have purchase without approve.
  if (
    set.has('inventory.purchase') &&
    !set.has('inventory.approve')
  ) {
    if (!types.includes('purchase_approval')) types.push('purchase_approval');
    if (!types.includes('purchase_approved')) types.push('purchase_approved');
  }
  return types;
}
