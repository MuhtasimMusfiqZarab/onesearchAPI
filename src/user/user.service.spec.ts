import { BadRequestException } from '@nestjs/common';
import { describe, expect, it, jest } from '@jest/globals';
import { Repository } from 'typeorm';
import Youtube from '../youtube/youtube.entity';
import User from './user.entity';
import { UserService } from './user.service';

describe('UserService.unlockYoutubeLeads', () => {
  function createService(
    unlockedIds: string[] = [],
    channelCount = 0,
    affected = 1,
  ) {
    const userRepository = {
      findOne: jest.fn().mockResolvedValue({
        id: 'user-123',
        youtube: unlockedIds.map(id => ({ id })),
      }),
      decrement: jest.fn().mockResolvedValue({ affected }),
    };
    const youtubeRepository = {
      countBy: jest.fn().mockResolvedValue(channelCount),
    };
    const relationBuilder = {
      relation: jest.fn().mockReturnThis(),
      of: jest.fn().mockReturnThis(),
      add: jest.fn().mockResolvedValue(undefined),
    };
    const manager = {
      getRepository: jest.fn(entity =>
        entity === User ? userRepository : youtubeRepository,
      ),
      createQueryBuilder: jest.fn().mockReturnValue(relationBuilder),
    };
    const repository = {
      manager: {
        transaction: jest.fn(callback => callback(manager)),
      },
    };
    const service = new UserService(
      repository as unknown as Repository<User>,
    );

    return { service, userRepository, youtubeRepository, relationBuilder };
  }

  it('charges only for unique channels that are still locked', async () => {
    const { service, userRepository, relationBuilder } = createService(
      ['already-unlocked'],
      2,
    );

    await expect(
      service.unlockYoutubeLeads('user-123', [
        'locked-one',
        'already-unlocked',
        'locked-two',
        'locked-one',
      ]),
    ).resolves.toEqual(['locked-one', 'locked-two']);

    expect(userRepository.decrement).toHaveBeenCalledWith(
      { id: 'user-123', availableCredits: expect.anything() },
      'availableCredits',
      2,
    );
    expect(relationBuilder.add).toHaveBeenCalledWith([
      'locked-one',
      'locked-two',
    ]);
  });

  it('does not spend credits when every requested channel is already unlocked', async () => {
    const { service, userRepository, youtubeRepository } = createService([
      'already-unlocked',
    ]);

    await expect(
      service.unlockYoutubeLeads('user-123', ['already-unlocked']),
    ).resolves.toEqual([]);

    expect(userRepository.decrement).not.toHaveBeenCalled();
    expect(youtubeRepository.countBy).not.toHaveBeenCalled();
  });

  it('does not add relations when the user has insufficient credits', async () => {
    const { service, relationBuilder } = createService([], 2, 0);

    await expect(
      service.unlockYoutubeLeads('user-123', ['locked-one', 'locked-two']),
    ).rejects.toThrow(BadRequestException);

    expect(relationBuilder.add).not.toHaveBeenCalled();
  });
});
