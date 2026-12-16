import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { UsersService } from '../users/users.service.js';
import type { LoginDto } from './dto/login.dto.js';
import type { RegisterDto } from './dto/register.dto.js';
import type { OAuthIdentity } from './oauth.service.js';
import { PasswordService } from './password.service.js';
import { DUMMY_PASSWORD_HASH } from './constants.js';

type User = Awaited<ReturnType<UsersService['findById']>>;
export type AuthUser = Pick<
  User,
  | 'id'
  | 'username'
  | 'firstName'
  | 'lastName'
  | 'grade'
  | 'role'
  | 'provider'
  | 'avatarUrl'
>;

function publicUser({
  id,
  username,
  firstName,
  lastName,
  grade,
  role,
  provider,
  avatarUrl,
}: User): AuthUser {
  return {
    id,
    username,
    firstName: firstName ?? null,
    lastName: lastName ?? null,
    grade: grade ?? null,
    role,
    provider,
    avatarUrl: avatarUrl ?? null,
  };
}

@Injectable()
export class AuthService {
  constructor(
    private readonly users: UsersService,
    private readonly passwords: PasswordService,
  ) {}

  async register(dto: RegisterDto) {
    return publicUser(
      await this.users.new(
        dto.username,
        dto.firstName,
        dto.lastName,
        dto.password,
        dto.grade ?? null,
      ),
    );
  }

  async login(dto: LoginDto) {
    const user = await this.users.findCredentials(dto.username);
    const verified = await this.passwords.verify(
      dto.password,
      user?.password ?? DUMMY_PASSWORD_HASH,
    );
    if (!user?.password || !verified) {
      throw new UnauthorizedException('Неверный логин или пароль.');
    }
    return publicUser(user);
  }

  async loginWithOAuth(identity: OAuthIdentity) {
    const { provider, subject, firstName, lastName } = identity;
    return publicUser(
      await this.users.findOrCreateOAuth(
        provider,
        subject,
        firstName,
        lastName,
      ),
    );
  }

  async currentUser(id: number) {
    try {
      return publicUser(await this.users.findById(id));
    } catch (error) {
      if (error instanceof NotFoundException)
        throw new UnauthorizedException('Сессия недействительна.');
      throw error;
    }
  }

  async changePassword(
    id: number,
    currentPassword: string,
    newPassword: string
  ) {
    const user = await this.users.findById(id);
    const validated = await this.passwords.verify(
      currentPassword,
      user.password ?? DUMMY_PASSWORD_HASH,
    );
    if (!user.password || !validated) {
      // 403, а не 401: сессия валидна, неверен только текущий пароль —
      // фронт не должен разлогинивать пользователя.
      throw new ForbiddenException('Неверный текущий пароль.');
    }
    if (currentPassword === newPassword) {
      throw new BadRequestException('Новый пароль совпадает с текущим.');
    }

    await this.users.changePassword(id, newPassword);
  }
}
