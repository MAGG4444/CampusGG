import { JwtService } from '@nestjs/jwt';
import { UnauthorizedException } from '@nestjs/common';
import { Repository } from 'typeorm';
import { User } from '../users/user.entity';
import { LoginService } from './login.service';

jest.mock('@nestjs/jwt', () => ({ JwtService: class {} }));

describe('session renewal', () => {
  const jwt = { verifyAsync: jest.fn(), signAsync: jest.fn() };
  const findOne = jest.fn();
  const service = new LoginService(
    { findOne } as unknown as Repository<User>,
    jwt as unknown as JwtService,
  );
  beforeEach(() => {
    jest.resetAllMocks();
  });

  it('rejects ordinary access tokens and expired or invalid renewal credentials before querying accounts', async () => {
    jwt.verifyAsync
      .mockResolvedValueOnce({ sub: 'student', exp: 100 })
      .mockRejectedValueOnce(new Error('Token expired'))
      .mockRejectedValueOnce(new Error('Invalid signature'));
    for (const invalid of ['access-token', 'expired-token', 'invalid-token']) {
      await expect(service.renew(invalid)).rejects.toThrow(
        UnauthorizedException,
      );
    }
    expect(findOne).not.toHaveBeenCalled();
  });

  it('requires a current verified account and keeps renewal separate from API authorization', async () => {
    const grant = { userId: 'student', purpose: 'session-renewal' };
    jwt.verifyAsync.mockResolvedValue({ ...grant, exp: 100 });
    jwt.signAsync
      .mockResolvedValueOnce('access')
      .mockResolvedValueOnce('renew');
    findOne
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ id: 'student' });
    await expect(service.renew('credential')).rejects.toThrow(
      UnauthorizedException,
    );
    expect(findOne).toHaveBeenCalledWith({
      where: { id: 'student', eduVerified: true },
      select: { id: true },
    });
    await expect(service.renew('credential')).resolves.toEqual({
      access_token: 'access',
      renewal_token: 'renew',
    });
    expect(jwt.signAsync.mock.calls).toEqual([[{ sub: 'student' }], [grant]]);
  });
});
