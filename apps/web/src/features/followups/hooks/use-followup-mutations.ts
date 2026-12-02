'use client';

import * as React from 'react';
import { toast } from 'sonner';

import { assertBulkItem, useBulkProgress } from '@/components/bulk-progress/bulk-progress-provider';
import { followupsApi } from '@/features/followups/api/followups-api';
import { invalidateFollowupQueryCaches } from '@/features/followups/data/followup-query-cache';

export function useFollowupMutations() {
  const [isLoading, setIsLoading] = React.useState(false);
  const { run } = useBulkProgress();

  async function updateFollowup(
    id: string,
    patch: Parameters<typeof followupsApi.updateFollowup>[1],
  ) {
    setIsLoading(true);
    try {
      const followup = await followupsApi.updateFollowup(id, patch);
      invalidateFollowupQueryCaches();
      return followup;
    } finally {
      setIsLoading(false);
    }
  }

  async function bulkAction(payload: Parameters<typeof followupsApi.bulkAction>[0]) {
    const ids = [...new Set(payload.followupIds.filter(Boolean))];
    setIsLoading(true);
    try {
      if (ids.length > 1) {
        const progress = await run({
          title: 'Updating follow-ups',
          items: ids,
          work: (id) => assertBulkItem(followupsApi.bulkAction({ ...payload, followupIds: [id] })),
        });
        invalidateFollowupQueryCaches();
        return {
          successCount: progress.successCount,
          failedCount: progress.failedCount,
          message: progress.summary,
        };
      }
      const result = await followupsApi.bulkAction({ ...payload, followupIds: ids });
      toast.success(result.message ?? 'Bulk action completed');
      invalidateFollowupQueryCaches();
      return result;
    } finally {
      setIsLoading(false);
    }
  }

  return { updateFollowup, bulkAction, isLoading };
}
