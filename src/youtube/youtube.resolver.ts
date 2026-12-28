import { Args, Query, Resolver, Int, Mutation } from '@nestjs/graphql';
import { YoutubeService } from './youtube.service';
import {
  CategoriesType,
  ChannelsType,
  YoutubeBasicType,
  LocationsType,
  UnlockedYoutubeType,
} from './youtube.type';

import { AuthGuard, AdminGuard } from '../shared/guards/user.guard';
import { UseGuards } from '@nestjs/common';

import {
  BulkYoutubeInput,
  BulkYoutubeUnlockInput,
  GetUnlockedYoutubeChannelsInput,
  GetChannelsInput,
  UploadRequestYoutubeCsvInput,
  UserYoutubeInput,
} from './youtube.input';
import { YoutubeType, UserYoutubeType } from './youtube.type';

import { UserService } from '../user/user.service';
import { CurrentUser } from '../shared/decorators/current-user.decorator';

@Resolver(() => YoutubeBasicType)
export class YoutubeResolver {
  constructor(
    private readonly youtubeService: YoutubeService,
    private readonly userService: UserService,
  ) {}

  //add new lead
  @Mutation(() => [YoutubeType])
  @UseGuards(AdminGuard)
  async addYoutubeLeads(
    @Args('input', { type: () => [BulkYoutubeInput], nullable: false })
    input: BulkYoutubeInput[],
  ): Promise<YoutubeType[]> {
    return this.youtubeService.addYoutubeLeads(input);
  }

  @Mutation(() => Int)
  @UseGuards(AdminGuard)
  async uploadRequestYoutubeCsv(
    @Args('input') input: UploadRequestYoutubeCsvInput,
  ): Promise<number> {
    return this.youtubeService.importRequestYoutubeCsv(
      input.requestId,
      input.csvContent,
    );
  }

  //get specific user
  @UseGuards(AuthGuard)
  @Query(() => UnlockedYoutubeType, { nullable: true })
  async channel(
    @Args('id', { type: () => String }) id: string,
    @CurrentUser() user: { userId: string },
  ): Promise<UnlockedYoutubeType> {
    return this.youtubeService.getUnlockedChannelByUser(id, user.userId);
  }

  @UseGuards(AuthGuard)
  @Query(() => String)
  async getUnlockedYoutubeChannelsCsv(
    @Args('input') input: GetUnlockedYoutubeChannelsInput,
    @CurrentUser() user: { userId: string },
  ): Promise<string> {
    return this.youtubeService.getUnlockedChannelsCsvByUser(
      input.channelIds,
      user.userId,
    );
  }

  @UseGuards(AuthGuard)
  @Query(() => Int)
  async getLockedYoutubeChannelsCount(
    @Args('input') input: GetUnlockedYoutubeChannelsInput,
    @CurrentUser() user: { userId: string },
  ): Promise<number> {
    return this.youtubeService.getLockedYoutubeChannelsCountByUser(
      input.channelIds,
      user.userId,
    );
  }

  @UseGuards(AuthGuard)
  @Mutation(() => [UserYoutubeType])
  async unlockYoutubeLeads(
    @Args('input') input: BulkYoutubeUnlockInput,
    @CurrentUser() user: { userId: string },
  ): Promise<UserYoutubeType[]> {
    const unlockedYoutubeIds = await this.userService.unlockYoutubeLeads(
      user.userId,
      input.youtubeIds,
    );
    return unlockedYoutubeIds.map(youtubeId => ({
      userId: user.userId,
      youtubeId,
    }));
  }

  //get all channels
  @UseGuards(AuthGuard)
  @Query(() => ChannelsType, { nullable: true })
  async getAllChannels(
    @Args('data') data: GetChannelsInput,
    @CurrentUser() user: { userId: string },
  ): Promise<ChannelsType | null> {
    return await this.youtubeService.getAllChannels(data, user.userId);
  }

  @UseGuards(AuthGuard)
  @Query(() => CategoriesType, { nullable: true })
  async getAllCategories(): Promise<CategoriesType | null> {
    return await this.youtubeService.getChannelCategories();
  }

  @UseGuards(AuthGuard)
  @Query(() => LocationsType, { nullable: true })
  async getChannelCountries(): Promise<LocationsType | null> {
    return await this.youtubeService.getChannelCountries();
  }

  //unlock youtube
  @Mutation(() => UserYoutubeType)
  @UseGuards(AuthGuard)
  async unlockYoutubeLead(
    @Args('input', { type: () => UserYoutubeInput, nullable: false })
    input: UserYoutubeInput,
    @CurrentUser() user: { userId: string },
  ): Promise<any> {
    const { youtubeId } = input;
    await this.youtubeService.findOne(youtubeId);
    await this.userService.unlockYoutubeLead(user.userId, youtubeId);

    return { userId: user.userId, youtubeId };
  }
}
