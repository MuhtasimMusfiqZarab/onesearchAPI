import { describe, expect, it, jest } from '@jest/globals';
import { Repository } from 'typeorm';
import Youtube from './youtube.entity';
import { GetChannelsInput } from './youtube.input';
import { YoutubeService } from './youtube.service';

describe('YoutubeService.getAllChannels', () => {
  function createService() {
    const queryBuilder = {
      andWhere: jest.fn().mockReturnThis(),
      innerJoin: jest.fn().mockReturnThis(),
      leftJoin: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      skip: jest.fn().mockReturnThis(),
      take: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      getCount: jest.fn<() => Promise<number>>().mockResolvedValue(0),
      getMany: jest.fn<() => Promise<Youtube[]>>().mockResolvedValue([]),
      getManyAndCount: jest
        .fn<() => Promise<[Youtube[], number]>>()
        .mockResolvedValue([[], 0]),
    };
    const repository = {
      createQueryBuilder: jest.fn().mockReturnValue(queryBuilder),
    };
    const service = new YoutubeService(
      repository as unknown as Repository<Youtube>,
    );

    return { service, queryBuilder };
  }

  it.each([
    [true, 'user.id IS NOT NULL'],
    [false, 'user.id IS NULL'],
  ])('filters by isUnlocked=%s', async (isUnlocked, expectedCondition) => {
    const { service, queryBuilder } = createService();
    const input = {
      isUnlocked,
      offset: 0,
      limit: 10,
    } as GetChannelsInput;

    await service.getAllChannels(input, 'user-123');

    expect(queryBuilder.leftJoin).toHaveBeenCalledWith(
      'youtube.users',
      'user',
      'user.id = :userId',
      { userId: 'user-123' },
    );
    expect(queryBuilder.andWhere).toHaveBeenCalledWith(expectedCondition);
  });

  it('does not filter by unlock status when isUnlocked is omitted', async () => {
    const { service, queryBuilder } = createService();

    await service.getAllChannels(
      { offset: 0, limit: 10 } as GetChannelsInput,
      'user-123',
    );

    expect(queryBuilder.leftJoin).not.toHaveBeenCalled();
    expect(queryBuilder.andWhere).not.toHaveBeenCalled();
  });

  it('creates CSV from unlocked channel data in the requested order', async () => {
    const { service, queryBuilder } = createService();
    const ids = [
      'f8a612a2-9123-4f3b-8bbc-95328c263fc0',
      '29fcda6e-7092-4e31-b922-05ed2383830d',
    ];
    const channels = [
      Object.assign(new Youtube(), {
        id: ids[1],
        channel_name: 'Creator "Two"',
        channel_url: 'https://youtube.com/@two',
      }),
      Object.assign(new Youtube(), {
        id: ids[0],
        channel_name: 'Creator, One',
        channel_url: 'https://youtube.com/@one',
      }),
    ];
    queryBuilder.getMany.mockResolvedValue(channels);

    const csv = await service.getUnlockedChannelsCsvByUser(ids, 'user-123');

    expect(csv).toContain('"id","channel_name","channel_url"');
    expect(csv).toContain(
      `"${ids[0]}","Creator, One","https://youtube.com/@one"`,
    );
    expect(csv).toContain(
      `"${ids[1]}","Creator ""Two""","https://youtube.com/@two"`,
    );
  });

  it('does not include channels the user has not unlocked in CSV output', async () => {
    const { service } = createService();

    await expect(
      service.getUnlockedChannelsCsvByUser(
        ['f8a612a2-9123-4f3b-8bbc-95328c263fc0'],
        'user-123',
      ),
    ).rejects.toThrow('One or more channels are not unlocked by this user.');
  });

  it('counts requested channels that are still locked', async () => {
    const { service, queryBuilder } = createService();
    const ids = [
      'f8a612a2-9123-4f3b-8bbc-95328c263fc0',
      '29fcda6e-7092-4e31-b922-05ed2383830d',
    ];
    queryBuilder.getCount.mockResolvedValue(2);

    await expect(
      service.getLockedYoutubeChannelsCountByUser(ids, 'user-123'),
    ).resolves.toBe(0);

    queryBuilder.getCount.mockResolvedValue(1);
    await expect(
      service.getLockedYoutubeChannelsCountByUser(ids, 'user-123'),
    ).resolves.toBe(1);
  });
});
