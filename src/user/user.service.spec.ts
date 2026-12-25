import { BadRequestException } from '@nestjs/common';
import { describe, expect, it, jest } from '@jest/globals';
import { Repository } from 'typeorm';
import Subscription from '../payment/subscription.entity';
import { SubscriptionStatus } from '../payment/subscription.enum';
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

describe('UserService.recordSubscriptionPurchase', () => {
  function createService() {
    const userRepository = {
      findOne: jest.fn().mockResolvedValue({ id: 'user-123' }),
      increment: jest.fn().mockResolvedValue({ affected: 1 }),
    };
    const subscriptionRepository = {
      findOne: jest.fn().mockResolvedValue(null),
      create: jest.fn(purchase => purchase),
      save: jest.fn(async subscription => subscription),
    };
    const manager = {
      getRepository: jest.fn(entity =>
        entity === User ? userRepository : subscriptionRepository,
      ),
    };
    const repository = {
      manager: {
        transaction: jest.fn(callback => callback(manager)),
      },
    };
    const service = new UserService(
      repository as unknown as Repository<User>,
    );

    return { service, userRepository, subscriptionRepository };
  }

  const purchase = {
    checkoutSessionId: 'cs_test_once',
    planName: 'Gold',
    durationMonths: 3,
    creditsGranted: 230,
    amountCents: 5000,
  };

  it('records an appended term and grants the selected plan credits once', async () => {
    const { service, userRepository, subscriptionRepository } = createService();
    const activeExpiration = new Date('2030-01-31T12:00:00.000Z');
    subscriptionRepository.findOne
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ expiresAt: activeExpiration });

    const subscription = await service.recordSubscriptionPurchase(
      'user-123',
      purchase,
    );

    expect(subscription.status).toBe(SubscriptionStatus.Scheduled);
    expect(subscription.startsAt).toEqual(activeExpiration);
    expect(subscription.expiresAt).toEqual(
      new Date('2030-04-30T12:00:00.000Z'),
    );
    expect(userRepository.increment).toHaveBeenCalledWith(
      { id: 'user-123' },
      'availableCredits',
      230,
    );
  });

  it('does not grant credits again for a processed checkout session', async () => {
    const { service, userRepository, subscriptionRepository } = createService();
    const existing = { ...purchase, user: { id: 'user-123' } };
    subscriptionRepository.findOne.mockResolvedValueOnce(existing);

    await expect(
      service.recordSubscriptionPurchase('user-123', purchase),
    ).resolves.toBe(existing);

    expect(userRepository.increment).not.toHaveBeenCalled();
    expect(subscriptionRepository.save).not.toHaveBeenCalled();
  });
});
