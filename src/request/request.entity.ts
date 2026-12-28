import {
  Entity,
  Column,
  ManyToOne,
  ManyToMany,
  JoinTable,
  Relation,
} from 'typeorm';
import { ExtendedBaseEntity } from '../config/_base.entity';

import { RequestStatusEnum } from './request.enum';

import User from '../user/user.entity';
import Youtube from '../youtube/youtube.entity';

@Entity()
export default class Request extends ExtendedBaseEntity {
  @Column({ type: 'varchar', nullable: true })
  platform: string;

  @Column({ type: 'varchar', nullable: true })
  location: string;

  @Column({ type: 'varchar', nullable: true })
  category: string;

  @Column({ type: 'varchar', nullable: true })
  datasize: string;

  @Column({
    type: 'enum',
    enum: RequestStatusEnum,
    default: RequestStatusEnum.Requested,
  })
  status: RequestStatusEnum;

  @Column({ type: 'text', nullable: true })
  description: string;

  @ManyToOne(
    () => User,
    user => user.requests,
  )
  user: Relation<User>;

  @Column({ type: 'varchar', nullable: true })
  userId: string;

  @ManyToMany(
    () => Youtube,
    youtube => youtube.requests,
  )
  @JoinTable({
    name: 'request_youtube',
    joinColumn: { name: 'requestId', referencedColumnName: 'id' },
    inverseJoinColumn: { name: 'youtubeId', referencedColumnName: 'id' },
  })
  youtubeChannels: Relation<Youtube[]>;
}
