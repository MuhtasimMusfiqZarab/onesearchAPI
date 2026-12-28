import { describe, expect, it, jest } from '@jest/globals';
import { Repository } from 'typeorm';
import Request from './request.entity';
import { RequestService } from './request.service';
import { UserService } from '../user/user.service';
import { RequestStatusEnum } from './request.enum';
import Youtube from '../youtube/youtube.entity';

describe('RequestService request filter options', () => {
  it('marks related channels with the current user unlock status', async () => {
    const request = Object.assign(new Request(), {
      id: 'request-id',
      youtubeChannels: [
        Object.assign(new Youtube(), {
          id: 'unlocked-channel',
          socialblade_category: 'Gaming',
          location: 'United States',
          users: [{ id: 'current-user' }],
        }),
        Object.assign(new Youtube(), {
          id: 'locked-channel',
          users: [],
        }),
      ],
    });
    const requestRepository = {
      findOne: jest
        .fn<() => Promise<Request | null>>()
        .mockResolvedValue(request),
    };
    const service = new RequestService(
      requestRepository as unknown as Repository<Request>,
      {} as unknown as UserService,
    );

    const result = await service.getRequestById(request.id, 'current-user');
    if (!result) throw new Error('Expected the request to be returned.');

    expect(result.youtubeChannels.map(channel => channel.isUnlocked)).toEqual([
      true,
      false,
    ]);
    expect(result.youtubeChannels[0]).toMatchObject({
      socialblade_category: 'Gaming',
      location: 'United States',
    });
    expect(requestRepository.findOne).toHaveBeenCalledWith({
      where: { id: request.id },
      relations: { youtubeChannels: { users: true } },
    });
  });

  it('returns distinct values from all requests for each filter', async () => {
    const queryBuilder = {
      select: jest.fn().mockReturnThis(),
      distinct: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      getRawMany: jest
        .fn<() => Promise<Array<{ value: string }>>>()
        .mockResolvedValue([{ value: 'A' }, { value: 'B' }]),
    };
    const requestRepository = {
      createQueryBuilder: jest.fn().mockReturnValue(queryBuilder),
    };
    const service = new RequestService(
      requestRepository as unknown as Repository<Request>,
      {} as unknown as UserService,
    );

    await expect(service.getRequestCategories()).resolves.toEqual({
      categories: ['A', 'B'],
      totalCount: 2,
    });
    await expect(service.getRequestCountries()).resolves.toEqual({
      countries: ['A', 'B'],
      totalCount: 2,
    });
    await expect(service.getRequestPlatforms()).resolves.toEqual({
      platforms: ['A', 'B'],
      totalCount: 2,
    });
    await expect(service.getRequestStatuses()).resolves.toEqual({
      statuses: ['A', 'B'],
      totalCount: 2,
    });

    expect(requestRepository.createQueryBuilder).toHaveBeenNthCalledWith(
      1,
      'request',
    );
    expect(queryBuilder.select).toHaveBeenNthCalledWith(
      1,
      'request.category',
      'value',
    );
    expect(queryBuilder.select).toHaveBeenNthCalledWith(
      2,
      'request.location',
      'value',
    );
    expect(queryBuilder.select).toHaveBeenNthCalledWith(
      3,
      'request.platform',
      'value',
    );
    expect(queryBuilder.select).toHaveBeenNthCalledWith(
      4,
      'request.status',
      'value',
    );
    expect(queryBuilder.where).toHaveBeenCalledTimes(4);
    expect(queryBuilder.andWhere).toHaveBeenCalledTimes(3);
    expect(queryBuilder.orderBy).toHaveBeenCalledTimes(4);
  });

  it('updates a request to a valid enum status', async () => {
    const request = Object.assign(new Request(), {
      id: 'df121be5-c4a9-4e7a-8b7e-d3b402540715',
      status: RequestStatusEnum.Requested,
    });
    const requestRepository = {
      findOne: jest
        .fn<() => Promise<Request | null>>()
        .mockResolvedValue(request),
      save: jest
        .fn<(request: Request) => Promise<Request>>()
        .mockResolvedValue(request),
    };
    const service = new RequestService(
      requestRepository as unknown as Repository<Request>,
      {} as unknown as UserService,
    );

    await service.updateRequestStatus(request.id, RequestStatusEnum.Completed);

    expect(request.status).toBe(RequestStatusEnum.Completed);
    expect(requestRepository.save).toHaveBeenCalledWith(request);
  });

  it('rejects statuses outside the request enum', async () => {
    const requestRepository = {
      findOne: jest.fn(),
      save: jest.fn(),
    };
    const service = new RequestService(
      requestRepository as unknown as Repository<Request>,
      {} as unknown as UserService,
    );

    await expect(
      service.updateRequestStatus('request-id', 'unknown'),
    ).rejects.toThrow('Invalid request status: unknown.');
    expect(requestRepository.findOne).not.toHaveBeenCalled();
  });
});
