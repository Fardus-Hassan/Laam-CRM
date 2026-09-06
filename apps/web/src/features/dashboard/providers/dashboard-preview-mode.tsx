'use client';

import * as React from 'react';

const DashboardPreviewModeContext = React.createContext(false);

/** When true, dashboard chrome must not navigate or prefetch routes. */
export function DashboardPreviewModeProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <DashboardPreviewModeContext.Provider value={true}>
      {children}
    </DashboardPreviewModeContext.Provider>
  );
}

export function useIsDashboardPreview() {
  return React.useContext(DashboardPreviewModeContext);
}
