import { describe, it, expect, vi } from 'vitest';
import { AppError } from '../src/platform/errors.js';
import { EvalService } from '../src/modules/eval/service.js';
import { EVAL_ERROR_CODES } from '../src/modules/eval/constants.js';

// R31 / AC-48: an agent that cannot start is skipped with a reason; the others still run.
describe('EvalService.runAll', () => {
  it('skips an agent over the case limit instead of failing the whole run', async () => {
    const container = { db: {} } as never;
    const svc = new EvalService(container);
    vi.spyOn(svc, 'startRun').mockImplementation(async (_ws, _kind, id) => {
      if (id === 'big') throw new AppError(EVAL_ERROR_CODES.tooManyCases, 'too many', 400);
      return { run_id: `run-${id}` };
    });
    const out = await svc.runAll('ws', ['ok', 'big']);
    // Expected: ok started, big skipped as not_runnable.
    expect(out.started).toEqual([{ run_id: 'run-ok', owner_id: 'ok' }]);
    expect(out.skipped).toEqual([{ owner_id: 'big', owner_name: '', reason: 'not_runnable' }]);
  });
});
