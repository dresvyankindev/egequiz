import { Injectable } from '@nestjs/common';
import * as argon2 from 'argon2'

@Injectable()
export class PasswordService {
    private readonly hashOptions: argon2.HashOptions & { raw?: false } = {
        type: argon2.argon2id,
        memoryCost: 65536,
        timeCost: 3,
        parallelism: 1,
    }

    async hash(password: string): Promise<string> {
        return argon2.hash(password, this.hashOptions)
    }

    async verify(password: string, hash: string) {
        return argon2.verify(hash, password)
    }
}
