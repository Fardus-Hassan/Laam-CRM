import { replicaProblem, replicaStatsHidden } from './platform-health.service';

describe('replicaProblem', () => {
  it('treats a missing replica as stopped', () => {
    expect(replicaProblem([])).toBe('stopped');
  });

  it('treats a non-streaming replica as stopped', () => {
    expect(replicaProblem([{ state: 'catchup', lag_bytes: 0 }])).toBe('stopped');
  });

  it('does not treat hidden replica stats as stopped', () => {
    expect(replicaStatsHidden([{ state: null, lag_bytes: null }])).toBe(true);
    expect(replicaProblem([{ state: null, lag_bytes: null }])).toBeNull();
  });

  it('treats a large lag as behind', () => {
    expect(replicaProblem([{ state: 'streaming', lag_bytes: 80 * 1024 * 1024 }])).toBe('behind');
  });

  it('treats a caught-up replica as healthy', () => {
    expect(replicaProblem([{ state: 'streaming', lag_bytes: 1024 }])).toBeNull();
  });
});
