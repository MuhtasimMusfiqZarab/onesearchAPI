import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module';
import Google from '../google/google.entity';
import Linkedin from '../linkedin/linkedin.entity';
import Youtube from '../youtube/youtube.entity';
import ChecklistItem from './checklist.entity';
import { ChecklistResolver } from './checklist.resolver';
import { ChecklistService } from './checklist.service';

@Module({
  imports: [
    AuthModule,
    TypeOrmModule.forFeature([ChecklistItem, Youtube, Linkedin, Google]),
  ],
  providers: [ChecklistResolver, ChecklistService],
})
export class ChecklistModule {}
