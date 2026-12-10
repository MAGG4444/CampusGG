import {
  ExecutionContext,
  ForbiddenException,
  UnauthorizedException,
} from '@nestjs/common';
import { Repository } from 'typeorm';
import { User } from '../users/user.entity';
import { AdminGuard } from './admin.guard';

describe('AdminGuard', () => {
  const existsBy = jest.fn();
  const guard = new AdminGuard({ existsBy } as unknown as Repository<User>);
  function requestFor(id?: string): ExecutionContext {
    return {
      switchToHttp: () => ({ getRequest: () => ({ user: id && { id } }) }),
    } as ExecutionContext;
  }

  it('requires an authenticated request', async () => {
    await expect(guard.canActivate(requestFor())).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
    expect(existsBy).not.toHaveBeenCalled();
  });

  it('checks current administrator access even for the same session', async () => {
    const context = requestFor('verified-user');
    existsBy.mockResolvedValueOnce(true).mockResolvedValueOnce(false);
    await expect(guard.canActivate(context)).resolves.toBe(true);
    await expect(guard.canActivate(context)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    expect(existsBy).toHaveBeenCalledTimes(2);
    expect(existsBy).toHaveBeenCalledWith({
      id: 'verified-user',
      eduVerified: true,
      isAdmin: true,
    });
  });
});
