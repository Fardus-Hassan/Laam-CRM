import {
  catalogForTemplate,
  DASHBOARD_WIDGET_PERMISSIONS,
} from '@laam/types';

describe('dashboard layout catalog', () => {
  it('includes KPI widgets on executive and team_leader templates', () => {
    for (const template of ['executive', 'team_leader'] as const) {
      const ids = new Set(catalogForTemplate(template).map((item) => item.id));
      expect(ids.has('agent-kpi')).toBe(true);
      expect(ids.has('agent-team')).toBe(true);
    }
  });

  it('gates KPI widgets with incentive.view', () => {
    expect(DASHBOARD_WIDGET_PERMISSIONS.kpis).toBe('incentive.view');
  });

  it('marks agent-kpi and agent-team with kpis permission key', () => {
    const executive = catalogForTemplate('executive');
    const kpi = executive.find((item) => item.id === 'agent-kpi');
    const team = executive.find((item) => item.id === 'agent-team');
    expect(kpi?.permissionKey).toBe('kpis');
    expect(team?.permissionKey).toBe('kpis');
  });
});