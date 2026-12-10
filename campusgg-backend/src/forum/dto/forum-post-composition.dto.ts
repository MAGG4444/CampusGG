import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsIn,
  IsObject,
  IsOptional,
  IsString,
  IsUrl,
  IsUUID,
  Length,
  Matches,
  MaxLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';

export type ForumContentFormat = 'plain' | 'markdown';
export const MAX_POST_ATTACHMENTS = 4;

export class ForumMediaReferenceDto {
  @IsUUID('4')
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.toLowerCase() : value,
  )
  id!: string;

  @IsIn(['image', 'video'])
  kind!: 'image' | 'video';

  @ValidateIf((_, value) => value !== undefined)
  @IsIn(['body'])
  placement?: 'body';
}

export class ForumPostCompositionDto {
  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  @MaxLength(10000)
  content?: string;

  @ValidateIf((_, value) => value !== undefined)
  @IsIn(['plain', 'markdown'])
  contentFormat?: ForumContentFormat;

  @ValidateIf((_, value) => value !== undefined)
  @IsArray()
  @ArrayMaxSize(5)
  @Transform(({ value }: { value: unknown }) =>
    Array.isArray(value)
      ? value.map((tag: unknown) =>
          typeof tag === 'string' ? tag.trim() : tag,
        )
      : value,
  )
  @ArrayUnique((tag: unknown) =>
    typeof tag === 'string' ? tag.toLowerCase() : tag,
  )
  @IsString({ each: true })
  @Length(1, 24, { each: true })
  @Matches(/^[^\p{Cc}]+$/u, { each: true })
  tags?: string[];

  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() || null : value,
  )
  @MaxLength(2048)
  @IsUrl({
    protocols: ['http', 'https'],
    require_protocol: true,
    require_tld: false,
    disallow_auth: true,
  })
  linkUrl?: string | null;

  @ValidateIf((_, value) => value !== undefined)
  @IsArray()
  @ArrayMaxSize(MAX_POST_ATTACHMENTS)
  @ArrayUnique((item: ForumMediaReferenceDto | null) => item?.id)
  @IsObject({ each: true })
  @ValidateNested({ each: true })
  @Type(() => ForumMediaReferenceDto)
  media?: ForumMediaReferenceDto[];
}
