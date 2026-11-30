'use client';

import type { FollowupListQuery, FollowupListResponse } from '@laam/types';

import { followupsApi } from '@/features/followups/api/followups-api';
import { followupListCache } from '@/features/followups/data/followup-query-cache';
import { useSplitList } from '@/lib/use-ttl-list';

type FollowupListPart = FollowupListQuery & { part?: 'rows' | 'summary' };

export function useFollowupsList(query: FollowupListQuery, listVersion = 0) {
  return useSplitList({
    query,
    version: listVersion,
    cache: followupListCache,
    errorMessage: 'Failed to load follow-ups.',
    fetchRows: (q) => followupsApi.listFollowups({ ...q, part: 'rows' } as FollowupListPart),
    fetchSummary: (q) =>
      followupsApi.listFollowups({ ...q, part: 'summary' } as FollowupListPart),
    merge: (rows, summary): FollowupListResponse => ({
      ...rows,
      total: summary.total || rows.total,
      summary: summary.summary,
      filters: summary.filters,
    }),
  });
}
