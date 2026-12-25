/* eslint-disable @typescript-eslint/no-var-requires */
/* eslint-disable @typescript-eslint/explicit-module-boundary-types */
import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { UserService } from '../user/user.service';
import Stripe from 'stripe';
import Subscription from './subscription.entity';
import { SubscriptionStatus } from './subscription.enum';

const stripe = new Stripe(process.env.STRIPE_PRIVATE_KEY!, {
  apiVersion: '2020-08-27',
});

const storeItems = new Map([
  [
    1,
    {
      priceCents: 100 * 25,
      name: 'Silver',
      durationMonths: 1,
      credits: 100,
    },
  ],
  [
    2,
    {
      priceCents: 100 * 50,
      name: 'Gold',
      durationMonths: 3,
      credits: 230,
    },
  ],
  [
    3,
    {
      priceCents: 100 * 100,
      name: 'Platinum',
      durationMonths: 6,
      credits: 500,
    },
  ],
]);

@Injectable()
export class PaymentService {
  constructor(
    private userService: UserService,
    @InjectRepository(Subscription)
    private subscriptionRepository: Repository<Subscription>,
  ) {}

  async processPayment(req, res) {
    if (
      !Array.isArray(req.body.items) ||
      req.body.items.length !== 1 ||
      !Number.isInteger(req.body.items[0]?.id) ||
      !storeItems.has(req.body.items[0].id) ||
      req.body.items[0].quantity !== 1
    ) {
      return res.status(400).json({ error: 'Invalid item selection' });
    }

    try {
      const item = req.body.items[0];
      const storeItem = storeItems.get(item.id)!;
      const clientUrl = process.env.CLIENT_SERVER_URL?.replace(/\/+$/, '');
      if (!clientUrl) {
        return res.status(500).json({ error: 'Client URL is not configured' });
      }

      const session = await stripe.checkout.sessions.create({
        customer_email: req.user.email,
        client_reference_id: req.user.userId,
        metadata: { planId: String(item.id) },
        payment_method_types: ['card'],
        mode: 'payment',
        line_items: [
          {
            price_data: {
              currency: 'usd',
              product_data: {
                name: storeItem.name,
              },
              unit_amount: storeItem.priceCents,
            },
            quantity: 1,
          },
        ],
        success_url: `${clientUrl}/?session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${clientUrl}/dashboard/credit/add?checkout=cancelled`,
      });
      return res.json({ url: session.url });
    } catch (e) {
      return res.status(500).json({ error: e.message });
    }
  }

  async processPaymentForUser(req, res) {
    const sessionId = req.body?.sessionId;
    if (typeof sessionId !== 'string' || !sessionId) {
      return res.status(400).json({ error: 'A checkout session ID is required' });
    }

    try {
      const session = await stripe.checkout.sessions.retrieve(sessionId);
      if (session.status !== 'complete' || session.payment_status !== 'paid') {
        return res.status(409).json({ error: 'Checkout payment is not complete' });
      }

      if (session.client_reference_id !== req.user.userId) {
        return res.status(403).json({ error: 'Checkout session user mismatch' });
      }

      const planId = Number(session.metadata?.planId);
      const plan = storeItems.get(planId);
      if (
        !plan ||
        session.amount_total !== plan.priceCents ||
        session.currency !== 'usd'
      ) {
        return res.status(400).json({ error: 'Invalid subscription purchase' });
      }

      await this.userService.recordSubscriptionPurchase(req.user.userId, {
        checkoutSessionId: session.id,
        planName: plan.name,
        durationMonths: plan.durationMonths,
        creditsGranted: plan.credits,
        amountCents: plan.priceCents,
      });

      return res.json({ status: 'processed' });
    } catch (e) {
      return res.status(500).json({ error: e.message });
    }
  }

  async getSubscriptionsForUser(userId: string): Promise<Subscription[]> {
    const subscriptions = await this.subscriptionRepository.find({
      where: { user: { id: userId } },
      order: { startsAt: 'DESC' },
    });
    const now = new Date();
    let hasStatusChanges = false;

    for (const subscription of subscriptions) {
      const currentStatus =
        subscription.expiresAt.getTime() <= now.getTime()
          ? SubscriptionStatus.Expired
          : subscription.startsAt.getTime() > now.getTime()
            ? SubscriptionStatus.Scheduled
            : SubscriptionStatus.Active;

      if (subscription.status !== currentStatus) {
        subscription.status = currentStatus;
        hasStatusChanges = true;
      }
    }

    return hasStatusChanges
      ? this.subscriptionRepository.save(subscriptions)
      : subscriptions;
  }
}
