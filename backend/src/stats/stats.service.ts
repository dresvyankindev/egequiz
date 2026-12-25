import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';

export interface OverviewStats {
  exercisesCount: number;
  usersCount: number;
  gamesCount: number;
  updatedAt: number;
}

const CACHE_TTL_MS = 5 * 60_000;

@Injectable()
export class StatsService {
  private cache: OverviewStats | null = null;
  private cacheExpiresAt = 0;
  private inflight: Promise<OverviewStats> | null = null;

  constructor(private readonly prisma: PrismaService) {}

  async getOverview(): Promise<OverviewStats> {
    const now = Date.now();
    if (this.cache && now < this.cacheExpiresAt) {
      return this.cache;
    }

    if (this.inflight) return this.inflight;

    this.inflight = this.fetchOverview()
      .then((data) => {
        this.cache = data;
        this.cacheExpiresAt = Date.now() + CACHE_TTL_MS;
        return data;
      })
      .finally(() => {
        this.inflight = null;
      });

    return this.inflight;
  }

  private async fetchOverview(): Promise<OverviewStats> {
    const [exercises, users, games] = await Promise.all([
      this.prisma.client.orm.public.Exercise
        .where((e) => e.isActive.eq(true))
        .select('id')
        .all(),
      this.prisma.client.orm.public.User.select('id').all(),
      this.prisma.client.orm.public.Game
        .where((g) => g.status.eq('FINISHED'))
        .select('id')
        .all(),
    ]);

    return {
      exercisesCount: exercises.length,
      usersCount: users.length,
      gamesCount: games.length,
      updatedAt: Date.now(),
    };
  }
}