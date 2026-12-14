'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

/** @deprecated Use AddPurchaseDialog from the purchases list. */
export function CreatePurchasePage() {
  const router = useRouter();
  useEffect(() => {
    router.replace('/dashboard/inventory/purchase');
  }, [router]);
  return null;
}
