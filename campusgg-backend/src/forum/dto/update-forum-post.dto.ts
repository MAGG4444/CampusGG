import {
  IsString,
  ValidateIf,
  MinLength,
  MaxLength,
  Matches,
} from 'class-validator';
import { ForumPostCompositionDto } from './forum-post-composition.dto';

export class UpdateForumPostDto extends ForumPostCompositionDto {
  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  @MinLength(3)
  @MaxLength(120)
  @Matches(/\S/)
  title?: string;

  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  @MaxLength(50)
  game?: string;
}
