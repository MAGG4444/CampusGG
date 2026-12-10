import {
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import * as bcrypt from 'bcryptjs';
import { Repository } from 'typeorm';

import { User } from '../users/user.entity';
import { LoginDto } from './dto/login.dto';

export interface SessionTokens {
  access_token: string;
  renewal_token: string;
}

@Injectable()
export class LoginService {
  constructor(
    @InjectRepository(User)
    private readonly usersRepository: Repository<User>,
    private readonly jwtService: JwtService,
  ) {}

  async login(loginDto: LoginDto): Promise<SessionTokens> {
    // Normalize the email address
    const email = loginDto.email.trim().toLowerCase();

    // Explicitly retrieve the password hash.
    // The User entity excludes passwords by default.
    const user = await this.usersRepository.findOne({
      where: { email },
      select: {
        id: true,
        email: true,
        password: true,
        eduVerified: true,
      },
    });

    // Do not reveal whether an email exists.
    if (!user?.password) {
      throw new UnauthorizedException('Invalid credentials');
    }

    // Compare the supplied password with the stored hash.
    const passwordMatches = await bcrypt.compare(
      loginDto.password,
      user.password,
    );

    if (!passwordMatches) {
      throw new UnauthorizedException('Invalid credentials');
    }

    // CampusGG requires verified university accounts.
    if (!user.eduVerified) {
      throw new ForbiddenException(
        'Please verify your .edu email before logging in',
      );
    }

    return this.issueTokens(user.id);
  }

  async renew(credential: string): Promise<SessionTokens> {
    let claims: Record<string, unknown>;
    try {
      claims = await this.jwtService.verifyAsync(credential);
    } catch {
      throw new UnauthorizedException('Invalid or expired session');
    }
    if (
      claims.purpose !== 'session-renewal' ||
      typeof claims.userId !== 'string' ||
      typeof claims.exp !== 'number'
    ) {
      throw new UnauthorizedException('Invalid session credential');
    }
    const user = await this.usersRepository.findOne({
      where: { id: claims.userId, eduVerified: true },
      select: { id: true },
    });
    if (!user)
      throw new UnauthorizedException('Account is no longer available');
    return this.issueTokens(user.id);
  }

  private async issueTokens(userId: string): Promise<SessionTokens> {
    // Ordinary API guards require sub. The renewal credential cannot authorize API requests.
    const [access_token, renewal_token] = await Promise.all([
      this.jwtService.signAsync({ sub: userId }),
      this.jwtService.signAsync({ purpose: 'session-renewal', userId }),
    ]);
    return { access_token, renewal_token };
  }
}
