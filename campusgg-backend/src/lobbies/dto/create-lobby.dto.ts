import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsObject,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';

import { LobbyVisibility } from '../lobby.entity';
import { SwitchLobbyDto } from './switch-lobby.dto';

export class CreateLobbyDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(60)
  lobbyName!: string;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  subtitle?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  details?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @IsOptional()
  @IsString()
  @MaxLength(50)
  game?: string;

  @IsOptional()
  @IsString()
  @MaxLength(30)
  skillLevel?: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @ArrayUnique((role: unknown) =>
    typeof role === 'string' ? role.toLowerCase() : role,
  )
  @IsString({ each: true })
  @MaxLength(40, { each: true })
  neededRoles?: string[];

  @IsOptional()
  @IsInt()
  @Min(1)
  participantLimit?: number;

  @IsOptional()
  @IsEnum(LobbyVisibility)
  visibility?: LobbyVisibility;
}

export class PublishLobbyDto extends CreateLobbyDto {
  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => SwitchLobbyDto)
  confirmation?: SwitchLobbyDto;
}
