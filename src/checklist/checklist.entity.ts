import {
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  Unique,
  Column,
} from 'typeorm';
import { ChecklistPlatform } from './checklist.enum';

@Entity({ name: 'checklist_item' })
@Unique('UQ_checklist_item_user_platform_item', [
  'userId',
  'platform',
  'itemId',
])
export default class ChecklistItem {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  userId: string;

  @Column({ type: 'varchar', length: 20 })
  platform: ChecklistPlatform;

  @Column({ type: 'uuid' })
  itemId: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamp' })
  createdAt: Date;
}
