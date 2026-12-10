import { IsJWT, MaxLength } from 'class-validator';

export class RenewSessionDto {
  @IsJWT()
  @MaxLength(2048)
  renewal_token: string;
}
