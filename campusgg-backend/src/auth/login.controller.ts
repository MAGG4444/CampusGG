import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Post,
  UsePipes,
  ValidationPipe,
} from '@nestjs/common';

import { LoginDto } from './dto/login.dto';
import { RenewSessionDto } from './dto/renew-session.dto';
import { LoginService } from './login.service';

@Controller('api/auth')
export class LoginController {
  constructor(private readonly loginService: LoginService) {}

  @Post('login')
  @HttpCode(HttpStatus.OK)
  @UsePipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
    }),
  )
  async login(@Body() loginDto: LoginDto) {
    return this.loginService.login(loginDto);
  }

  @Post('renew')
  @HttpCode(HttpStatus.OK)
  renew(@Body() body: RenewSessionDto) {
    return this.loginService.renew(body.renewal_token);
  }
}
