export type ScanMatch = {
  id: string;
  orderNumber: string;
  customerName: string;
  status: string;
  deleted: boolean;
};

export type ScanVerdict =
  | { kind: 'stop'; title: string; detail: string }
  | { kind: 'move'; order: ScanMatch };

export function judgeScan(input: {
  code: string;
  orders: ScanMatch[];
  sourceStatus: string;
  sourceLabel: string;
  targetStatus: string;
  targetLabel: string;
  labelFor?: (slug: string) => string;
  needsWarehouse: boolean;
  warehouseId: string;
  needsHoldDate: boolean;
  hasHoldDate: boolean;
}): ScanVerdict {
  const code = input.code.trim().replace(/^#/, '');
  const labelFor = input.labelFor ?? ((slug: string) => slug);
  if (!input.targetStatus.trim()) {
    return {
      kind: 'stop',
      title: code,
      detail: 'Choose the status this parcel should move to.',
    };
  }
  if (input.needsWarehouse && !input.warehouseId.trim()) {
    return {
      kind: 'stop',
      title: code,
      detail: 'Choose a warehouse first. That status cuts stock.',
    };
  }
  if (input.needsHoldDate && !input.hasHoldDate) {
    return {
      kind: 'stop',
      title: code,
      detail: 'Choose a follow-up date for Hold.',
    };
  }

  const active = input.orders.filter((order) => !order.deleted);
  if (!input.orders.length) {
    return {
      kind: 'stop',
      title: code,
      detail: 'No order found for this barcode.',
    };
  }
  if (!active.length) {
    return {
      kind: 'stop',
      title: input.orders[0]?.orderNumber || code,
      detail: 'This order is in the recycle bin.',
    };
  }

  const inSource = active.filter((order) => order.status === input.sourceStatus);
  const names = (rows: ScanMatch[]) =>
    rows
      .slice(0, 4)
      .map((row) => `${row.orderNumber} · ${labelFor(row.status)}`)
      .join(', ');

  if (inSource.length > 1) {
    return {
      kind: 'stop',
      title: code,
      detail: `More than one order in ${input.sourceLabel}. ${names(inSource)}`,
    };
  }
  if (!inSource.length) {
    const only = active.length === 1 ? active[0] : undefined;
    if (only && only.status === input.targetStatus) {
      return {
        kind: 'stop',
        title: only.orderNumber,
        detail: `Already in ${input.targetLabel}. Not moved again.`,
      };
    }
    return {
      kind: 'stop',
      title: only?.orderNumber || code,
      detail: only
        ? `This order is in ${labelFor(only.status)}, not ${input.sourceLabel}.`
        : `None of these orders are in ${input.sourceLabel}. ${names(active)}`,
    };
  }

  const order = inSource[0]!;
  if (order.status === input.targetStatus) {
    return {
      kind: 'stop',
      title: order.orderNumber,
      detail: `Already in ${input.targetLabel}. Not moved again.`,
    };
  }
  return { kind: 'move', order };
}

/** Whether a scan may be added to the holding table. Status is not changed here. */
export function admitScan(input: {
  code: string;
  orders: ScanMatch[];
  sourceStatus: string;
  sourceLabel: string;
  alreadyIds: ReadonlySet<string>;
  labelFor?: (slug: string) => string;
}): ScanVerdict {
  const code = input.code.trim().replace(/^#/, '');
  const labelFor = input.labelFor ?? ((slug: string) => slug);
  const active = input.orders.filter((order) => !order.deleted);
  if (!input.orders.length) {
    return { kind: 'stop', title: code, detail: 'No order found for this barcode.' };
  }
  if (!active.length) {
    return {
      kind: 'stop',
      title: input.orders[0]?.orderNumber || code,
      detail: 'This order is in the recycle bin.',
    };
  }
  const inSource = active.filter((order) => order.status === input.sourceStatus);
  if (inSource.length > 1) {
    return {
      kind: 'stop',
      title: code,
      detail: `More than one order in ${input.sourceLabel}. Scan the order number.`,
    };
  }
  if (!inSource.length) {
    const only = active.length === 1 ? active[0] : undefined;
    return {
      kind: 'stop',
      title: only?.orderNumber || code,
      detail: only
        ? `This order is in ${labelFor(only.status)}, not ${input.sourceLabel}.`
        : `None of these orders are in ${input.sourceLabel}.`,
    };
  }
  const order = inSource[0]!;
  if (input.alreadyIds.has(order.id)) {
    return {
      kind: 'stop',
      title: order.orderNumber,
      detail: 'Already in the scan list.',
    };
  }
  return { kind: 'move', order };
}
