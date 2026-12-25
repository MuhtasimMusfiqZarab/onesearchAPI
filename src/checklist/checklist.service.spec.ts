import { describe, expect, it, jest } from '@jest/globals';
import { Repository } from 'typeorm';
import Google from '../google/google.entity';
import Linkedin from '../linkedin/linkedin.entity';
import Youtube from '../youtube/youtube.entity';
import ChecklistItem from './checklist.entity';
import { ChecklistPlatform } from './checklist.enum';
import { ChecklistService } from './checklist.service';

describe('ChecklistService', () => {
  function createService() {
    const queryBuilder = {
      insert: jest.fn().mockReturnThis(),
      into: jest.fn().mockReturnThis(),
      values: jest.fn().mockReturnThis(),
      orIgnore: jest.fn().mockReturnThis(),
      execute: jest.fn<() => Promise<void>>().mockResolvedValue(undefined),
    };
    const checklistRepository = {
      find: jest.fn().mockResolvedValue([]),
      createQueryBuilder: jest.fn().mockReturnValue(queryBuilder),
      delete: jest.fn().mockResolvedValue({ affected: 0 }),
    };
    const youtubeRepository = {
      countBy: jest.fn<() => Promise<number>>().mockResolvedValue(0),
    };
    const linkedinRepository = {
      countBy: jest.fn<() => Promise<number>>().mockResolvedValue(0),
    };
    const googleRepository = {
      countBy: jest.fn<() => Promise<number>>().mockResolvedValue(0),
    };
    const service = new ChecklistService(
      checklistRepository as unknown as Repository<ChecklistItem>,
      youtubeRepository as unknown as Repository<Youtube>,
      linkedinRepository as unknown as Repository<Linkedin>,
      googleRepository as unknown as Repository<Google>,
    );

    return {
      service,
      queryBuilder,
      checklistRepository,
      youtubeRepository,
    };
  }

  it('deduplicates IDs, validates them, and adds them for the current user', async () => {
    const { service, queryBuilder, checklistRepository, youtubeRepository } =
      createService();
    const ids = [
      'f8a612a2-9123-4f3b-8bbc-95328c263fc0',
      '29fcda6e-7092-4e31-b922-05ed2383830d',
    ];
    youtubeRepository.countBy.mockResolvedValue(ids.length);

    await service.addItems(
      'user-123',
      ChecklistPlatform.Youtube,
      [ids[0], ids[0], ids[1]],
    );

    expect(youtubeRepository.countBy).toHaveBeenCalledTimes(1);
    expect(queryBuilder.values).toHaveBeenCalledWith([
      { userId: 'user-123', platform: ChecklistPlatform.Youtube, itemId: ids[0] },
      { userId: 'user-123', platform: ChecklistPlatform.Youtube, itemId: ids[1] },
    ]);
    expect(queryBuilder.orIgnore).toHaveBeenCalled();
    expect(checklistRepository.find).toHaveBeenCalledWith({
      where: { userId: 'user-123', platform: ChecklistPlatform.Youtube },
      order: { createdAt: 'ASC' },
    });
  });

  it('rejects IDs that do not exist on the selected platform', async () => {
    const { service, queryBuilder, youtubeRepository } = createService();
    youtubeRepository.countBy.mockResolvedValue(0);

    await expect(
      service.addItems(
        'user-123',
        ChecklistPlatform.Youtube,
        ['f8a612a2-9123-4f3b-8bbc-95328c263fc0'],
      ),
    ).rejects.toThrow('One or more Youtube IDs were not found.');

    expect(queryBuilder.execute).not.toHaveBeenCalled();
  });

  it('removes only the current user’s requested platform IDs', async () => {
    const { service, checklistRepository } = createService();
    const id = 'f8a612a2-9123-4f3b-8bbc-95328c263fc0';

    await service.removeItems(
      'user-123',
      ChecklistPlatform.Linkedin,
      [id],
    );

    expect(checklistRepository.delete).toHaveBeenCalledWith({
      userId: 'user-123',
      platform: ChecklistPlatform.Linkedin,
      itemId: expect.anything(),
    });
  });
});
