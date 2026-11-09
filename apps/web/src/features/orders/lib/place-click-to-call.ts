import { toast } from 'sonner';

import { clickToCallApi } from '@/features/orders/api/click-to-call-api';

/** Dial via iHelpBD click-to-call; offers Hang up on success. */
export async function placeClickToCall(input: {
  phoneNumber: string;
  orderId?: string;
}): Promise<void> {
  try {
    const result = await clickToCallApi.dial({
      phoneNumber: input.phoneNumber,
      orderId: input.orderId,
    });
    toast.success(result.message || `Calling ${result.phoneNumber}`, {
      action: {
        label: 'Hang up',
        onClick: () => {
          void clickToCallApi
            .hangup()
            .then((r) => toast.success(r.message || 'Call hung up'))
            .catch((e) =>
              toast.error(e instanceof Error ? e.message : 'Hang up failed'),
            );
        },
      },
      duration: 60_000,
    });
  } catch (e) {
    toast.error(e instanceof Error ? e.message : 'Click-to-call failed');
  }
}
