import { Query, Resolver } from '@nestjs/graphql';
import { UseGuards } from '@nestjs/common';
import { AuthGuard } from '../shared/guards/user.guard';
import { CurrentUser } from '../shared/decorators/current-user.decorator';
import { SubscriptionType } from './subscription.type';
import { PaymentService } from './payment.service';

@Resolver()
export class PaymentResolver {
  constructor(private readonly paymentService: PaymentService) {}

  @UseGuards(AuthGuard)
  @Query(() => [SubscriptionType])
  async mySubscriptions(
    @CurrentUser() user: { userId: string },
  ): Promise<SubscriptionType[]> {
    return this.paymentService.getSubscriptionsForUser(user.userId);
  }
}
