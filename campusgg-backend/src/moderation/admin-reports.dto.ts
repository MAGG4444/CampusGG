import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayNotEmpty,
  IsArray,
  IsEnum,
  IsIn,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';

export enum ReportType {
  User = 'user',
  Post = 'post',
  Reply = 'reply',
}

export class ModerationNoticeKey {
  @IsUUID()
  id!: string;

  @IsEnum(ReportType)
  type!: ReportType;

  @IsOptional()
  @IsIn([1, 2])
  version?: number;
}

export class SubmitAppealDto {
  @IsString()
  @Matches(/\S/)
  @MaxLength(2000)
  reason!: string;
}

export class ListAppealsDto {
  @IsIn(['pending', 'reviewed'])
  status: 'pending' | 'reviewed' = 'pending';

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(2147483647)
  page = 1;
}

export class ReviewAppealDto {
  @IsIn(['upheld', 'overturned'])
  status!: 'upheld' | 'overturned';

  @IsString()
  @Matches(/\S/)
  @MaxLength(2000)
  response!: string;
}

export class MarkModerationNoticesReadDto {
  @IsArray()
  @ArrayNotEmpty()
  @ArrayMaxSize(100)
  @IsObject({ each: true })
  @ValidateNested({ each: true })
  @Type(() => ModerationNoticeKey)
  notices!: ModerationNoticeKey[];
}

export class ListReportsDto {
  @IsIn(['pending', 'resolved', 'dismissed'])
  status: 'pending' | 'resolved' | 'dismissed' = 'pending';

  @IsOptional()
  @IsEnum(ReportType)
  type?: ReportType;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(2147483647)
  page = 1;
}

export class ReviewReportDto {
  @IsIn(['warn', 'remove', 'dismiss'])
  action!: 'warn' | 'remove' | 'dismiss';

  @IsString()
  @Matches(/\S/)
  @MaxLength(2000)
  note!: string;

  @ValidateIf(
    (decision: ReviewReportDto) =>
      decision.action !== 'dismiss' || decision.message !== undefined,
  )
  @IsString()
  @Matches(/\S/)
  @MaxLength(2000)
  message?: string;
}
