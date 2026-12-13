import { redirect } from 'next/navigation';

/** Detail lives in the purchases list modal (`?view=`). */
export default async function PurchaseDetailRoutePage({
  params,
}: {
  params: Promise<{ purchaseId: string }>;
}) {
  const { purchaseId } = await params;
  redirect(`/dashboard/inventory/purchase?view=${encodeURIComponent(purchaseId)}`);
}
