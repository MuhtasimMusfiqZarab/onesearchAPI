/* eslint-disable @typescript-eslint/explicit-module-boundary-types */
import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import Youtube from './youtube.entity';
import { Repository } from 'typeorm';

import { GetChannelsInput } from './youtube.input';
import {
  CategoriesType,
  LocationsType,
  ChannelsType,
  YoutubeBasicType,
  YoutubeType,
  UnlockedYoutubeType,
} from './youtube.type';

import { isValidString } from '../utils/validation';

const YOUTUBE_CSV_COLUMNS = [
  'id',
  'channel_name',
  'channel_url',
  'socialblade_category',
  'subscribers',
  'location',
  'joined',
  'views',
  'timestamp',
  'description',
  'bio_email',
  'instagram',
  'twitter',
  'facebook',
  'tiktok',
  'pinterest',
  'others',
] as const;

@Injectable()
export class YoutubeService {
  constructor(
    @InjectRepository(Youtube)
    private youtubeRepository: Repository<Youtube>,
  ) {}

  async findOne(id: string): Promise<YoutubeType> {
    const found = await this.youtubeRepository.findOne({ where: { id } });
    if (!found) {
      throw new NotFoundException(`User with id ${id} not found!`);
    }
    return found;
  }

  async addYoutubeLeads(input: any): Promise<any> {
    try {
      return await this.youtubeRepository.save(input);
    } catch (error) {
      throw new Error(error);
    }
  }

  async getChannelById(id: string): Promise<YoutubeType | null> {
    const found = await this.youtubeRepository.findOne({ where: { id } });
    if (!found) {
      throw new NotFoundException(`youtube channel with id ${id} not found!`);
    }
    return found;
  }

  async getUnlockedChannelByUser(
    id: string,
    userId: string,
  ): Promise<UnlockedYoutubeType> {
    const channel = await this.youtubeRepository
      .createQueryBuilder('youtube')
      .innerJoin('youtube.users', 'user', 'user.id = :userId', { userId })
      .where('youtube.id = :id', { id })
      .getOne();

    if (channel) {
      return Object.assign(channel, { isUnlocked: true });
    }

    const exists = await this.youtubeRepository.exist({ where: { id } });
    if (!exists) {
      throw new NotFoundException(`youtube channel with id ${id} not found!`);
    }

    throw new ForbiddenException('Unlock this channel to view its data');
  }

  async getUnlockedChannelsByUser(
    channelIds: string[],
    userId: string,
  ): Promise<Youtube[]> {
    const uniqueIds = [...new Set(channelIds)];
    if (uniqueIds.length === 0) {
      return [];
    }

    const channels = await this.youtubeRepository
      .createQueryBuilder('youtube')
      .innerJoin('youtube.users', 'user', 'user.id = :userId', { userId })
      .where('youtube.id IN (:...channelIds)', { channelIds: uniqueIds })
      .getMany();

    if (channels.length !== uniqueIds.length) {
      throw new ForbiddenException(
        'One or more channels are not unlocked by this user.',
      );
    }

    const channelsById = new Map(
      channels.map(channel => [channel.id, channel]),
    );
    const orderedChannels: Youtube[] = [];
    for (const channelId of uniqueIds) {
      const channel = channelsById.get(channelId);
      if (!channel) {
        throw new ForbiddenException(
          'One or more channels are not unlocked by this user.',
        );
      }
      orderedChannels.push(channel);
    }

    return orderedChannels;
  }

  async getLockedYoutubeChannelsCountByUser(
    channelIds: string[],
    userId: string,
  ): Promise<number> {
    const uniqueIds = [...new Set(channelIds)];
    if (uniqueIds.length === 0) {
      return 0;
    }

    const unlockedCount = await this.youtubeRepository
      .createQueryBuilder('youtube')
      .innerJoin('youtube.users', 'user', 'user.id = :userId', { userId })
      .where('youtube.id IN (:...channelIds)', { channelIds: uniqueIds })
      .getCount();

    return Math.max(uniqueIds.length - unlockedCount, 0);
  }

  async getUnlockedChannelsCsvByUser(
    channelIds: string[],
    userId: string,
  ): Promise<string> {
    const channels = await this.getUnlockedChannelsByUser(channelIds, userId);
    const rows = channels.map(channel =>
      YOUTUBE_CSV_COLUMNS.map(column => {
        const value = channel[column];
        const cell = Array.isArray(value)
          ? JSON.stringify(value)
          : value instanceof Date
            ? value.toISOString()
            : value == null
              ? ''
              : String(value);
        const safeCell = /^[\t\r ]*[=+\-@]/.test(cell) ? `'${cell}` : cell;
        return `"${safeCell.replace(/"/g, '""')}"`;
      }).join(','),
    );

    return [
      YOUTUBE_CSV_COLUMNS.map(column => `"${column}"`).join(','),
      ...rows,
    ].join('\r\n');
  }

  /**
   * @Query getAllChannels
   * @param  data GetChannelsInput
   * @return YoutubeType
   */

  async getAllChannels(
    data: GetChannelsInput,
    userId: string,
  ): Promise<ChannelsType | null> {
    const {
      socialblade_category,
      location,
      searchText,
      offset,
      limit,
    } = data;

    try {
      const query = this.youtubeRepository.createQueryBuilder('youtube');

      if (socialblade_category) {
        query.andWhere('youtube.socialblade_category = :socialblade_category', {
          socialblade_category,
        });
      }
      if (location) {
        query.andWhere('youtube.location = :location', { location });
      }
      if (isValidString(searchText)) {
        query.andWhere('youtube.channel_name ILIKE :searchText', {
          searchText: `%${searchText}%`,
        });
      }
      if (data.isUnlocked !== null && data.isUnlocked !== undefined) {
        query.leftJoin(
          'youtube.users',
          'user',
          'user.id = :userId',
          { userId },
        );
        query.andWhere(
          data.isUnlocked ? 'user.id IS NOT NULL' : 'user.id IS NULL',
        );
      }

      const [channels, totalCount] = await query
        .orderBy('youtube.timestamp', 'DESC')
        .skip(offset)
        .take(limit)
        .getManyAndCount();

      if (!channels) {
        throw new NotFoundException(`No Channel found@!`);
      }

      return {
        channels: await this.addUnlockStatus(channels, userId),
        totalCount,
      };
    } catch (error) {
      throw new Error(error);
    }
  }

  private async addUnlockStatus(
    channels: Youtube[],
    userId: string,
  ): Promise<YoutubeBasicType[]> {
    if (channels.length === 0) {
      return channels;
    }

    const unlockedChannels = await this.youtubeRepository
      .createQueryBuilder('youtube')
      .innerJoin('youtube.users', 'user', 'user.id = :userId', { userId })
      .where('youtube.id IN (:...channelIds)', {
        channelIds: channels.map((channel) => channel.id),
      })
      .select('youtube.id', 'id')
      .getRawMany<{ id: string }>();
    const unlockedIds = new Set(unlockedChannels.map((channel) => channel.id));

    return channels.map((channel) =>
      Object.assign(channel, { isUnlocked: unlockedIds.has(channel.id) }),
    );
  }

  //get all categories
  async getChannelCategories(): Promise<CategoriesType | null> {
    const categories = await this.youtubeRepository
      .createQueryBuilder()
      .select('socialblade_category')
      .distinct(true)
      .getRawMany();

    const categoryNames = categories.map(
      (category) => category.socialblade_category,
    );

    return {
      categories: categoryNames.filter((x) => x !== null),
      totalCount: categoryNames.length,
    };
  }

  //get all categories
  async getChannelCountries(): Promise<LocationsType | null> {
    const locations: any = await this.youtubeRepository
      .createQueryBuilder()
      .select('location')
      .distinct(true)
      .getRawMany();

    let locationNames = [];

    // console.log('This is it', locations.length);

    locationNames = locations.map((location) => {
      if (location.location !== null || location.location !== undefined) {
        return location.location;
      } else {
        return;
      }
    });

    return {
      locations: locationNames.filter((x) => x !== null),
      totalCount: locationNames.length,
    };
  }
}
