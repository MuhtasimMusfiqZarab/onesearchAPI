/* eslint-disable @typescript-eslint/explicit-module-boundary-types */
import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import Request from './request.entity';
import { ILike, Repository } from 'typeorm';

import { GetRequestInput } from './request.input';
import {
  RequestType,
  RequestsType,
  RequestCategoriesType,
  RequestCountriesType,
  RequestPlatformsType,
  RequestStatusType,
} from './request.type';

import { isValidString } from '../utils/validation';
import { defaultOrder } from '../utils/query';

import { UserService } from '../user/user.service';
import { RequestStatusEnum } from './request.enum';

type RequestOptionField = 'category' | 'location' | 'platform' | 'status';

@Injectable()
export class RequestService {
  constructor(
    @InjectRepository(Request)
    private requestRepository: Repository<Request>,
    private userService: UserService,
  ) {}

  async addRequest(input: any): Promise<RequestType> {
    try {
      const saved = await this.requestRepository.save(input);
      return saved;
    } catch (error) {
      throw new Error(error);
    }
  }

  async getRequestById(id: string, userId: string): Promise<RequestType | null> {
    const found = await this.requestRepository.findOne({
      where: { id },
      relations: { youtubeChannels: { users: true } },
    });
    if (!found) {
      throw new NotFoundException(`youtube channel with id ${id} not found!`);
    }

    found.youtubeChannels = found.youtubeChannels.map(channel =>
      Object.assign(channel, {
        isUnlocked: channel.users?.some(user => user.id === userId) ?? false,
      }),
    );
    return found;
  }

  async updateRequestStatus(
    requestId: string,
    status: string,
  ): Promise<RequestType> {
    const requestStatus = Object.values(RequestStatusEnum).find(
      value => value === status,
    );
    if (!requestStatus) {
      throw new BadRequestException(`Invalid request status: ${status}.`);
    }

    const request = await this.requestRepository.findOne({
      where: { id: requestId },
    });
    if (!request) {
      throw new NotFoundException(`Request with id ${requestId} not found.`);
    }

    request.status = requestStatus;
    return this.requestRepository.save(request);
  }

  /**
   * @Query getAllrequests
   * @param  data GetrequestsInput
   * @return YoutubeType
   */

  async getAllRequests(data: GetRequestInput): Promise<RequestsType | null> {
    const {
      category,
      location,
      platform,
      status,
      searchText,
      offset,
      limit,
    } = data;

    try {
      let query: any = {};

      if (category) query = { ...query, category };
      if (location) query = { ...query, location };
      if (platform) query = { ...query, platform };
      if (status) query = { ...query, status };

      if (isValidString(searchText)) {
        query = [{ ...query, country: ILike(`%${searchText}%`) }];
      }

      const [requests, totalCount] = await this.requestRepository.findAndCount({
        where: query,
        order: { ...defaultOrder },
        skip: offset,
        take: limit,
      });

      if (!requests) {
        throw new NotFoundException(`No Channel found@!`);
      }

      return { requests, totalCount };
    } catch (error) {
      throw new Error(error);
    }
  }

  async getAllRequestsOfUser(
    data: GetRequestInput,
    user: any,
  ): Promise<RequestsType | null> {
    const {
      category,
      location,
      platform,
      status,
      searchText,
      offset,
      limit,
    } = data;

    try {
      let query: any = {};

      const id = user?.userId;

      if (category) query = { ...query, category };
      if (location) query = { ...query, location };
      if (platform) query = { ...query, platform };
      if (status) query = { ...query, status };
      if (id) query = { ...query, userId: id };
      if (isValidString(searchText)) {
        query = [{ ...query, country: ILike(`%${searchText}%`) }];
      }

      const [requests, totalCount] = await this.requestRepository.findAndCount({
        where: query,
        order: { ...defaultOrder },
        skip: offset,
        take: limit,
      });

      if (!requests) {
        throw new NotFoundException(`No Channel found@!`);
      }

      return { requests, totalCount };
    } catch (error) {
      throw new Error(error);
    }
  }

  private async getDistinctRequestOptions(
    field: RequestOptionField,
  ): Promise<string[]> {
    const query = this.requestRepository
      .createQueryBuilder('request')
      .select(`request.${field}`, 'value')
      .distinct(true)
      .where(`request.${field} IS NOT NULL`);
    if (field !== 'status') {
      query.andWhere(`TRIM(request.${field}) <> ''`);
    }

    const rows = await query
      .orderBy(`request.${field}`, 'ASC')
      .getRawMany<{ value: string }>();

    return rows.map(row => row.value);
  }

  // //get all categories
  async getRequestCategories(): Promise<RequestCategoriesType | null> {
    const categories = await this.getDistinctRequestOptions('category');

    return {
      categories,
      totalCount: categories.length,
    };
  }

  //get all countries
  async getRequestCountries(): Promise<RequestCountriesType | null> {
    const countries = await this.getDistinctRequestOptions('location');

    return {
      countries,
      totalCount: countries.length,
    };
  }

  //get all platforms
  async getRequestPlatforms(): Promise<RequestPlatformsType | null> {
    const platforms = await this.getDistinctRequestOptions('platform');

    return {
      platforms,
      totalCount: platforms.length,
    };
  }

  //get all statuses
  async getRequestStatuses(): Promise<RequestStatusType | null> {
    const statuses = await this.getDistinctRequestOptions('status');

    return {
      statuses,
      totalCount: statuses.length,
    };
  }
}
