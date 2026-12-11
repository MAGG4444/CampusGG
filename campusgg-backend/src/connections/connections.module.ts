import { DirectMessageEvents } from '../direct-messages/direct-message-events';
import { forwardRef, Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module';
import { User } from '../users/user.entity';
import { SteamModule } from '../steam/steam.module';
import { Connection } from './connection.entity';
import { ConnectionsController } from './connections.controller';
import { ConnectionsService } from './connections.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([Connection, User]),
    AuthModule,
    forwardRef(() => SteamModule),
  ],
  controllers: [ConnectionsController],
  providers: [ConnectionsService, DirectMessageEvents],
  exports: [ConnectionsService, DirectMessageEvents],
})
export class ConnectionsModule {}
