import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service.js';
import { PasswordService } from '../auth/password.service.js';
import { CloudinaryService } from '../cloudinary/cloudinary.service.js';
import { normalizeUsername } from './username.js';
import type { Role } from '../auth/roles.guard.js';

function violatesUniqueConstraint(error: unknown, constraint: string): boolean {
  for (let cause = error; cause instanceof Error; cause = cause.cause) {
    if (
      'sqlState' in cause &&
      cause.sqlState === '23505' &&
      'constraint' in cause &&
      cause.constraint === constraint
    )
      return true;
  }
  return false;
}

type ProfileSource = {
  username: string;
  firstName?: string | null;
  lastName?: string | null;
  grade?: number | null;
  avatarUrl?: string | null;
  bannerUrl?: string | null;
  role: Role;
  about?: string | null;
  isPrivate: boolean;
};

function toProfile(user: ProfileSource) {
  return {
    username: user.username,
    firstName: user.firstName ?? null,
    lastName: user.lastName ?? null,
    grade: user.grade ?? null,
    avatarUrl: user.avatarUrl ?? null,
    bannerUrl: user.bannerUrl ?? null,
    role: user.role,
    about: user.about ?? null,
    isPrivate: user.isPrivate,
  };
}

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly passwords: PasswordService,
    private readonly cloudinary: CloudinaryService,
  ) {}

  private get users() {
    return this.prisma.client.orm.public.User;
  }

  async new(
    username: string,
    firstName: string,
    lastName: string,
    password: string,
    grade?: number | null,
  ) {
    const normalized = normalizeUsername(username);
    const existingUser = await this.users.where({ username: normalized }).first();

    if (existingUser) throw new ConflictException('Имя пользователя занято.');

    const hashed = await this.passwords.hash(password);

    try {
      return await this.createWithStats({
        username: normalized,
        firstName,
        lastName,
        grade: grade ?? null,
        password: hashed,
        provider: 'CREDENTIALS',
      });
    } catch (error) {
      if (violatesUniqueConstraint(error, 'User_username_key')) {
        throw new ConflictException('Имя пользователя занято.');
      }
      throw error;
    }
  }

  async findOrCreateOAuth(
    provider: 'GOOGLE' | 'YANDEX',
    subject: string,
    firstName: string,
    lastName: string | null = null,
  ) {
    const identity = { provider, providerSubject: subject };
    const existing = await this.users.where(identity).first();
    if (existing) return existing;

    for (let attempt = 0; attempt < 3; attempt += 1) {
      try {
        return await this.createWithStats({
          ...identity,
          username: `oauth_${randomBytes(7).toString('hex')}`,
          firstName,
          lastName,
        });
      } catch (error) {
        if (
          violatesUniqueConstraint(error, 'User_provider_providerSubject_key')
        ) {
          const createdConcurrently = await this.users.where(identity).first();
          if (createdConcurrently) return createdConcurrently;
        }
        if (!violatesUniqueConstraint(error, 'User_username_key')) throw error;
      }
    }
    throw new Error('Could not assign a unique username');
  }

  findCredentials(username: string) {
    return this.users
      .where({ username: normalizeUsername(username), provider: 'CREDENTIALS' })
      .first();
  }

  private createWithStats(account: {
    username: string;
    firstName: string;
    lastName?: string | null;
    grade?: number | null;
    provider: 'CREDENTIALS' | 'GOOGLE' | 'YANDEX';
    providerSubject?: string;
    password?: string;
  }) {
    return this.users.create({
      ...account,
      stats: (stats) => stats.create({}),
    });
  }

  async remove(username: string) {
    const user = await this.findByName(username);
    await this.users.where({ id: user.id }).delete();
    if (user.avatarPublicId) await this.cloudinary.deleteImage(user.avatarPublicId);
    if (user.bannerPublicId) await this.cloudinary.deleteImage(user.bannerPublicId);
  }

  async findByName(username: string) {
    const user = await this.users
      .where({ username: normalizeUsername(username) })
      .first();

    if (!user) throw new NotFoundException('Пользователь не найден.');

    return user;
  }

  async findById(id: number) {
    const user = await this.users.where({ id }).first();

    if (!user) throw new NotFoundException('Пользователь не найден.');

    return user;
  }

  async getProfile(id: number) {
    return toProfile(await this.findById(id));
  }

  async getPublicProfile(username: string) {
    return toProfile(await this.findByName(username));
  }

  async changeProfile(
    id: number,
    firstName?: string,
    lastName?: string,
    grade?: number,
    about?: string | null,
    isPrivate?: boolean,
  ) {
    const normalizedAbout =
      about === undefined ? undefined : about?.trim() || null;

    const user = await this.users.where({ id }).update({
      firstName,
      lastName,
      grade,
      about: normalizedAbout,
      isPrivate,
    });

    if (!user) throw new NotFoundException('Пользователь не найден.');

    return toProfile(user);
  }

  async changePassword(id: number, password: string) {
    const hashed = await this.passwords.hash(password);
    const user = await this.users.where({ id }).update({ password: hashed });

    if (!user) throw new NotFoundException('Пользователь не найден.');
  }

  /**
   * Порядок важен: загрузка -> запись в БД -> удаление старого файла.
   * Если БД упала — удаляем только что загруженный файл, чтобы не копить сирот.
   */
  async setAvatar(id: number, image: Buffer) {
    const current = await this.findById(id);
    const uploaded = await this.cloudinary.uploadAvatar(id, image);

    let updated: Awaited<ReturnType<UsersService['findById']>> | null;
    try {
      updated = await this.users.where({ id }).update({
        avatarUrl: uploaded.url,
        avatarPublicId: uploaded.publicId,
      });
    } catch (error) {
      await this.cloudinary.deleteImage(uploaded.publicId);
      throw error;
    }

    if (!updated) {
      await this.cloudinary.deleteImage(uploaded.publicId);
      throw new NotFoundException('Пользователь не найден.');
    }

    if (current.avatarPublicId && current.avatarPublicId !== uploaded.publicId) {
      await this.cloudinary.deleteImage(current.avatarPublicId);
    }

    return toProfile(updated);
  }

  async removeAvatar(id: number) {
    const current = await this.findById(id);
    if (!current.avatarPublicId && !current.avatarUrl) return toProfile(current);

    const updated = await this.users.where({ id }).update({
      avatarUrl: null,
      avatarPublicId: null,
    });
    if (!updated) throw new NotFoundException('Пользователь не найден.');

    if (current.avatarPublicId) {
      await this.cloudinary.deleteImage(current.avatarPublicId);
    }

    return toProfile(updated);
  }

  /**
   * Порядок аналогичен setAvatar: загрузка -> запись в БД -> удаление старой шапки.
   */
  async setBanner(id: number, image: Buffer) {
    const current = await this.findById(id);
    const uploaded = await this.cloudinary.uploadBanner(id, image);

    let updated: Awaited<ReturnType<UsersService['findById']>> | null;
    try {
      updated = await this.users.where({ id }).update({
        bannerUrl: uploaded.url,
        bannerPublicId: uploaded.publicId,
      });
    } catch (error) {
      await this.cloudinary.deleteImage(uploaded.publicId);
      throw error;
    }

    if (!updated) {
      await this.cloudinary.deleteImage(uploaded.publicId);
      throw new NotFoundException('Пользователь не найден.');
    }

    if (current.bannerPublicId && current.bannerPublicId !== uploaded.publicId) {
      await this.cloudinary.deleteImage(current.bannerPublicId);
    }

    return toProfile(updated);
  }

  async removeBanner(id: number) {
    const current = await this.findById(id);
    if (!current.bannerPublicId && !current.bannerUrl) return toProfile(current);

    const updated = await this.users.where({ id }).update({
      bannerUrl: null,
      bannerPublicId: null,
    });
    if (!updated) throw new NotFoundException('Пользователь не найден.');

    if (current.bannerPublicId) {
      await this.cloudinary.deleteImage(current.bannerPublicId);
    }

    return toProfile(updated);
  }
}
