import {
  Entity,
  Column,
  OneToOne,
  JoinColumn,
  OneToMany,
  ManyToMany,
  JoinTable,
  Relation,
} from 'typeorm';
import { ExtendedBaseEntity } from '../config/_base.entity';
import { UserAccessRole } from './user.enum';

import Profile from '../profile/profile.entity';
import Payment from '../payment/payment.entity';
import Request from '../request/request.entity';
import Youtube from '../youtube/youtube.entity';
import Linkedin from '../linkedin/linkedin.entity';
import Review from '../review/review.entity';
import Subscription from '../payment/subscription.entity';

@Entity()
export default class User extends ExtendedBaseEntity {
  @Column({ type: 'varchar' })
  firstName: string;

  @Column({ type: 'varchar' })
  lastName: string;

  @Column({ type: 'varchar', unique: true })
  email: string;

  @Column({ type: 'varchar', nullable: true })
  avatarLink: string;

  @Column({ type: 'varchar', nullable: true })
  token: string;

  @Column({ nullable: true })
  authProvider: string;

  @Column({ type: 'boolean', default: true })
  isActive: boolean;

  @Column({
    type: 'enum',
    enum: UserAccessRole,
    default: UserAccessRole.Demo,
  })
  accessRole: UserAccessRole;

  @Column({ type: 'varchar', length: 10, default: 'en' })
  language: string;

  @Column({ type: 'varchar', nullable: true })
  phoneNumber: string;

  @Column({ type: 'varchar', nullable: true })
  country: string;

  @Column({ type: 'varchar', nullable: true })
  city: string;

  @Column({ type: 'varchar', nullable: true })
  reviewText: string;

  @Column({ type: 'int', nullable: true })
  rating: number;

  @Column({ type: 'int', nullable: false, default: 5 })
  availableCredits: number;

  @OneToOne(() => Profile)
  @JoinColumn()
  profile: Relation<Profile>;

  @OneToMany(
    () => Payment,
    payment => payment.user,
    {
      nullable: true,
    },
  )
  payments: Relation<Payment[]>;

  @OneToMany(
    () => Subscription,
    subscription => subscription.user,
  )
  subscriptions: Relation<Subscription[]>;

  @OneToMany(
    () => Request,
    request => request.user,
    {
      nullable: true,
    },
  )
  requests: Relation<Request[]>;

  @OneToOne(
    () => Review,
    review => review.user,
  )
  review: Relation<Review>;

  @ManyToMany(
    () => Youtube,
    youtube => youtube.users,
  )
  @JoinTable({ name: 'user_youtube' })
  youtube: Relation<Youtube[]>;

  @ManyToMany(
    () => Linkedin,
    linkedin => linkedin.users,
  )
  @JoinTable({ name: 'user_linkedin' })
  linkedin: Relation<Linkedin[]>;
}
