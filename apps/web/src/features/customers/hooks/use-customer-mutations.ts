'use client';

import * as React from 'react';
import type { CustomerStatus } from '@laam/types';
import { toast } from 'sonner';

import { assertBulkItem, useBulkProgress } from '@/components/bulk-progress/bulk-progress-provider';
import { customersApi } from '@/features/customers/api/customers-api';
import { invalidateCustomerQueryCaches } from '@/features/customers/data/customer-query-cache';

export function useCustomerMutations() {
  const [isLoading, setIsLoading] = React.useState(false);
  const { run } = useBulkProgress();

  const updateCustomer = React.useCallback(
    async (customerId: string, patch: Parameters<typeof customersApi.updateCustomer>[1]) => {
      setIsLoading(true);
      try {
        const customer = await customersApi.updateCustomer(customerId, patch);
        toast.success('Customer updated');
        invalidateCustomerQueryCaches();
        return customer;
      } catch (error) {
        toast.error(error instanceof Error ? error.message : 'Update failed');
        throw error;
      } finally {
        setIsLoading(false);
      }
    },
    [],
  );

  const bulkAction = React.useCallback(
    async (payload: Parameters<typeof customersApi.bulkAction>[0]) => {
      const ids = [...new Set(payload.customerIds.filter(Boolean))];
      const agentNames = [
        ...new Set(
          (payload.assignedAgentNames ?? [])
            .map((name) => name.trim())
            .filter(Boolean),
        ),
      ];
      if (payload.assignedAgentName?.trim() && agentNames.length === 0) {
        agentNames.push(payload.assignedAgentName.trim());
      }
      const isAssign = agentNames.length > 0;
      setIsLoading(true);
      try {
        if (ids.length > 1) {
          const progress = await run({
            title: isAssign ? 'Assign to agents' : 'Updating customers',
            items: ids.map((id, index) => ({
              id,
              assignedAgentName: isAssign
                ? agentNames[index % agentNames.length]!
                : payload.assignedAgentName,
            })),
            work: (item) => {
              const userIds = (payload.assignedUserIds ?? []).filter(Boolean);
              const assignedUserId =
                isAssign && userIds.length > 0
                  ? userIds[ids.indexOf(item.id) % userIds.length]
                  : undefined;
              return assertBulkItem(
                customersApi.bulkAction({
                  ...payload,
                  customerIds: [item.id],
                  assignedAgentName: item.assignedAgentName,
                  assignedAgentNames: undefined,
                  assignedUserIds: assignedUserId ? [assignedUserId] : undefined,
                }),
              );
            },
          });
          invalidateCustomerQueryCaches();
          return {
            successCount: progress.successCount,
            failedCount: progress.failedCount,
            message: progress.summary,
          };
        }
        const result = await customersApi.bulkAction({
          ...payload,
          customerIds: ids,
          assignedAgentName: isAssign ? agentNames[0] : payload.assignedAgentName,
          assignedAgentNames: isAssign && agentNames.length > 1 ? agentNames : undefined,
        });
        toast.success(result.message ?? `Updated ${result.successCount} customer(s)`);
        invalidateCustomerQueryCaches();
        return result;
      } catch (error) {
        toast.error(error instanceof Error ? error.message : 'Bulk action failed');
        throw error;
      } finally {
        setIsLoading(false);
      }
    },
    [run],
  );

  return { isLoading, updateCustomer, bulkAction };
}

export function useCustomerDetailMutations(
  customerId: string | null,
  onUpdated?: (customer: Awaited<ReturnType<typeof customersApi.getCustomer>>) => void,
) {
  const { updateCustomer, isLoading } = useCustomerMutations();

  const saveNotes = React.useCallback(
    async (notes: string) => {
      if (!customerId) return;
      const updated = await updateCustomer(customerId, { notes });
      onUpdated?.(updated);
    },
    [customerId, onUpdated, updateCustomer],
  );

  const changeStatus = React.useCallback(
    async (status: CustomerStatus) => {
      if (!customerId) return;
      const updated = await updateCustomer(customerId, { status });
      onUpdated?.(updated);
    },
    [customerId, onUpdated, updateCustomer],
  );

  const saveTags = React.useCallback(
    async (tags: string[]) => {
      if (!customerId) return;
      const updated = await updateCustomer(customerId, { tags });
      onUpdated?.(updated);
    },
    [customerId, onUpdated, updateCustomer],
  );

  return { isLoading, saveNotes, changeStatus, saveTags, updateCustomer };
}
