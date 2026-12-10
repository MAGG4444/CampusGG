import { ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { OptionalJwtAuthGuard } from './optional-jwt-auth.guard';
import type { AuthenticatedRequest } from './jwt-auth.guard';
import type { Repository } from 'typeorm';
import type { User } from '../users/user.entity';

jest.mock('@nestjs/jwt', () => ({ JwtService: class {} }));

describe('OptionalJwtAuthGuard', () => {
  it('allows guests and identifies valid tokens while rejecting invalid tokens', async () => {
    const id = '5a5949ab-7ffe-4df8-8731-b6e13e910957';
    const verifyAsync = jest.fn().mockResolvedValue({ sub: id });
    const existsBy = jest.fn().mockResolvedValue(true);
    const guard = new OptionalJwtAuthGuard(
      {
        verifyAsync,
      } as unknown as JwtService,
      { existsBy } as unknown as Repository<User>,
    );
    const request = { headers: {} } as AuthenticatedRequest;
    const context = {
      switchToHttp: () => ({ getRequest: () => request }),
    } as unknown as ExecutionContext;
    expect(await guard.canActivate(context)).toBe(true);
    expect(request.user).toBeUndefined();
    expect(existsBy).not.toHaveBeenCalled();
    request.headers.authorization = 'Bearer valid';
    expect(await guard.canActivate(context)).toBe(true);
    expect(request.user?.id).toBe(id);
    existsBy.mockResolvedValue(false);
    await expect(guard.canActivate(context)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
    verifyAsync.mockRejectedValue(new Error('invalid'));
    await expect(guard.canActivate(context)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });
});
