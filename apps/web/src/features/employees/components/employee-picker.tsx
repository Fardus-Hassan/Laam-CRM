'use client';

import * as React from 'react';

import {
  FormCombobox,
  type FormComboboxOption,
} from '@/components/form/form-combobox';
import { attendanceApi } from '@/features/settings/api/attendance-api';

type EmployeePickerProps = {
  value: string;
  onChange: (employeeId: string) => void;
  /** Include an empty option (e.g. “All employees”). */
  allowEmpty?: boolean;
  emptyLabel?: string;
  status?: 'active' | 'inactive' | 'all';
  placeholder?: string;
  searchPlaceholder?: string;
  disabled?: boolean;
  className?: string;
  portal?: boolean;
  /** Extra description under the name (default: PIN). */
  showPin?: boolean;
};

/**
 * Server-backed employee select — never loads the full org roster.
 * Searches via `listEmployeesPaged` (q + pageSize 40).
 */
export function EmployeePicker({
  value,
  onChange,
  allowEmpty = false,
  emptyLabel = 'All employees',
  status = 'active',
  placeholder = 'Select employee',
  searchPlaceholder = 'Search name / PIN / code…',
  disabled,
  className,
  portal = false,
  showPin = true,
}: EmployeePickerProps) {
  const [options, setOptions] = React.useState<FormComboboxOption[]>([]);
  const [selected, setSelected] = React.useState<FormComboboxOption | null>(
    null,
  );
  const [query, setQuery] = React.useState('');
  const [debouncedQuery, setDebouncedQuery] = React.useState('');
  const [loading, setLoading] = React.useState(false);

  React.useEffect(() => {
    const t = window.setTimeout(() => setDebouncedQuery(query.trim()), 280);
    return () => window.clearTimeout(t);
  }, [query]);

  const load = React.useCallback(async () => {
    setLoading(true);
    try {
      const result = await attendanceApi.listEmployeesPaged({
        status,
        q: debouncedQuery || undefined,
        page: 1,
        pageSize: 40,
        sortBy: 'name',
        sortDir: 'asc',
      });
      const next: FormComboboxOption[] = result.items.map((e) => ({
        value: e.id,
        label: e.name,
        description: showPin ? `PIN ${e.devicePin}` : undefined,
      }));
      if (allowEmpty) {
        next.unshift({ value: '', label: emptyLabel });
      }
      if (
        selected &&
        selected.value &&
        !next.some((o) => o.value === selected.value)
      ) {
        next.unshift(selected);
      }
      setOptions(next);
    } catch {
      setOptions(
        allowEmpty
          ? [{ value: '', label: emptyLabel }, ...(selected ? [selected] : [])]
          : selected
            ? [selected]
            : [],
      );
    } finally {
      setLoading(false);
    }
  }, [
    allowEmpty,
    debouncedQuery,
    emptyLabel,
    selected,
    showPin,
    status,
  ]);

  React.useEffect(() => {
    void load();
  }, [load]);

  React.useEffect(() => {
    if (!value) {
      setSelected(null);
      return;
    }
    if (selected?.value === value) return;
    const fromOptions = options.find((o) => o.value === value);
    if (fromOptions) {
      setSelected(fromOptions);
      return;
    }
    let cancelled = false;
    void (async () => {
      try {
        const hit = await attendanceApi.getEmployee(value);
        if (!cancelled && hit) {
          setSelected({
            value: hit.id,
            label: hit.name,
            description: showPin ? `PIN ${hit.devicePin}` : undefined,
          });
        }
      } catch {
        // keep prior label
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [value, options, selected?.value, showPin]);

  const mergedOptions = React.useMemo(() => {
    if (!selected?.value) return options;
    if (options.some((o) => o.value === selected.value)) return options;
    return [selected, ...options];
  }, [options, selected]);

  return (
    <FormCombobox
      value={value}
      onChange={(next) => {
        const opt = mergedOptions.find((o) => o.value === next) ?? null;
        setSelected(opt?.value ? opt : null);
        onChange(next);
      }}
      options={mergedOptions}
      placeholder={loading ? 'Loading…' : placeholder}
      searchPlaceholder={searchPlaceholder}
      emptyMessage={loading ? 'Searching…' : 'No employees found'}
      disabled={disabled}
      searchable
      clientFilter={false}
      onQueryChange={setQuery}
      className={className}
      portal={portal}
    />
  );
}
