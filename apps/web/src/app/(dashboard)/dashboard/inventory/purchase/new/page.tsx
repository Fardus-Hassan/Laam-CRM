import { redirect } from 'next/navigation';

/** Legacy URL — create flow lives in the purchases list modal. */
export default function NewPurchasePage() {
  redirect('/dashboard/inventory/purchase');
}
