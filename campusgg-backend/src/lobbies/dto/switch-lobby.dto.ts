import { IsIn, IsUUID } from 'class-validator';

export class SwitchLobbyDto {
  @IsUUID()
  currentLobbyId!: string;

  @IsIn(['leave', 'transfer', 'close'])
  consequence!: 'leave' | 'transfer' | 'close';
}
