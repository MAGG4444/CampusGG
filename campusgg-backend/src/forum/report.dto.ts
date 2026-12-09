import {
  IsIn,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  ValidateIf,
} from 'class-validator';

export class ReportDto {
  @IsIn(['spam', 'harassment', 'hate', 'inappropriate', 'other'])
  reason!: string;
  @ValidateIf((value: ReportDto) => value.reason === 'other')
  @IsString()
  @Matches(/\S/)
  @MaxLength(1000)
  customReason?: string;
  @IsOptional() @IsString() @MaxLength(2000) details?: string;
}
