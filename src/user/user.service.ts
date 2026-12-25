import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import User from './user.entity';
import {
  RegistrationInput,
  GetUsersInput,
  AddReviewInput,
  GetUserReviewInput,
} from './user.input';
import { UserAccessRole } from './user.enum';
import { GetAllUsersType, GetAllUserReviewsType } from './user.type';
import { isValidString } from '../utils/validation';
import { ILike, In, IsNull, MoreThan, Not, Repository } from 'typeorm';
import { UserType } from './user.type';
import { InjectRepository } from '@nestjs/typeorm';
import Youtube from '../youtube/youtube.entity';
import Subscription from '../payment/subscription.entity';
import { SubscriptionStatus } from '../payment/subscription.enum';

export interface SubscriptionPurchase {
  checkoutSessionId: string;
  planName: string;
  durationMonths: number;
  creditsGranted: number;
  amountCents: number;
}

function addCalendarMonths(date: Date, months: number): Date {
  const result = new Date(date);
  const originalDay = result.getUTCDate();
  result.setUTCDate(1);
  result.setUTCMonth(result.getUTCMonth() + months);
  const finalDayOfMonth = new Date(
    Date.UTC(result.getUTCFullYear(), result.getUTCMonth() + 1, 0),
  ).getUTCDate();
  result.setUTCDate(Math.min(originalDay, finalDayOfMonth));
  return result;
}

@Injectable()
export class UserService {
  constructor(
    @InjectRepository(User)
    private userRepository: Repository<User>,
  ) {}

  async findOne(id: string): Promise<UserType> {
    const found = await this.userRepository.findOne({
      where: { id },
      relations: ['requests', 'youtube', 'linkedin'],
    });
    if (!found) {
      throw new NotFoundException(`User with id ${id} not found!`);
    }
    return found;
  }

  async buyCredits(id: string): Promise<any> {
    const result = await this.userRepository
      .createQueryBuilder()
      .update(User)
      .set({
        availableCredits: () => 'COALESCE("availableCredits", 0) + 1000',
      })
      .where('id = :id', { id })
      .execute();

    if (!result.affected) {
      throw new NotFoundException(`User with id ${id} not found!`);
    }

    return this.userRepository.findOne({ where: { id } });
  }

  async recordSubscriptionPurchase(
    userId: string,
    purchase: SubscriptionPurchase,
  ): Promise<Subscription> {
    if (
      !purchase.checkoutSessionId ||
      !Number.isInteger(purchase.durationMonths) ||
      purchase.durationMonths <= 0 ||
      !Number.isInteger(purchase.creditsGranted) ||
      purchase.creditsGranted <= 0 ||
      !Number.isInteger(purchase.amountCents) ||
      purchase.amountCents <= 0
    ) {
      throw new BadRequestException('Invalid subscription purchase details.');
    }

    return this.userRepository.manager.transaction(async manager => {
      const subscriptions = manager.getRepository(Subscription);
      const existingSubscription = await subscriptions.findOne({
        where: { checkoutSessionId: purchase.checkoutSessionId },
        relations: ['user'],
      });

      if (existingSubscription) {
        if (existingSubscription.user.id !== userId) {
          throw new ForbiddenException(
            'This checkout session belongs to another user.',
          );
        }
        return existingSubscription;
      }

      const users = manager.getRepository(User);
      const user = await users.findOne({ where: { id: userId } });
      if (!user) {
        throw new NotFoundException(`User with id ${userId} not found!`);
      }

      const now = new Date();
      const latestSubscription = await subscriptions.findOne({
        where: { user: { id: userId }, expiresAt: MoreThan(now) },
        order: { expiresAt: 'DESC' },
      });
      const startsAt = latestSubscription
        ? new Date(latestSubscription.expiresAt)
        : now;
      const expiresAt = addCalendarMonths(startsAt, purchase.durationMonths);
      const subscription = subscriptions.create({
        ...purchase,
        status:
          startsAt.getTime() > now.getTime()
            ? SubscriptionStatus.Scheduled
            : SubscriptionStatus.Active,
        startsAt,
        expiresAt,
        user,
      });

      await subscriptions.save(subscription);

      const result = await users.increment(
        { id: userId },
        'availableCredits',
        purchase.creditsGranted,
      );
      if (!result.affected) {
        throw new NotFoundException(`User with id ${userId} not found!`);
      }

      return subscription;
    });
  }

  async unlockYoutubeLead(
    userId: string,
    youtubeId: string,
  ): Promise<void> {
    await this.unlockYoutubeLeads(userId, [youtubeId]);
  }

  async unlockYoutubeLeads(
    userId: string,
    youtubeIds: string[],
  ): Promise<string[]> {
    const uniqueIds = [...new Set(youtubeIds)];
    if (uniqueIds.length === 0) {
      return [];
    }

    return this.userRepository.manager.transaction(async manager => {
      const users = manager.getRepository(User);
      const user = await users.findOne({
        where: { id: userId },
        relations: ['youtube'],
      });

      if (!user) {
        throw new NotFoundException(`User with id ${userId} not found!`);
      }

      const alreadyUnlockedIds = new Set(
        (user.youtube ?? []).map(youtube => youtube.id),
      );
      const idsToUnlock = uniqueIds.filter(
        youtubeId => !alreadyUnlockedIds.has(youtubeId),
      );
      if (idsToUnlock.length === 0) {
        return [];
      }

      const channelCount = await manager
        .getRepository(Youtube)
        .countBy({ id: In(idsToUnlock) });
      if (channelCount !== idsToUnlock.length) {
        throw new NotFoundException('One or more YouTube channels were not found.');
      }

      const result = await users.decrement(
        { id: userId, availableCredits: MoreThan(idsToUnlock.length - 1) },
        'availableCredits',
        idsToUnlock.length,
      );

      if (!result.affected) {
        throw new BadRequestException('Insufficient credits to unlock leads');
      }

      await manager
        .createQueryBuilder()
        .relation(User, 'youtube')
        .of(userId)
        .add(idsToUnlock);

      return idsToUnlock;
    });
  }

  async createUser(input: RegistrationInput): Promise<UserType> {
    const {
      firstName,
      lastName,
      email,
      avatarLink,
      token,
      authProvider,
    } = input;

    try {
      let queryArgs: any = [{ email }, { token }];
      queryArgs = [{ email }, { token }];

      const user = await User.findOne({ where: queryArgs });

      if (user) {
        return user;
      } else {
        const createdBy = 'DEFAULT_USER';

        let accessRole: UserAccessRole = UserAccessRole.Demo;

        if (email === process.env.DEFAULT_ADMIN_EMAIL) {
          accessRole = UserAccessRole.Admin;
        }

        const newUser = User.create({
          firstName,
          lastName,
          email,
          avatarLink,
          token,
          authProvider,
          accessRole,
          availableCredits: 5,
          createdBy,
          updatedBy: createdBy,
        });
        return await newUser.save();
      }
    } catch (error) {
      throw new Error(error);
    }
  }

  async getAllUsers(data: GetUsersInput): Promise<GetAllUsersType> {
    const { location, searchText, offset, limit, accessRole } = data;

    try {
      let query: any = {};

      if (location) query = { ...query, location };
      if (accessRole) query = { ...query, accessRole };

      if (isValidString(searchText)) {
        query = [{ ...query, firstName: ILike(`%${searchText}%`) }];
      }

      const [users, totalCount] = await this.userRepository.findAndCount({
        where: query,
        // order: { ...defaultOrder },
        skip: offset,
        take: limit,
        relations: ['profile', 'youtube', 'requests'],
      });

      if (!users) {
        throw new NotFoundException(`No user found@!`);
      }

      return { users, totalCount };
    } catch (error) {
      throw new Error(error);
    }
  }

  async getAllUserReviews(
    data: GetUserReviewInput,
  ): Promise<GetAllUserReviewsType> {
    const { offset, limit } = data;

    try {
      const [users, totalCount] = await this.userRepository.findAndCount({
        where: {
          reviewText: Not(IsNull()),
        },
        // order: { ...defaultOrder },
        skip: offset,
        take: limit,
        relations: ['profile', 'youtube'],
      });

      if (!users) {
        throw new NotFoundException(`No user found@!`);
      }

      return { users, totalCount };
    } catch (error) {
      throw new Error(error);
    }
  }

  //-------------------------------------------------------------
  async addUserReview(input: AddReviewInput): Promise<any> {
    const { id, reviewText, rating } = input;

    const found = await this.userRepository
      .createQueryBuilder()
      .update(User)
      .set({ reviewText: reviewText, rating: rating })
      .where('id = :id', { id })
      .execute();

    if (!found) {
      throw new NotFoundException(`User with id ${id} not found!`);
    }
    return await this.userRepository.findOne({
      where: { id },
    });
  }
}
