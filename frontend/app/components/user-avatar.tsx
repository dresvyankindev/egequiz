'use client';

import { cn } from '@/app/lib/utils/cn';
import { getInitials } from '@/app/lib/utils/getInitials';

export interface UserAvatarProps {
  avatarUrl?: string | null;
  firstName?: string | null;
  lastName?: string | null;
  username: string;
  alt?: string;
  sizePx?: number;
  className?: string;
  fallbackClassName?: string;
}

export function UserAvatar({
  avatarUrl,
  firstName,
  lastName,
  username,
  alt,
  sizePx,
  className,
  fallbackClassName,
}: UserAvatarProps) {
  const resolvedAlt = alt ?? (firstName || username);

  return (
    <span
      className={cn(
        'rounded-full bg-bg-raised overflow-hidden flex items-center justify-center shrink-0',
        className,
      )}
    >
      {avatarUrl ? (
        <img
          src={avatarUrl}
          alt={resolvedAlt}
          width={sizePx}
          height={sizePx}
          className="size-full object-cover rounded-full"
        />
      ) : (
        <span
          className={cn(
            'font-title font-semibold text-fg select-none',
            fallbackClassName,
          )}
        >
          {getInitials(firstName ?? null, lastName ?? null, username)}
        </span>
      )}
    </span>
  );
}
