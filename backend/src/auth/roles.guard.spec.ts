import { ForbiddenException, UnauthorizedException } from '@nestjs/common';
import type { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { AuthUser } from './auth.service.js';
import { Roles, RolesGuard } from './roles.guard.js';
import type { Role } from './roles.guard.js';

function makeUser(role: Role): AuthUser {
  return {
    id: 1,
    username: 'tester',
    firstName: 'Test',
    lastName: null,
    grade: null,
    role,
    provider: 'CREDENTIALS',
    avatarUrl: null,
  };
}

function makeContext<T extends object>(
  controller: new (...args: unknown[]) => T,
  methodName: keyof T,
  authUser?: AuthUser,
): ExecutionContext {
  const handler = Object.getOwnPropertyDescriptor(
    controller.prototype,
    methodName,
  )?.value as unknown;

  return {
    getHandler: () => handler,
    getClass: () => controller,
    switchToHttp: () => ({
      getRequest: () => ({ authUser }),
    }),
  } as unknown as ExecutionContext;
}

describe('RolesGuard', () => {
  const guard = new RolesGuard(new Reflector());

  it('allows requests when no roles metadata is defined', () => {
    class PublicController {
      handle() {}
    }

    const context = makeContext(PublicController, 'handle');
    expect(guard.canActivate(context)).toBe(true);
  });

  it('allows requests when user has a required role on handler', () => {
    class AdminController {
      @Roles('ADMIN')
      handle() {}
    }

    const context = makeContext(AdminController, 'handle', makeUser('ADMIN'));
    expect(guard.canActivate(context)).toBe(true);
  });

  it('forbids requests when user role does not match', () => {
    class AdminController {
      @Roles('ADMIN')
      handle() {}
    }

    const context = makeContext(AdminController, 'handle', makeUser('DEFAULT'));
    expect(() => guard.canActivate(context)).toThrow(ForbiddenException);
  });

  it('throws UnauthorizedException when authUser is missing', () => {
    class AdminController {
      @Roles('ADMIN')
      handle() {}
    }

    const context = makeContext(AdminController, 'handle');
    expect(() => guard.canActivate(context)).toThrow(UnauthorizedException);
  });

  it('reads roles from controller and lets handler override them', () => {
    @Roles('ADMIN')
    class MixedController {
      adminOnly() {}

      @Roles('DEFAULT', 'ADMIN')
      shared() {}
    }

    const adminContext = makeContext(
      MixedController,
      'adminOnly',
      makeUser('DEFAULT'),
    );
    expect(() => guard.canActivate(adminContext)).toThrow(ForbiddenException);

    const sharedContext = makeContext(
      MixedController,
      'shared',
      makeUser('DEFAULT'),
    );
    expect(guard.canActivate(sharedContext)).toBe(true);
  });
});
