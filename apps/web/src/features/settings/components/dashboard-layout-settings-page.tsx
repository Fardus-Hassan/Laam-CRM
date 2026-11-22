'use client';

import * as React from 'react';
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import type {
  CustomRole,
  DashboardLayoutItem,
  DashboardTemplate,
  DashboardWidgetDef,
} from '@laam/types';
import {
  ORG_ADMIN_DASHBOARD_LAYOUT_KEY,
  ROLE_DASHBOARD_TEMPLATE,
  catalogForTemplate,
  getMockDashboardForRole,
  mergeDashboardLayout,
} from '@laam/types';
import { Eye, EyeOff, GripVertical, LayoutDashboard, RotateCcw, Save } from 'lucide-react';
import { toast } from 'sonner';

import { Can } from '@/components/auth/can';
import { FormSearchSelect } from '@/components/form/form-search-select';
import { PageShell } from '@/components/layout/page-shell';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useAuth } from '@/features/auth/hooks/use-auth';
import { DashboardByKind } from '@/features/dashboard/components/dashboard-by-kind';
import {
  fetchDashboardLayout,
  resetDashboardLayout,
  saveDashboardLayout,
} from '@/features/dashboard/api/dashboard-layout-api';
import { getDashboardRoleForTemplate } from '@/features/dashboard/config/dashboard-templates';
import {
  DASHBOARD_WIDTH_PRESETS,
  activeWidthPreset,
} from '@/features/dashboard/config/dashboard-widget-spans';
import { DashboardLayoutProvider } from '@/features/dashboard/providers/dashboard-layout-provider';
import { DashboardPreviewModeProvider } from '@/features/dashboard/providers/dashboard-preview-mode';
import { rbacApi } from '@/features/rbac/api/rbac-api';
import { cn } from '@/lib/utils';

type DraftItem = DashboardLayoutItem & {
  label: string;
  kind: DashboardWidgetDef['kind'];
};

type RoleOption = {
  value: string;
  label: string;
  template: DashboardTemplate;
};

function WidgetRowContent({
  item,
  disabled,
  onVisibleChange,
  onWidthChange,
  dragHandleProps,
}: {
  item: DraftItem;
  disabled?: boolean;
  onVisibleChange?: (visible: boolean) => void;
  onWidthChange?: (w: number) => void;
  dragHandleProps?: React.HTMLAttributes<HTMLButtonElement>;
}) {
  const preset = activeWidthPreset(item.w);

  return (
    <>
      <button
        type="button"
        className="inline-flex size-7 shrink-0 touch-none cursor-grab items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground active:cursor-grabbing disabled:opacity-50"
        aria-label={`Drag ${item.label}`}
        disabled={disabled}
        {...dragHandleProps}
      >
        <GripVertical className="size-4" />
      </button>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium">{item.label}</p>
        <p className="truncate text-[11px] text-muted-foreground">{item.kind}</p>
      </div>
      {onWidthChange ? (
        <div className="flex shrink-0 rounded-md border bg-muted/40 p-0.5">
          {DASHBOARD_WIDTH_PRESETS.map((option) => (
            <button
              key={option.w}
              type="button"
              title={option.title}
              aria-label={`${item.label}: ${option.title}`}
              aria-pressed={preset === option.w}
              disabled={disabled}
              className={cn(
                'rounded px-1.5 py-0.5 text-[10px] font-medium leading-none disabled:opacity-50',
                preset === option.w
                  ? 'bg-background text-foreground shadow-sm'
                  : 'text-muted-foreground hover:text-foreground',
              )}
              onClick={() => onWidthChange(option.w)}
            >
              {option.label}
            </button>
          ))}
        </div>
      ) : null}
      {onVisibleChange ? (
        <button
          type="button"
          className="inline-flex size-8 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-50"
          aria-label={item.visible ? `Hide ${item.label}` : `Show ${item.label}`}
          disabled={disabled}
          onClick={() => onVisibleChange(!item.visible)}
        >
          {item.visible ? (
            <Eye className="size-4 text-primary" />
          ) : (
            <EyeOff className="size-4" />
          )}
        </button>
      ) : null}
    </>
  );
}

function SortableWidgetRow({
  item,
  disabled,
  onVisibleChange,
  onWidthChange,
}: {
  item: DraftItem;
  disabled?: boolean;
  onVisibleChange: (visible: boolean) => void;
  onWidthChange: (w: number) => void;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: item.id, disabled });

  return (
    <div
      ref={setNodeRef}
      style={{
        transform: CSS.Transform.toString(transform),
        transition,
      }}
      className={cn(
        'flex items-center gap-2 rounded-md border bg-card px-2 py-2',
        isDragging && 'z-10 opacity-40 shadow-md ring-1 ring-primary/30',
        !item.visible && 'opacity-55',
      )}
    >
      <WidgetRowContent
        item={item}
        disabled={disabled}
        onVisibleChange={onVisibleChange}
        onWidthChange={onWidthChange}
        dragHandleProps={{ ...attributes, ...listeners }}
      />
    </div>
  );
}

export function DashboardLayoutSettingsPage() {
  const { user } = useAuth();
  const organizationId = user?.organizationId;

  const [roleOptions, setRoleOptions] = React.useState<RoleOption[]>([
    {
      value: ORG_ADMIN_DASHBOARD_LAYOUT_KEY,
      label: 'Org Admin',
      template: ROLE_DASHBOARD_TEMPLATE.org_admin,
    },
  ]);
  const [roleId, setRoleId] = React.useState<string>(ORG_ADMIN_DASHBOARD_LAYOUT_KEY);
  const [draft, setDraft] = React.useState<DraftItem[]>([]);
  const [source, setSource] = React.useState<'default' | 'custom'>('default');
  const [loading, setLoading] = React.useState(true);
  const [saving, setSaving] = React.useState(false);
  const [activeId, setActiveId] = React.useState<string | null>(null);

  const selected = roleOptions.find((item) => item.value === roleId) ?? roleOptions[0];
  const template = selected?.template ?? ROLE_DASHBOARD_TEMPLATE.org_admin;
  const roleLabel = selected?.label ?? 'Org Admin';

  const previewData = React.useMemo(() => {
    const dataRole = getDashboardRoleForTemplate(template);
    return getMockDashboardForRole(dataRole);
  }, [template]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );

  React.useEffect(() => {
    if (!organizationId) return;
    let cancelled = false;
    void rbacApi
      .listRoles(organizationId)
      .then((roles: CustomRole[]) => {
        if (cancelled) return;
        const customOptions: RoleOption[] = roles
          .filter((role) => !role.id.startsWith('system:'))
          .map((role) => ({
            value: role.id,
            label: role.name,
            template: role.dashboardTemplate ?? 'default',
          }));
        setRoleOptions([
          {
            value: ORG_ADMIN_DASHBOARD_LAYOUT_KEY,
            label: 'Org Admin',
            template: ROLE_DASHBOARD_TEMPLATE.org_admin,
          },
          ...customOptions,
        ]);
      })
      .catch(() => {
        if (!cancelled) {
          toast.error('Failed to load roles');
        }
      });
    return () => {
      cancelled = true;
    };
  }, [organizationId]);

  const applyResponse = React.useCallback(
    (response: {
      widgets: DashboardLayoutItem[];
      catalog?: DashboardWidgetDef[];
    }) => {
      const layout = mergeDashboardLayout(template, response.widgets);
      const catalogById = new Map(
        catalogForTemplate(template).map((item) => [item.id, item]),
      );
      setSource(layout.source);
      setDraft(
        layout.widgets.map((item) => {
          const def = catalogById.get(item.id);
          return {
            ...item,
            label: def?.label ?? item.id,
            kind: def?.kind ?? 'card',
          };
        }),
      );
    },
    [template],
  );

  const load = React.useCallback(
    async (nextRoleId: string) => {
      setLoading(true);
      try {
        const response = await fetchDashboardLayout({ roleId: nextRoleId });
        applyResponse(response);
      } finally {
        setLoading(false);
      }
    },
    [applyResponse],
  );

  React.useEffect(() => {
    void load(roleId);
  }, [load, roleId]);

  const onDragStart = (event: DragStartEvent) => {
    setActiveId(String(event.active.id));
  };

  const onDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    setActiveId(null);
    if (!over || active.id === over.id) return;
    setDraft((items) => {
      const oldIndex = items.findIndex((item) => item.id === active.id);
      const newIndex = items.findIndex((item) => item.id === over.id);
      if (oldIndex < 0 || newIndex < 0) return items;
      return arrayMove(items, oldIndex, newIndex);
    });
  };

  const onDragCancel = () => setActiveId(null);

  const handleSave = async () => {
    if (saving) return;
    setSaving(true);
    try {
      const response = await saveDashboardLayout({
        roleId,
        widgets: draft.map(({ id, visible, w }) => ({ id, visible, w })),
      });
      applyResponse(response);
      toast.success(`${roleLabel} dashboard layout saved`);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : 'Failed to save layout',
      );
    } finally {
      setSaving(false);
    }
  };

  const handleReset = async () => {
    if (saving) return;
    setSaving(true);
    try {
      const response = await resetDashboardLayout({ roleId });
      applyResponse(response);
      toast.success('Layout reset to default');
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : 'Failed to reset layout',
      );
    } finally {
      setSaving(false);
    }
  };

  const draftKey = draft
    .map((item, index) => `${index}:${item.id}:${item.visible ? 1 : 0}:${item.w ?? ''}`)
    .join('|');
  const draftWidgets = React.useMemo(
    () => draft.map(({ id, visible, w }) => ({ id, visible, w })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [draftKey],
  );

  const activeItem = activeId
    ? draft.find((item) => item.id === activeId) ?? null
    : null;
  const visibleCount = draft.filter((item) => item.visible).length;
  const sortableIds = draft.map((item) => item.id);
  const selectOptions = roleOptions.map(({ value, label }) => ({ value, label }));

  return (
    <PageShell
      title="Dashboard layout"
      description="Pick Org Admin or a custom role, then reorder, resize, and toggle widgets."
    >
      <Can
        permission="settings.manage"
        fallback={
          <p className="text-sm text-muted-foreground">
            You need settings manage permission to edit dashboard layouts.
          </p>
        }
      >
        <div className="flex flex-col gap-4 xl:flex-row xl:items-start">
          <Card className="w-full shrink-0 xl:w-96">
            <CardHeader className="space-y-3 border-b">
              <div className="flex items-start gap-3">
                <LayoutDashboard className="mt-0.5 size-5 text-primary" />
                <div className="min-w-0">
                  <CardTitle className="text-base">Widgets</CardTitle>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {roleLabel} ·{' '}
                    {source === 'custom' ? 'Custom' : 'System default'} ·{' '}
                    {visibleCount}/{draft.length} visible
                  </p>
                </div>
              </div>
              <FormSearchSelect
                portal
                searchable
                value={roleId}
                onChange={(value) => {
                  if (roleOptions.some((item) => item.value === value)) {
                    setRoleId(value);
                  }
                }}
                options={selectOptions}
              />
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="outline"
                  className="flex-1"
                  disabled={loading || saving}
                  onClick={() => void handleReset()}
                >
                  <RotateCcw className="size-4" />
                  Reset
                </Button>
                <Button
                  type="button"
                  className="flex-1"
                  disabled={loading || saving || draft.length === 0}
                  onClick={() => void handleSave()}
                >
                  <Save className="size-4" />
                  Save
                </Button>
              </div>
            </CardHeader>
            <CardContent className="max-h-[70vh] space-y-2 overflow-y-auto p-3">
              {loading ? (
                <p className="text-sm text-muted-foreground">Loading…</p>
              ) : (
                <DndContext
                  sensors={sensors}
                  collisionDetection={closestCenter}
                  onDragStart={onDragStart}
                  onDragEnd={onDragEnd}
                  onDragCancel={onDragCancel}
                >
                  <SortableContext
                    items={sortableIds}
                    strategy={verticalListSortingStrategy}
                  >
                    <div className="space-y-2">
                      {draft.map((item) => (
                        <SortableWidgetRow
                          key={item.id}
                          item={item}
                          disabled={saving}
                          onVisibleChange={(visible) =>
                            setDraft((items) =>
                              items.map((row) =>
                                row.id === item.id ? { ...row, visible } : row,
                              ),
                            )
                          }
                          onWidthChange={(w) =>
                            setDraft((items) =>
                              items.map((row) =>
                                row.id === item.id ? { ...row, w } : row,
                              ),
                            )
                          }
                        />
                      ))}
                    </div>
                  </SortableContext>
                  <DragOverlay dropAnimation={null}>
                    {activeItem ? (
                      <div className="flex items-center gap-2 rounded-md border bg-card px-2 py-2 shadow-lg ring-1 ring-primary/40">
                        <WidgetRowContent item={activeItem} />
                      </div>
                    ) : null}
                  </DragOverlay>
                </DndContext>
              )}
            </CardContent>
          </Card>

          <Card className="min-w-0 flex-1 overflow-hidden">
            <CardHeader className="border-b py-3">
              <CardTitle className="text-base">
                Live preview · {roleLabel}
              </CardTitle>
              <p className="text-xs text-muted-foreground">
                Hide, drag, and 1/3 · 1/2 · Full width update this preview immediately.
              </p>
            </CardHeader>
            <CardContent className="p-0">
              <div className="relative max-h-[78vh] overflow-auto bg-background">
                {loading ? (
                  <p className="p-4 text-sm text-muted-foreground">
                    Loading preview…
                  </p>
                ) : (
                  <DashboardPreviewModeProvider>
                    <DashboardLayoutProvider
                      key={draftKey}
                      template={template}
                      roleId={roleId}
                      draftWidgets={draftWidgets}
                    >
                      <div
                        className={cn(
                          'pointer-events-none select-none',
                          saving && 'opacity-60',
                        )}
                      >
                        <DashboardByKind data={previewData} />
                      </div>
                    </DashboardLayoutProvider>
                  </DashboardPreviewModeProvider>
                )}
                {saving ? (
                  <div className="pointer-events-none absolute inset-x-0 top-0 z-10 border-b border-border/60 bg-background/90 px-4 py-2 text-sm text-muted-foreground backdrop-blur-sm">
                    Saving layout to server…
                  </div>
                ) : null}
              </div>
            </CardContent>
          </Card>
        </div>
      </Can>
    </PageShell>
  );
}
