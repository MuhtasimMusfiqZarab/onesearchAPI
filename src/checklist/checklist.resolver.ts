import { Args, Mutation, Query, Resolver } from '@nestjs/graphql';
import { UseGuards } from '@nestjs/common';
import { CurrentUser } from '../shared/decorators/current-user.decorator';
import { AuthGuard } from '../shared/guards/user.guard';
import { ChecklistItemsInput } from './checklist.input';
import { ChecklistPlatform } from './checklist.enum';
import { ChecklistService } from './checklist.service';
import { ChecklistType } from './checklist.type';

@Resolver()
export class ChecklistResolver {
  constructor(private readonly checklistService: ChecklistService) {}

  @Query(() => ChecklistType)
  @UseGuards(AuthGuard)
  getChecklist(
    @Args('platform', { type: () => ChecklistPlatform })
    platform: ChecklistPlatform,
    @CurrentUser() user: { userId: string },
  ): Promise<ChecklistType> {
    return this.checklistService.getChecklist(user.userId, platform);
  }

  @Mutation(() => ChecklistType)
  @UseGuards(AuthGuard)
  addToChecklist(
    @Args('input') input: ChecklistItemsInput,
    @CurrentUser() user: { userId: string },
  ): Promise<ChecklistType> {
    return this.checklistService.addItems(
      user.userId,
      input.platform,
      input.itemIds,
    );
  }

  @Mutation(() => ChecklistType)
  @UseGuards(AuthGuard)
  removeFromChecklist(
    @Args('input') input: ChecklistItemsInput,
    @CurrentUser() user: { userId: string },
  ): Promise<ChecklistType> {
    return this.checklistService.removeItems(
      user.userId,
      input.platform,
      input.itemIds,
    );
  }

  @Mutation(() => ChecklistType)
  @UseGuards(AuthGuard)
  clearChecklist(
    @Args('platform', { type: () => ChecklistPlatform })
    platform: ChecklistPlatform,
    @CurrentUser() user: { userId: string },
  ): Promise<ChecklistType> {
    return this.checklistService.clearChecklist(user.userId, platform);
  }
}
