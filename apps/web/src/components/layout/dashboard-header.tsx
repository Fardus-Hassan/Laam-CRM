'use client';

import * as React from 'react';

import { Separator } from '@/components/ui/separator';
import { SidebarTrigger } from '@/components/ui/sidebar';
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from '@/components/ui/breadcrumb';
import { CommandPaletteTrigger } from '@/components/command-palette/command-palette-trigger';
import { TopBarActions } from '@/components/layout/top-bar/top-bar-actions';
import { siteConfig } from '@/config/site';

export type BreadcrumbItemConfig = {
  label: string;
  href?: string;
};

type DashboardHeaderProps = {
  title: string;
  description?: string;
  breadcrumbs?: BreadcrumbItemConfig[];
};

export function DashboardHeader({
  title,
  description,
  breadcrumbs = [],
}: DashboardHeaderProps) {
  const headerRef = React.useRef<HTMLElement>(null);

  // Sidebar width left of the header; an extra trailing column of this width centers search on the viewport.
  React.useLayoutEffect(() => {
    const header = headerRef.current;
    if (!header) return;
    const sync = () => {
      const offset = Math.max(
        0,
        Math.round(header.getBoundingClientRect().left),
      );
      header.style.setProperty('--header-offset', `${offset}px`);
    };
    sync();
    const observer = new ResizeObserver(sync);
    observer.observe(header);
    window.addEventListener('resize', sync);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', sync);
    };
  }, []);

  return (
    <header
      ref={headerRef}
      className="sticky top-0 z-40 grid h-12 shrink-0 grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-2 border-b border-sidebar-border bg-sidebar px-2.5 text-sidebar-foreground sm:h-14 sm:gap-3 sm:px-3 md:h-16 md:px-4 xl:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)_var(--header-offset,0px)] xl:gap-x-0 [&_[data-slot=breadcrumb-link]]:text-sidebar-foreground/75 [&_[data-slot=breadcrumb-link]:hover]:text-sidebar-foreground [&_[data-slot=breadcrumb-list]]:text-sidebar-foreground/70 [&_[data-slot=breadcrumb-page]]:text-sidebar-foreground [&_[data-slot=button][data-variant=ghost]]:text-sidebar-foreground [&_[data-slot=button][data-variant=ghost]:hover]:bg-sidebar-accent [&_[data-slot=button][data-variant=ghost]:hover]:text-sidebar-accent-foreground"
    >
      <div className="flex min-w-0 items-center gap-1.5 sm:gap-2">
        <SidebarTrigger className="-ml-0.5 size-8 shrink-0 sm:-ml-1" />
        <Separator
          orientation="vertical"
          className="mr-1 hidden h-4 bg-sidebar-border sm:block"
        />
        {breadcrumbs.length > 0 ? (
          <Breadcrumb className="min-w-0">
            <BreadcrumbList className="flex-nowrap">
              {breadcrumbs.map((crumb, index) => {
                const isLast = index === breadcrumbs.length - 1;
                const hideOnMobile = !isLast && breadcrumbs.length > 1;

                return (
                  <span key={`${crumb.label}-${index}`} className="contents">
                    <BreadcrumbItem
                      className={
                        hideOnMobile
                          ? 'hidden min-w-0 sm:inline-flex'
                          : 'min-w-0'
                      }
                    >
                      {isLast || !crumb.href ? (
                        <BreadcrumbPage className="max-w-[11rem] truncate sm:max-w-[20rem]">
                          {crumb.label}
                        </BreadcrumbPage>
                      ) : (
                        <BreadcrumbLink href={crumb.href} className="truncate">
                          {crumb.label}
                        </BreadcrumbLink>
                      )}
                    </BreadcrumbItem>
                    {!isLast ? (
                      <BreadcrumbSeparator
                        className={hideOnMobile ? 'hidden sm:block' : undefined}
                      />
                    ) : null}
                  </span>
                );
              })}
            </BreadcrumbList>
          </Breadcrumb>
        ) : (
          <div className="min-w-0">
            <h1 className="truncate text-sm font-medium sm:text-base">
              {title}
            </h1>
            {description ? (
              <p className="hidden truncate text-xs text-sidebar-foreground/70 sm:block">
                {description}
              </p>
            ) : null}
          </div>
        )}
      </div>
      <div className="flex justify-center xl:px-4">
        <CommandPaletteTrigger />
      </div>
      <div className="flex min-w-0 justify-end xl:col-span-2">
        <TopBarActions />
      </div>
    </header>
  );
}

export function createModuleBreadcrumbs(title: string): BreadcrumbItemConfig[] {
  return [
    { label: 'Dashboard', href: siteConfig.dashboardRoute },
    { label: title },
  ];
}
