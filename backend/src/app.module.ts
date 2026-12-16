import { Module } from '@nestjs/common';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { AuthModule } from './auth/auth.module.js';
import { UsersModule } from './users/users.module.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { CloudinaryModule } from './cloudinary/cloudinary.module.js';
import { GamesModule } from './games/games.module.js';
import { SubjectsModule } from './subjects/subjects.module.js';
import { SocketModule } from './socket/socket.module.js';
import { AdminModule } from './admin/admin.module.js';
import { ExercisesModule } from './exercises/exercises.module.js';

@Module({
  imports: [AuthModule, UsersModule, PrismaModule, CloudinaryModule, GamesModule, SubjectsModule, SocketModule, AdminModule, ExercisesModule],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
