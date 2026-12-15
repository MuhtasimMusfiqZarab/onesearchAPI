import { ObjectType, Field, Int, ID } from '@nestjs/graphql';
import { ExtendedBaseEntity } from '../config/_base.entity';
import { AuthProvider, UserAccessRole } from './user.enum';
import { ProfileType } from '../profile/profile.type';
import { YoutubeType } from '../youtube/youtube.type';
import { PaymentType } from '../payment/payment.type';
import { RequestType } from '../request/request.type';

import { LinkedinBasicType } from '../linkedin/linkedin.type';
import { YoutubeBasicType } from '../youtube/youtube.type';
import { ReviewType } from '../review/review.type';

@ObjectType()
export class UserType extends ExtendedBaseEntity {
  @Field({ nullable: true })
  firstName: string;

  @Field({ nullable: true })
  lastName: string;

  @Field({ nullable: true })
  email: string;

  @Field({ nullable: true })
  avatarLink: string;

  @Field({ nullable: true })
  token: string;

  @Field(() => AuthProvider, { nullable: true })
  authProvider: string;

  @Field({ nullable: true })
  isActive: boolean;

  @Field(() => UserAccessRole)
  accessRole: UserAccessRole;

  @Field({ nullable: true })
  language: string;

  @Field({ nullable: true })
  reviewText: string;

  @Field({ nullable: true })
  rating: number;

  @Field({ nullable: true, defaultValue: 0 })
  availableCredits: number;

  @Field({ nullable: true })
  profile: ProfileType;

  @Field(() => [PaymentType], { nullable: true })
  payments: PaymentType[];

  @Field(() => [RequestType], { nullable: true })
  requests: RequestType[];

  @Field(() => ReviewType, { nullable: true })
  review: ReviewType;

  @Field(() => [LinkedinBasicType], { nullable: true })
  linkedin: LinkedinBasicType[];

  @Field(() => [YoutubeBasicType], { nullable: true })
  youtube: YoutubeBasicType[];
}

@ObjectType()
export class UserReviewType extends ExtendedBaseEntity {
  @Field({ nullable: true })
  firstName: string;

  @Field({ nullable: true })
  lastName: string;

  @Field({ nullable: true })
  reviewText: string;

  @Field({ nullable: true })
  rating: number;
}

@ObjectType()
export class GetAllUsersType {
  @Field(() => [UserType])
  users: UserType[];

  @Field(() => Int)
  totalCount: number;
}

@ObjectType()
export class GetAllUserReviewsType {
  @Field(() => [UserReviewType])
  users: UserReviewType[];

  @Field(() => Int)
  totalCount: number;
}
