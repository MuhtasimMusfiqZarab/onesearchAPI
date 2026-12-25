import { describe, expect, it, jest } from '@jest/globals';
import { Repository } from 'typeorm';
import Youtube from './youtube.entity';
import { GetChannelsInput } from './youtube.input';
import { YoutubeService } from './youtube.service';

describe('YoutubeService.getAllChannels', () => {
  function createService() {
    const queryBuilder = {
      andWhere: jest.fn().mockReturnThis(),
      leftJoin: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      skip: jest.fn().mockReturnThis(),
      take: jest.fn().mockReturnThis(),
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
});
