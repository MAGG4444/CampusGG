import { MyContentQueryDto } from '../common/dto/my-content.dto';
import {
  Body,
  Controller,
  DefaultValuePipe,
  Get,
  Header,
  StreamableFile,
  UploadedFile,
  UseInterceptors,
  Param,
  ParseIntPipe,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
  UnauthorizedException,
  UseGuards,
  Delete,
  Patch,
} from '@nestjs/common';

import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import type { AuthenticatedRequest } from '../auth/jwt-auth.guard';

import { ForumService } from './forum.service';
import { FileInterceptor } from '@nestjs/platform-express';
import { MAX_IMAGE_UPLOAD_BYTES } from './post-image';
import { CreateForumPostDto } from './dto/create-forum-post.dto';
import { UpdateForumPostDto } from './dto/update-forum-post.dto';

@Controller('forum/posts')
export class ForumController {
  constructor(private readonly forumService: ForumService) {}

  @Get()
  findAll(
    @Query('page', new DefaultValuePipe(1), ParseIntPipe)
    page: number,

    @Query('limit', new DefaultValuePipe(25), ParseIntPipe)
    limit: number,
  ) {
    return this.forumService.findAll(page, limit);
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  findMine(
    @Req() request: AuthenticatedRequest,
    @Query() query: MyContentQueryDto,
  ) {
    if (!request.user?.id) throw new UnauthorizedException();
    return this.forumService.findMine(request.user.id, query);
  }

  @Get(':id')
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.forumService.findOne(id);
  }

  @Get(':id/image')
  @Header('Cache-Control', 'no-store')
  @Header('X-Content-Type-Options', 'nosniff')
  async image(@Param('id', ParseUUIDPipe) id: string) {
    const image = await this.forumService.getPostImage(id);
    return new StreamableFile(image.bytes, { type: image.mimeType });
  }

  @Post()
  @UseGuards(JwtAuthGuard)
  @UseInterceptors(
    FileInterceptor('image', {
      limits: {
        fileSize: MAX_IMAGE_UPLOAD_BYTES + 1,
        files: 1,
        fields: 4,
        parts: 8,
        fieldSize: 50_000,
      },
    }),
  )
  create(
    @Body() dto: CreateForumPostDto,
    @Req() request: AuthenticatedRequest,
    @UploadedFile() image?: { buffer: Buffer },
  ) {
    const userId = request.user?.id;

    if (!userId) {
      throw new UnauthorizedException();
    }

    return image
      ? this.forumService.create(dto, userId, image.buffer)
      : this.forumService.create(dto, userId);
  }

  @Patch(':id')
  @UseGuards(JwtAuthGuard)
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateForumPostDto,
    @Req() request: AuthenticatedRequest,
  ) {
    const userId = request.user?.id;

    if (!userId) {
      throw new UnauthorizedException();
    }

    return this.forumService.update(id, dto, userId);
  }

  @Delete(':id')
  @UseGuards(JwtAuthGuard)
  remove(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() request: AuthenticatedRequest,
  ) {
    const userId = request.user?.id;

    if (!userId) {
      throw new UnauthorizedException();
    }

    return this.forumService.remove(id, userId);
  }

  @Post(':id/like')
  @UseGuards(JwtAuthGuard)
  likePost(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() request: AuthenticatedRequest,
  ) {
    const userId = request.user?.id;

    if (!userId) {
      throw new UnauthorizedException();
    }

    return this.forumService.likePost(id, userId);
  }

  @Delete(':id/like')
  @UseGuards(JwtAuthGuard)
  unlikePost(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() request: AuthenticatedRequest,
  ) {
    const userId = request.user?.id;

    if (!userId) {
      throw new UnauthorizedException();
    }

    return this.forumService.unlikePost(id, userId);
  }

  @Post(':id/dislike')
  @UseGuards(JwtAuthGuard)
  dislikePost(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() request: AuthenticatedRequest,
  ) {
    const userId = request.user?.id;

    if (!userId) {
      throw new UnauthorizedException();
    }

    return this.forumService.likePost(id, userId, true);
  }

  @Delete(':id/dislike')
  @UseGuards(JwtAuthGuard)
  removeDislike(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() request: AuthenticatedRequest,
  ) {
    const userId = request.user?.id;

    if (!userId) {
      throw new UnauthorizedException();
    }

    return this.forumService.unlikePost(id, userId, true);
  }

  @Get(':id/likes')
  getLikeCount(@Param('id', ParseUUIDPipe) id: string) {
    return this.forumService.getLikeCount(id);
  }
}
