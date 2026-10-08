import { BadRequestException } from '@nestjs/common';

import { MetaAdsService } from './meta-ads.service';

describe('MetaAdsService settings', () => {
  function service(existing: { accessTokenEnc: string | null; adAccountIds: string[] } | null) {
    const prisma = {
      metaAdsSettings: {
        findUnique: jest.fn().mockResolvedValue(existing),
        upsert: jest.fn().mockImplementation(({ create }) => Promise.resolve({
          ...create,
          id: 's1',
          accountNames: null,
          lastTestedAt: null,
          lastSyncAt: null,
          lastError: null,
        })),
      },
    };
    return { service: new MetaAdsService(prisma as never), prisma };
  }

  it('does not turn on without a token and an ad account', async () => {
    const { service: svc } = service(null);
    await expect(
      svc.saveSettings('org', {
        enabled: true,
        adAccountIds: [],
        saleBasis: 'delivered',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('returns booleans instead of the saved token', async () => {
    const { service: svc } = service({
      accessTokenEnc: 'v1.secret',
      adAccountIds: ['123456'],
    });
    const saved = await svc.saveSettings('org', {
      enabled: true,
      adAccountIds: ['act_123456'],
      accessToken: 'real-token-value',
      saleBasis: 'delivered',
    });
    expect(saved.hasAccessToken).toBe(true);
    expect(JSON.stringify(saved)).not.toContain('real-token-value');
    expect(saved.adAccountIds).toEqual(['123456']);
  });
});
