import { Column, Entity, Index, ManyToOne, Relation } from 'typeorm';
import { ExtendedBaseEntity } from '../config/_base.entity';
import User from '../user/user.entity';
import { SubscriptionStatus } from './subscription.enum';

@Entity()
@Index('UQ_subscription_checkout_session', ['checkoutSessionId'], {
  unique: true,
})
export default class Subscription extends ExtendedBaseEntity {
  @Column({ type: 'varchar', length: 20 })
  planName: string;

  @Column({ type: 'varchar', length: 20 })
  status: SubscriptionStatus;

  @Column({ type: 'int' })
  durationMonths: number;

  @Column({ type: 'int' })
  creditsGranted: number;

  @Column({ type: 'int' })
  amountCents: number;

  @Column({ type: 'varchar', length: 255 })
  checkoutSessionId: string;

  @Column({ type: 'timestamp' })
  startsAt: Date;

  @Column({ type: 'timestamp' })
  expiresAt: Date;

  @ManyToOne(
    () => User,
    user => user.subscriptions,
    { onDelete: 'CASCADE' },
  )
  user: Relation<User>;
}
