import { describe, expect, it, vi } from 'vitest';
import type { ApiClient} from '../../src/api';
import { ApiError } from '../../src/api';
import { loadLectureSpatial, vendoredSpatialAssets } from '../../src/spatial/catalog';

describe('loadLectureSpatial admission fallback', () => {
  it('falls back to vendored assets on 503 (transient overload), like 404', async () => {
    const lectureId = 'fixture-request-path';
    const request = vi.fn().mockRejectedValue(new ApiError('admission shed', 503));
    const api = { request } as unknown as ApiClient;

    const assets = await loadLectureSpatial(api, lectureId);
    expect(request).toHaveBeenCalledWith(`/lessons/${lectureId}/spatial`, {});
    expect(assets.map(a => a.lecture_id)).toEqual(
      vendoredSpatialAssets()
        .filter(a => a.lecture_id === lectureId)
        .map(a => a.lecture_id),
    );
    expect(assets.length).toBeGreaterThan(0);
  });

  it('returns empty for non-404/503 API errors (no false spatial claims)', async () => {
    const request = vi.fn().mockRejectedValue(new ApiError('forbidden', 403));
    const api = { request } as unknown as ApiClient;
    await expect(loadLectureSpatial(api, 'fixture-request-path')).resolves.toEqual([]);
  });
});
