import {
  Controller,
  Delete,
  Get,
  Header,
  Headers,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Req,
  Res,
  StreamableFile,
  UnauthorizedException,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Response } from 'express';
import {
  JwtAuthGuard,
  type AuthenticatedRequest,
} from '../auth/jwt-auth.guard';
import { MAX_VIDEO_BYTES } from './forum-media-file';
import { ForumMediaService } from './forum-media.service';

function ownerId(request: AuthenticatedRequest) {
  if (!request.user?.id) throw new UnauthorizedException();
  return request.user.id;
}

@Controller('forum/media')
export class ForumMediaController {
  constructor(private readonly media: ForumMediaService) {}

  @Post()
  @UseGuards(JwtAuthGuard)
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: MAX_VIDEO_BYTES + 1, files: 1, fields: 0, parts: 2 },
    }),
  )
  upload(
    @Req() request: AuthenticatedRequest,
    @UploadedFile() file?: { buffer: Buffer },
  ) {
    return this.media.upload(ownerId(request), file?.buffer);
  }

  @Patch(':id/retain')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.NO_CONTENT)
  retain(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.media.retain(id, ownerId(request));
  }

  @Delete(':id')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.NO_CONTENT)
  discard(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.media.discard(id, ownerId(request));
  }

  @Get(':id/preview')
  @UseGuards(JwtAuthGuard)
  @Header('Cache-Control', 'private, no-store')
  preview(
    @Param('id', ParseUUIDPipe) id: string,
    @Headers('range') range: string | undefined,
    @Res({ passthrough: true }) response: Response,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.serve(id, range, response, ownerId(request));
  }

  @Get(':id')
  @Header('Cache-Control', 'no-store')
  read(
    @Param('id', ParseUUIDPipe) id: string,
    @Headers('range') range: string | undefined,
    @Res({ passthrough: true }) response: Response,
  ) {
    return this.serve(id, range, response);
  }

  private async serve(
    id: string,
    range: string | undefined,
    response: Response,
    owner?: string,
  ) {
    const file = await this.media.read(id, range, owner);
    response.setHeader('Accept-Ranges', 'bytes');
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.setHeader(
      'Content-Security-Policy',
      "default-src 'none'; sandbox",
    );
    response.status(file.status);
    if (file.status === HttpStatus.REQUESTED_RANGE_NOT_SATISFIABLE) {
      response.setHeader('Content-Range', `bytes */${file.size}`);
      return;
    }
    if (!owner) response.setHeader('Cache-Control', 'public, max-age=300');
    if (file.slice) {
      response.setHeader(
        'Content-Range',
        `bytes ${file.slice.start}-${file.slice.end}/${file.size}`,
      );
    }
    return new StreamableFile(file.bytes, {
      type: file.type,
      length: file.bytes.length,
      disposition: 'inline',
    });
  }
}
