/* eslint-disable @typescript-eslint/explicit-module-boundary-types */
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import Youtube from './youtube.entity';
import { In, Repository } from 'typeorm';
import { parse } from 'csv-parse/sync';
import Request from '../request/request.entity';
import { RequestStatusEnum } from '../request/request.enum';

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

  async importRequestYoutubeCsv(
    requestId: string,
    csvContent: string,
  ): Promise<number> {
    const channels = this.parseYoutubeCsv(csvContent);

    return this.youtubeRepository.manager.transaction(async manager => {
      const requestRepository = manager.getRepository(Request);
      const request = await requestRepository
        .findOne({ where: { id: requestId } });
      if (!request) {
        throw new NotFoundException(`Request with id ${requestId} not found.`);
      }

      const youtubeRepository = manager.getRepository(Youtube);
      const channelBatches = this.chunk(channels, 500);
      for (const batch of channelBatches) {
        await youtubeRepository.upsert(batch, {
          conflictPaths: ['channel_url'],
        });
      }

      for (const batch of channelBatches) {
        const existingChannels = await youtubeRepository.find({
          where: { channel_url: In(batch.map(channel => channel.channel_url)) },
          select: { id: true },
        });
        const parameters: string[] = [];
        const values = existingChannels.map(channel => {
          parameters.push(requestId, channel.id);
          const requestIndex = parameters.length - 1;
          const channelIndex = parameters.length;
          return `($${requestIndex}, $${channelIndex})`;
        });

        if (values.length > 0) {
          await manager.query(
            `INSERT INTO "request_youtube" ("requestId", "youtubeId")
             VALUES ${values.join(', ')}
             ON CONFLICT DO NOTHING`,
            parameters,
          );
        }
      }

      request.status = RequestStatusEnum.Completed;
      await requestRepository.save(request);

      return channels.length;
    });
  }

  private parseYoutubeCsv(
    csvContent: string,
  ): Array<Partial<Youtube> & Pick<Youtube, 'channel_url'>> {
    let parsedRows: unknown;
    try {
      parsedRows = parse(csvContent, {
        bom: true,
        columns: true,
        skip_empty_lines: true,
        trim: true,
      });
    } catch (error) {
      throw new BadRequestException(
        `Invalid CSV: ${error instanceof Error ? error.message : 'Unable to parse the file.'}`,
      );
    }

    if (!Array.isArray(parsedRows) || parsedRows.length === 0) {
      throw new BadRequestException('The CSV must contain at least one channel.');
    }

    const allowedColumns = new Set<string>(YOUTUBE_CSV_COLUMNS);

    const firstRow = parsedRows[0];
    if (
      typeof firstRow !== 'object' ||
      firstRow === null ||
      Array.isArray(firstRow)
    ) {
      throw new BadRequestException('The CSV must have a header row.');
    }

    const headers = Object.keys(firstRow);
    if (!headers.includes('channel_url')) {
      throw new BadRequestException(
        'The CSV must include a channel_url column.',
      );
    }

    const unknownColumns = headers.filter(column => !allowedColumns.has(column));
    if (unknownColumns.length > 0) {
      throw new BadRequestException(
        `Unsupported CSV columns: ${unknownColumns.join(', ')}.`,
      );
    }

    const channelsByUrl = new Map<
      string,
      Partial<Youtube> & Pick<Youtube, 'channel_url'>
    >();

    parsedRows.forEach((value, index) => {
      if (
        typeof value !== 'object' ||
        value === null ||
        Array.isArray(value)
      ) {
        throw new BadRequestException(`CSV row ${index + 2} is invalid.`);
      }

      const row = value as Record<string, unknown>;
      const channelUrl =
        typeof row.channel_url === 'string' ? row.channel_url.trim() : '';
      if (!channelUrl) {
        throw new BadRequestException(
          `CSV row ${index + 2} is missing channel_url.`,
        );
      }
      if (channelUrl.length > 100) {
        throw new BadRequestException(
          `CSV row ${index + 2} has a channel_url longer than 100 characters.`,
        );
      }

      const channel: Partial<Youtube> & Pick<Youtube, 'channel_url'> = {
        channel_url: channelUrl,
      };
      const stringColumns = [
        'channel_name',
        'socialblade_category',
        'location',
        'joined',
        'views',
        'description',
        'instagram',
        'twitter',
        'facebook',
        'tiktok',
        'pinterest',
        'others',
      ] as const;

      for (const column of stringColumns) {
        const cell = row[column];
        if (typeof cell === 'string' && cell.trim() !== '') {
          channel[column] = cell.trim();
        }
      }

      const subscribers = row.subscribers;
      if (typeof subscribers === 'string' && subscribers.trim() !== '') {
        const parsedSubscribers = Number(subscribers);
        if (!Number.isFinite(parsedSubscribers) || parsedSubscribers < 0) {
          throw new BadRequestException(
            `CSV row ${index + 2} has an invalid subscribers value.`,
          );
        }
        channel.subscribers = parsedSubscribers;
      }

      const timestamp = row.timestamp;
      if (typeof timestamp === 'string' && timestamp.trim() !== '') {
        const parsedTimestamp = new Date(timestamp);
        if (Number.isNaN(parsedTimestamp.getTime())) {
          throw new BadRequestException(
            `CSV row ${index + 2} has an invalid timestamp value.`,
          );
        }
        channel.timestamp = parsedTimestamp;
      }

      const bioEmail = row.bio_email;
      if (typeof bioEmail === 'string' && bioEmail.trim() !== '') {
        if (bioEmail.trim().startsWith('[')) {
          let parsedBioEmail: unknown;
          try {
            parsedBioEmail = JSON.parse(bioEmail);
          } catch {
            throw new BadRequestException(
              `CSV row ${index + 2} has an invalid bio_email value.`,
            );
          }
          if (
            !Array.isArray(parsedBioEmail) ||
            !parsedBioEmail.every(email => typeof email === 'string')
          ) {
            throw new BadRequestException(
              `CSV row ${index + 2} has an invalid bio_email value.`,
            );
          }
          channel.bio_email = parsedBioEmail;
        } else {
          channel.bio_email = [bioEmail.trim()];
        }
      }

      const previousChannel = channelsByUrl.get(channelUrl);
      channelsByUrl.set(channelUrl, { ...previousChannel, ...channel });
    });

    return Array.from(channelsByUrl.values());
  }

  private chunk<T>(values: T[], size: number): T[][] {
    const chunks: T[][] = [];
    for (let index = 0; index < values.length; index += size) {
      chunks.push(values.slice(index, index + size));
    }
    return chunks;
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
