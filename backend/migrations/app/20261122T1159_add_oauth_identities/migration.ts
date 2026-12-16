#!/usr/bin/env -S node
import type { Contract as Start } from '../../snapshots/3118366601c6d48c8808de07c9c43643a95e56893b349eba759f3b8141163838/contract';
import startContract from '../../snapshots/3118366601c6d48c8808de07c9c43643a95e56893b349eba759f3b8141163838/contract.json' with { type: 'json' };
import type { Contract as End } from '../../snapshots/fd7927ee80ad8a5ced73ce423876f2fd84b58d85380a88eb9af94a7546f80f4f/contract';
import endContract from '../../snapshots/fd7927ee80ad8a5ced73ce423876f2fd84b58d85380a88eb9af94a7546f80f4f/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, col } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      ...this.renameColumn({
        schema: 'public',
        table: 'Attempt',
        column: 'AnswerTime',
        to: 'answerTime',
      }),
      this.addColumn({
        schema: 'public',
        table: 'User',
        column: col('providerSubject', 'text', { codecRef: { codecId: 'pg/text@1' } }),
      }),
      this.dropNotNull({ schema: 'public', table: 'User', column: 'password' }),
      this.addUnique({
        schema: 'public',
        table: 'User',
        constraint: 'User_provider_providerSubject_key',
        columns: ['provider', 'providerSubject'],
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
