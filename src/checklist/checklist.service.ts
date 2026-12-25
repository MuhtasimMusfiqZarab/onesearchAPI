import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import Google from '../google/google.entity';
import Linkedin from '../linkedin/linkedin.entity';
import Youtube from '../youtube/youtube.entity';
import ChecklistItem from './checklist.entity';
import { ChecklistPlatform } from './checklist.enum';
import { ChecklistType } from './checklist.type';

@Injectable()
export class ChecklistService {
  constructor(
    @InjectRepository(ChecklistItem)
    private readonly checklistRepository: Repository<ChecklistItem>,
    @InjectRepository(Youtube)
    private readonly youtubeRepository: Repository<Youtube>,
    @InjectRepository(Linkedin)
    private readonly linkedinRepository: Repository<Linkedin>,
    @InjectRepository(Google)
    private readonly googleRepository: Repository<Google>,
  ) {}

  async getChecklist(
    userId: string,
    platform: ChecklistPlatform,
  ): Promise<ChecklistType> {
    const items = await this.checklistRepository.find({
      where: { userId, platform },
      order: { createdAt: 'ASC' },
    });

    return this.toChecklist(platform, items);
  }

  async addItems(
    userId: string,
    platform: ChecklistPlatform,
    itemIds: string[],
  ): Promise<ChecklistType> {
    const uniqueItemIds = [...new Set(itemIds)];
    await this.validatePlatformItems(platform, uniqueItemIds);

    await this.checklistRepository
      .createQueryBuilder()
      .insert()
      .into(ChecklistItem)
      .values(
        uniqueItemIds.map(itemId => ({
          userId,
          platform,
          itemId,
        })),
      )
      .orIgnore()
      .execute();

    return this.getChecklist(userId, platform);
  }

  async removeItems(
    userId: string,
    platform: ChecklistPlatform,
    itemIds: string[],
  ): Promise<ChecklistType> {
    await this.checklistRepository.delete({
      userId,
      platform,
      itemId: In([...new Set(itemIds)]),
    });

    return this.getChecklist(userId, platform);
  }

  async clearChecklist(
    userId: string,
    platform: ChecklistPlatform,
  ): Promise<ChecklistType> {
    await this.checklistRepository.delete({ userId, platform });
    return this.toChecklist(platform, []);
  }

  private async validatePlatformItems(
    platform: ChecklistPlatform,
    itemIds: string[],
  ): Promise<void> {
    if (itemIds.length === 0) {
      return;
    }

    let foundCount: number;
    switch (platform) {
      case ChecklistPlatform.Youtube:
        foundCount = await this.youtubeRepository.countBy({
          id: In(itemIds),
        });
        break;
      case ChecklistPlatform.Linkedin:
        foundCount = await this.linkedinRepository.countBy({
          id: In(itemIds),
        });
        break;
      case ChecklistPlatform.Google:
        foundCount = await this.googleRepository.countBy({
          id: In(itemIds),
        });
        break;
      default:
        throw new BadRequestException('Unsupported checklist platform.');
    }

    if (foundCount !== itemIds.length) {
      throw new NotFoundException(
        `One or more ${platform} IDs were not found.`,
      );
    }
  }

  private toChecklist(
    platform: ChecklistPlatform,
    items: ChecklistItem[],
  ): ChecklistType {
    const itemIds = items.map(item => item.itemId);
    return { platform, itemIds, count: itemIds.length };
  }
}
