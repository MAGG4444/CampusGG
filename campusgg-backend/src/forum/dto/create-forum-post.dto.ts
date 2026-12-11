import { IsString, IsOptional, MinLength, MaxLength } from 'class-validator';
import { ForumPostCompositionDto } from './forum-post-composition.dto';

export class CreateForumPostDto extends ForumPostCompositionDto {
  @IsString()
  @MinLength(3)
  @MaxLength(120)
  title!: string;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  game?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  channelSlug?: string;
}
