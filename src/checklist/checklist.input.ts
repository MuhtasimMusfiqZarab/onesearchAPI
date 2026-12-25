import { Field, InputType } from '@nestjs/graphql';
import { ArrayNotEmpty, IsArray, IsUUID } from 'class-validator';
import { ChecklistPlatform } from './checklist.enum';

@InputType()
export class ChecklistItemsInput {
  @Field(() => ChecklistPlatform)
  platform: ChecklistPlatform;

  @Field(() => [String])
  @IsArray()
  @ArrayNotEmpty()
  @IsUUID('all', { each: true })
  itemIds: string[];
}
