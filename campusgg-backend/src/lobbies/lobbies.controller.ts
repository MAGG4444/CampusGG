import { MyContentQueryDto } from '../common/dto/my-content.dto';
import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';

import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { OptionalJwtAuthGuard } from '../auth/optional-jwt-auth.guard';
import type { AuthenticatedRequest } from '../auth/jwt-auth.guard';

import { CreateLobbyDto, PublishLobbyDto } from './dto/create-lobby.dto';
import { SwitchLobbyDto } from './dto/switch-lobby.dto';
import { SearchLobbiesDto } from './dto/search-lobbies.dto';
import { LobbiesService } from './lobbies.service';
import { LobbyChatService } from './lobby-chat.service';
import { CreateLobbyMessageDto } from './dto/create-lobby-message.dto';

@Controller('lobbies')
export class LobbiesController {
  constructor(
    private readonly lobbiesService: LobbiesService,
    private readonly lobbyChat: LobbyChatService,
  ) {}

  // ============================================================
  // GET ALL MOCK LOBBIES
  // Keep existing mock data until frontend integration
  // ============================================================

  @Get()
  getAllLobbies() {
    return [
      {
        id: 1,
        name: 'Valorant Ranked Grind',
        host: 'Justin',
        game: 'Valorant',
        level: 'Advanced',
        details: 'Gold/Plat players only',
      },
      {
        id: 2,
        name: 'Late Night CS2 Queue',
        host: 'Alex',
        game: 'CS2',
        level: 'Intermediate',
        details: 'Competitive matches',
      },
      {
        id: 3,
        name: 'Apex Chill Lobby',
        host: 'Maya',
        game: 'Apex',
        level: 'Beginner',
        details: 'Casual trios and ranked',
      },
      {
        id: 4,
        name: 'Overwatch 2 Team Up',
        host: 'Chris',
        game: 'Overwatch 2',
        level: 'Intermediate',
        details: 'Need support and tank',
      },
    ];
  }

  // ============================================================
  // GET DATABASE LOBBIES
  // Retrieve real PostgreSQL lobbies with optional filters
  // ============================================================

  @Get('db')
  @UseGuards(OptionalJwtAuthGuard)
  @Header('Cache-Control', 'private, no-store')
  async getDatabaseLobbies(
    @Query() filters: SearchLobbiesDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.lobbiesService.findAll(filters, request.user?.id);
  }

  // ============================================================
  // GET LOBBY BY ID
  // Retrieve a specific PostgreSQL lobby using its UUID
  // ============================================================

  @Get('me')
  @UseGuards(JwtAuthGuard)
  findMine(
    @Req() request: AuthenticatedRequest,
    @Query() query: MyContentQueryDto,
  ) {
    if (!request.user?.id) throw new UnauthorizedException();
    return this.lobbiesService.findMine(request.user.id, query);
  }

  @Get('memberships/me')
  @UseGuards(JwtAuthGuard)
  findMyMemberships(@Req() request: AuthenticatedRequest) {
    return this.lobbiesService.findMyMemberships(
      this.getAuthenticatedUserId(request),
    );
  }

  @Get(':id')
  @UseGuards(OptionalJwtAuthGuard)
  @Header('Cache-Control', 'private, no-store')
  async getLobbyById(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.lobbiesService.findOne(id, request.user?.id);
  }

  // ============================================================
  // AUTHENTICATED USER HELPER
  // Extract user ID from the verified JWT
  // ============================================================

  private getAuthenticatedUserId(request: AuthenticatedRequest): string {
    if (!request.user?.id) {
      throw new UnauthorizedException('Authentication required');
    }

    return request.user.id;
  }

  // ============================================================
  // CREATE LOBBY
  // Only authenticated users can create lobbies
  // ============================================================

  @Post()
  @UseGuards(JwtAuthGuard)
  async createLobby(
    @Body() dto: PublishLobbyDto,
    @Req() request: AuthenticatedRequest,
  ) {
    const userId = this.getAuthenticatedUserId(request);

    return this.lobbiesService.create(dto, userId);
  }

  // ============================================================
  // JOIN LOBBY
  // Add the authenticated user to an existing public lobby
  // ============================================================

  @Post(':id/join')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  async joinLobby(
    @Param('id', ParseUUIDPipe) lobbyId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    const userId = this.getAuthenticatedUserId(request);

    await this.lobbiesService.joinLobby(lobbyId, userId);

    return {
      message: 'Successfully joined lobby',
    };
  }

  // ============================================================
  // LEAVE LOBBY
  // Remove the authenticated user from an existing lobby
  // ============================================================

  @Post(':id/invitations/:messageId/accept')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  async acceptInvitation(
    @Param('id', ParseUUIDPipe) lobbyId: string,
    @Param('messageId', ParseUUIDPipe) messageId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    await this.lobbiesService.joinLobby(
      lobbyId,
      this.getAuthenticatedUserId(request),
      messageId,
    );
    return { message: 'Successfully joined lobby' };
  }

  @Post(':id/switch')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  async switchLobby(
    @Param('id', ParseUUIDPipe) lobbyId: string,
    @Req() request: AuthenticatedRequest,
    @Body() confirmation: SwitchLobbyDto,
  ) {
    const role = await this.lobbiesService.joinLobby(
      lobbyId,
      this.getAuthenticatedUserId(request),
      undefined,
      confirmation,
    );
    return { message: 'Successfully joined lobby', role };
  }

  @Post(':id/invitations/:messageId/switch')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  async switchByInvitation(
    @Param('id', ParseUUIDPipe) lobbyId: string,
    @Param('messageId', ParseUUIDPipe) messageId: string,
    @Req() request: AuthenticatedRequest,
    @Body() confirmation: SwitchLobbyDto,
  ) {
    await this.lobbiesService.joinLobby(
      lobbyId,
      this.getAuthenticatedUserId(request),
      messageId,
      confirmation,
    );
    return { message: 'Successfully joined lobby' };
  }

  @Post(':id/leave')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  async leaveLobby(
    @Param('id', ParseUUIDPipe) lobbyId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    const userId = this.getAuthenticatedUserId(request);

    await this.lobbiesService.leaveLobby(lobbyId, userId);

    return {
      message: 'Successfully left lobby',
    };
  }

  @Get(':id/members')
  @UseGuards(JwtAuthGuard)
  @Header('Cache-Control', 'private, no-store')
  async getLobbyMembers(
    @Param('id', ParseUUIDPipe) lobbyId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.lobbiesService.findMembers(
      lobbyId,
      this.getAuthenticatedUserId(request),
    );
  }

  @Patch(':id')
  @UseGuards(JwtAuthGuard)
  async editLobby(
    @Param('id', ParseUUIDPipe) lobbyId: string,
    @Req() request: AuthenticatedRequest,
    @Body() dto: CreateLobbyDto,
  ) {
    return this.lobbiesService.editLobby(
      lobbyId,
      this.getAuthenticatedUserId(request),
      dto,
    );
  }

  @Delete(':id')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.NO_CONTENT)
  async deleteLobby(
    @Param('id', ParseUUIDPipe) lobbyId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    await this.lobbiesService.deleteLobby(
      lobbyId,
      this.getAuthenticatedUserId(request),
    );
  }

  @Get(':id/messages')
  @UseGuards(JwtAuthGuard)
  getMessages(
    @Param('id', ParseUUIDPipe) lobbyId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.lobbyChat.list(lobbyId, this.getAuthenticatedUserId(request));
  }

  @Post(':id/messages')
  @UseGuards(JwtAuthGuard)
  sendMessage(
    @Param('id', ParseUUIDPipe) lobbyId: string,
    @Req() request: AuthenticatedRequest,
    @Body() dto: CreateLobbyMessageDto,
  ) {
    return this.lobbyChat.send(
      lobbyId,
      this.getAuthenticatedUserId(request),
      dto.content,
    );
  }

  @Get(':id/messages/read-state')
  @UseGuards(JwtAuthGuard)
  getReadState(
    @Param('id', ParseUUIDPipe) lobbyId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.lobbyChat.readState(
      lobbyId,
      this.getAuthenticatedUserId(request),
    );
  }

  @Post(':id/messages/:messageId/read')
  @UseGuards(JwtAuthGuard)
  markRead(
    @Param('id', ParseUUIDPipe) lobbyId: string,
    @Param('messageId', ParseUUIDPipe) messageId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.lobbyChat.markRead(
      lobbyId,
      this.getAuthenticatedUserId(request),
      messageId,
    );
  }
}
