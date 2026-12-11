import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { InjectRepository } from '@nestjs/typeorm';
import { type FindOptionsSelect, QueryFailedError, Repository } from 'typeorm';

import { User } from './user.entity';
import { randomUUID } from 'node:crypto';
import { encodeAvatarPng } from './profile-picture';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { deleteAccount } from './delete-account';
import {
  canonicalRole,
  findGameDefinition,
  gameMatchKeys,
} from '../common/games.config';
import { MAX_RECOMMENDATION_CANDIDATES } from '../recommendations/recommendation.config';

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User)
    private readonly usersRepository: Repository<User>,
  ) {}

  async create({ email, username, displayName }: CreateUserDto): Promise<User> {
    const user = this.usersRepository.create({ email, username, displayName });
    return this.usersRepository.save(user);
  }

  async findAll(): Promise<User[]> {
    return this.usersRepository.find();
  }

  async deleteAccount(id: string, password: string): Promise<void> {
    const remove = () =>
      this.usersRepository.manager.transaction((manager) =>
        deleteAccount(manager, id, password),
      );
    try {
      await remove();
    } catch (error) {
      // Two departing members can contend for the same lobby during host succession.
      if (
        !(error instanceof QueryFailedError) ||
        !('code' in error) ||
        error.code !== '40P01'
      ) {
        throw error;
      }
      await remove();
    }
  }

  findPrivateProfile(id: string): Promise<User> {
    return this.findOne(id, {
      id: true,
      username: true,
      displayName: true,
      bio: true,
      profilePictureVersion: true,
      gamingProfiles: true,
      email: true,
      isAdmin: true,
    });
  }

  async findOne(id: string, select?: FindOptionsSelect<User>): Promise<User> {
    const user = await this.usersRepository.findOne({
      where: { id },
      select,
    });

    if (!user) {
      throw new NotFoundException(`User ${id} not found`);
    }

    return user;
  }

  async getProfilePicture(id: string): Promise<Buffer> {
    const user = await this.usersRepository
      .createQueryBuilder('user')
      .select('user.id')
      .addSelect('user.profilePicture')
      .where('user.id = :id AND user.eduVerified = true', { id })
      .getOne();
    if (!user?.profilePicture)
      throw new NotFoundException('Profile picture not found.');
    return user.profilePicture;
  }

  async updateProfile(id: string, dto: UpdateProfileDto): Promise<User> {
    await this.findOne(id);
    const changes: Partial<User> = {};
    if (dto.avatarPixels !== undefined) {
      changes.profilePicture =
        dto.avatarPixels === null ? null : encodeAvatarPng(dto.avatarPixels);
      changes.profilePictureVersion =
        dto.avatarPixels === null ? null : randomUUID();
    }

    if (dto.displayName !== undefined) changes.displayName = dto.displayName;
    if (dto.bio !== undefined) changes.bio = dto.bio.trim();
    if (dto.gamingProfiles !== undefined) {
      changes.gamingProfiles = dto.gamingProfiles.map((profile) => {
        const game = findGameDefinition(profile.game);
        const preferredRoles = profile.preferredRoles.map((role) => {
          const canonical = canonicalRole(profile.game, role);
          if (!canonical) {
            throw new BadRequestException(
              `Invalid preferred role for ${profile.game}: ${role}`,
            );
          }
          return canonical;
        });
        return {
          game: game?.name ?? profile.game,
          preferredRoles,
          experienceLevel: profile.experienceLevel,
        };
      });
    }

    if (Object.keys(changes).length > 0) {
      const result = await this.usersRepository.update(id, changes);
      if (!result.affected) throw new NotFoundException('User not found');
    }

    return this.findPrivateProfile(id);
  }

  /**
   * Public-profile fields for Suggested Users. The caller must not serialize
   * `email`; it exists here only to derive a campus domain.
   */
  async findRecommendationCandidates(
    viewerId: string,
    game?: string,
  ): Promise<User[]> {
    const gameKeys = gameMatchKeys(game);
    if (game && gameKeys.length === 0) return [];

    const query = this.usersRepository
      .createQueryBuilder('user')
      .select([
        'user.id',
        'user.username',
        'user.displayName',
        'user.bio',
        'user.profilePictureVersion',
        'user.email',
        'user.eduVerified',
        'user.gamingProfiles',
        'user.createdAt',
        'user.updatedAt',
      ])
      .where('user.eduVerified = :eduVerified', { eduVerified: true })
      .andWhere('user.id != :viewerId', { viewerId })
      .orderBy('user.createdAt', 'DESC')
      .take(MAX_RECOMMENDATION_CANDIDATES);

    if (gameKeys.length > 0) {
      query.andWhere(
        `EXISTS (
          SELECT 1
          FROM jsonb_array_elements(user.gaming_profiles) AS profile
          WHERE LOWER(profile->>'game') IN (:...gameKeys)
        )`,
        { gameKeys },
      );
    } else {
      query.andWhere('jsonb_array_length(user.gaming_profiles) > 0');
    }

    return query.getMany();
  }
}
