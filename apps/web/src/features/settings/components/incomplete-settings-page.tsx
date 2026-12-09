'use client';

import * as React from 'react';
import { toast } from 'sonner';
import type { IncompleteSettings } from '@laam/types';

import { PageShell } from '@/components/layout/page-shell';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { useOrderStatusConfig } from '@/features/orders/hooks/use-order-status-config';
import {
  refreshIncompleteSettings,
  saveIncompleteSettings,
} from '@/features/orders/data/incomplete-settings-store';

const EMPTY: IncompleteSettings = {
  excludeStatusSlugs: ['cancelled'],
  underIncompleteSlugs: [],
  websiteStatuses: [],
};

export function IncompleteSettingsPage() {
  const { statuses, isLoading: statusesLoading } = useOrderStatusConfig();
  const [settings, setSettings] = React.useState<IncompleteSettings>(EMPTY);
  const [loading, setLoading] = React.useState(true);
  const [saving, setSaving] = React.useState(false);
  const [wooSlug, setWooSlug] = React.useState('');
  const [wooLabel, setWooLabel] = React.useState('');

  React.useEffect(() => {
    let cancelled = false;
    refreshIncompleteSettings()
      .then((loaded) => {
        if (!cancelled && loaded) setSettings(loaded);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const choices = statuses
    .filter((status) => status.slug !== 'incomplete')
    .slice()
    .sort((a, b) => a.label.localeCompare(b.label));

  function toggle(slug: string, checked: boolean) {
    setSettings((current) => {
      const next = new Set(current.excludeStatusSlugs);
      if (checked) next.add(slug);
      else next.delete(slug);
      return { ...current, excludeStatusSlugs: [...next] };
    });
  }

  function toggleUnder(slug: string, checked: boolean) {
    setSettings((current) => {
      const next = new Set(current.underIncompleteSlugs);
      if (checked) next.add(slug);
      else next.delete(slug);
      return { ...current, underIncompleteSlugs: [...next] };
    });
  }

  function addWebsiteStatus() {
    const woo = wooSlug.trim().toLowerCase().replace(/^wc-/, '').replace(/[\s_]+/g, '-');
    const label = wooLabel.trim();
    if (!/^[a-z0-9][a-z0-9-]*$/.test(woo)) {
      toast.error('Enter the website status slug, like incomplete-on-hold');
      return;
    }
    if (!label) {
      toast.error('Enter the name you want to see in Incomplete');
      return;
    }
    setSettings((current) => {
      const without = current.websiteStatuses.filter((row) => row.wooSlug !== woo);
      return { ...current, websiteStatuses: [...without, { wooSlug: woo, label }] };
    });
    setWooSlug('');
    setWooLabel('');
  }

  async function save() {
    setSaving(true);
    try {
      const saved = await saveIncompleteSettings(settings);
      setSettings(saved);
      toast.success('Incomplete settings saved');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not save');
    } finally {
      setSaving(false);
    }
  }

  return (
    <PageShell
      title="Incomplete"
      description="Choose which statuses stay out of All Orders, which moves count as a conversion, and names for website statuses."
      breadcrumbs={[
        { label: 'Dashboard', href: '/dashboard' },
        { label: 'Settings', href: '/dashboard/settings' },
        { label: 'Incomplete' },
      ]}
    >
      <div className="flex flex-col gap-4">
        <section className="rounded-xl border bg-card">
          <div className="flex flex-col gap-1 border-b px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-sm font-semibold">Under Incomplete</h2>
              <p className="text-xs text-muted-foreground">
                Checked statuses stay with Incomplete. Their orders do not show in All Orders.
                Incomplete itself is always left out.
              </p>
            </div>
            <Button type="button" size="sm" disabled={saving || loading} onClick={() => void save()}>
              {saving ? 'Saving…' : 'Save'}
            </Button>
          </div>
          <div className="grid gap-2 p-4 sm:grid-cols-2 xl:grid-cols-3">
            {statusesLoading || loading ? (
              <p className="text-sm text-muted-foreground">Loading statuses…</p>
            ) : (
              choices.map((status) => {
                const checked = settings.underIncompleteSlugs.includes(status.slug);
                return (
                  <label
                    key={status.slug}
                    className="flex items-center gap-2 rounded-lg border px-3 py-2 text-sm"
                  >
                    <Checkbox
                      checked={checked}
                      onCheckedChange={(value) => toggleUnder(status.slug, value === true)}
                    />
                    <span className="min-w-0 truncate">{status.label}</span>
                  </label>
                );
              })
            )}
          </div>
        </section>

        <section className="rounded-xl border bg-card">
          <div className="flex flex-col gap-1 border-b px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-sm font-semibold">Not a conversion</h2>
              <p className="text-xs text-muted-foreground">
                When an Incomplete lead moves to a checked status, it is not counted as a conversion.
                Every other status counts.
              </p>
            </div>
            <Button type="button" size="sm" disabled={saving || loading} onClick={() => void save()}>
              {saving ? 'Saving…' : 'Save'}
            </Button>
          </div>
          <div className="grid gap-2 p-4 sm:grid-cols-2 xl:grid-cols-3">
            {statusesLoading || loading ? (
              <p className="text-sm text-muted-foreground">Loading statuses…</p>
            ) : (
              choices.map((status) => {
                const checked = settings.excludeStatusSlugs.includes(status.slug);
                return (
                  <label
                    key={status.slug}
                    className="flex items-center gap-2 rounded-lg border px-3 py-2 text-sm"
                  >
                    <Checkbox
                      checked={checked}
                      onCheckedChange={(value) => toggle(status.slug, value === true)}
                    />
                    <span className="min-w-0 truncate">{status.label}</span>
                  </label>
                );
              })
            )}
          </div>
        </section>

        <section className="rounded-xl border bg-card">
          <div className="border-b px-4 py-3">
            <h2 className="text-sm font-semibold">Website statuses</h2>
            <p className="text-xs text-muted-foreground">
              If the website plugin sends a new status, add its slug and the name you want in Incomplete.
              New orders with that status show as their own list.
            </p>
          </div>
          <div className="flex flex-col gap-3 p-4">
            <div className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
              <Input
                value={wooSlug}
                placeholder="Website status slug"
                onChange={(event) => setWooSlug(event.target.value)}
              />
              <Input
                value={wooLabel}
                placeholder="Name in Incomplete"
                onChange={(event) => setWooLabel(event.target.value)}
              />
              <Button type="button" variant="outline" onClick={addWebsiteStatus}>
                Add
              </Button>
            </div>
            {settings.websiteStatuses.length === 0 ? (
              <p className="text-sm text-muted-foreground">No extra website statuses yet.</p>
            ) : (
              <ul className="flex flex-col gap-2">
                {settings.websiteStatuses.map((row) => (
                  <li
                    key={row.wooSlug}
                    className="flex items-center justify-between gap-3 rounded-lg border px-3 py-2 text-sm"
                  >
                    <span className="min-w-0">
                      <span className="font-medium">{row.label}</span>
                      <span className="ml-2 text-muted-foreground">{row.wooSlug}</span>
                    </span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() =>
                        setSettings((current) => ({
                          ...current,
                          websiteStatuses: current.websiteStatuses.filter(
                            (item) => item.wooSlug !== row.wooSlug,
                          ),
                        }))
                      }
                    >
                      Remove
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      </div>
    </PageShell>
  );
}
