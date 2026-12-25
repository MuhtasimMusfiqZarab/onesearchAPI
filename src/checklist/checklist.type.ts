import { Field, Int, ObjectType } from '@nestjs/graphql';
import { ChecklistPlatform } from './checklist.enum';

@ObjectType()
export class ChecklistType {
  @Field(() => ChecklistPlatform)
  platform: ChecklistPlatform;

  @Field(() => [String])
  itemIds: string[];

  @Field(() => Int)
  count: number;
}
