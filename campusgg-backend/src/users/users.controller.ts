import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Header,
  StreamableFile,
  Patch,
  Post,
  Req,
  UnauthorizedException,
  UseGuards,
  ValidationPipe,
} from '@nestjs/common';

import { UsersService } from './users.service';
import { CreateUserDto } from './dto/create-user.dto';
import { User } from './user.entity';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import type { AuthenticatedRequest } from '../auth/jwt-auth.guard';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { DeleteAccountDto } from './dto/delete-account.dto';
import {
  ProfileResponseDto,
  PublicProfileDto,
} from './dto/profile-response.dto';

@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  private sanitizeUser(user: Partial<User>) {
    const safeUser = { ...user };
    delete safeUser.verificationToken;
    delete safeUser.tokenExpiresAt;
    delete safeUser.password;
    delete safeUser.profilePicture;
    delete safeUser.isAdmin;
    return safeUser;
  }

  @Post()
  async create(@Body() createUserDto: CreateUserDto) {
    const user = await this.usersService.create(createUserDto);
    return this.sanitizeUser(user);
  }

  @Get()
  async findAll() {
    const users = await this.usersService.findAll();
    return users.map((user) => new PublicProfileDto(user));
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  async findMe(@Req() request: AuthenticatedRequest) {
    if (!request.user?.id) throw new UnauthorizedException();
    return new ProfileResponseDto(
      await this.usersService.findPrivateProfile(request.user.id),
    );
  }

  @Patch('me')
  @UseGuards(JwtAuthGuard)
  async updateMe(
    @Req() request: AuthenticatedRequest,
    @Body(
      new ValidationPipe({
        expectedType: UpdateProfileDto,
        transform: true,
        whitelist: true,
        forbidNonWhitelisted: true,
      }),
    )
    body: unknown,
  ) {
    if (!request.user?.id) throw new UnauthorizedException();
    return new ProfileResponseDto(
      await this.usersService.updateProfile(
        request.user.id,
        body as UpdateProfileDto,
      ),
    );
  }

  @Get(':id/avatar')
  @Header('Cache-Control', 'no-store')
  @Header('X-Content-Type-Options', 'nosniff')
  async avatar(@Param('id', ParseUUIDPipe) id: string) {
    return new StreamableFile(await this.usersService.getProfilePicture(id), {
      type: 'image/png',
    });
  }

  @Delete('me')
  @UseGuards(JwtAuthGuard)
  @HttpCode(204)
  async deleteAccount(
    @Req() request: AuthenticatedRequest,
    @Body(
      new ValidationPipe({
        expectedType: DeleteAccountDto,
        transform: true,
        whitelist: true,
        forbidNonWhitelisted: true,
      }),
    )
    body: unknown,
  ): Promise<void> {
    if (!request.user?.id) throw new UnauthorizedException();
    await this.usersService.deleteAccount(
      request.user.id,
      (body as DeleteAccountDto).password,
    );
  }

  @Get(':id')
  async findOne(@Param('id') id: string) {
    const user = await this.usersService.findOne(id);
    return new PublicProfileDto(user);
  }
}
