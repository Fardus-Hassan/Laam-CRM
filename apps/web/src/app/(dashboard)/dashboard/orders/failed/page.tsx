import { redirect } from 'next/navigation';

/** Failed orders were merged into Incomplete orders. */
export default function FailedOrdersPage() {
  redirect('/dashboard/orders?status=incomplete');
}
