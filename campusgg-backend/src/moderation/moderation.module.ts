import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module';
import { User } from '../users/user.entity';
import { AdminReportsController } from './admin-reports.controller';
import { AdminReportsService } from './admin-reports.service';
import { ModerationNoticesController } from './moderation-notices.controller';
import { AdminAppealsController } from './admin-appeals.controller';

@Module({
  imports: [AuthModule, TypeOrmModule.forFeature([User])],
  controllers: [
    AdminReportsController,
    AdminAppealsController,
    ModerationNoticesController,
  ],
  providers: [AdminReportsService],
})
export class ModerationModule {}
