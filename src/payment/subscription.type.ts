import { Field, ID, Int, ObjectType } from '@nestjs/graphql';

@ObjectType()
export class SubscriptionType {
  @Field(() => ID)
  id: string;

  @Field()
  planName: string;

  @Field()
  status: string;

  @Field(() => Int)
  durationMonths: number;

  @Field(() => Int)
  creditsGranted: number;

  @Field(() => Int)
  amountCents: number;

  @Field()
  startsAt: Date;

  @Field()
  expiresAt: Date;
}
