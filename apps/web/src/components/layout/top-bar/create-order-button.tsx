import Link from 'next/link';
import { Plus } from 'lucide-react';

import { Can } from '@/components/auth/can';
import { Button } from '@/components/ui/button';

export function CreateOrderButton() {
  return (
    <Can permission="orders.create">
      <Button size="icon" className="size-8 shrink-0 rounded-lg" asChild>
        <Link href="/dashboard/orders/new" aria-label="Create order" title="Create order">
          <Plus className="size-4" />
        </Link>
      </Button>
    </Can>
  );
}
