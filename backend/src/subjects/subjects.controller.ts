import { Controller, Get, Param, UseGuards } from '@nestjs/common';
import { SessionGuard } from '../auth/session.guard.js';
import { SubjectsService } from './subjects.service.js';

@Controller('subjects')
export class SubjectsController {
    constructor(private readonly subjects: SubjectsService) {}

    @UseGuards(SessionGuard)
    @Get()
    getSubjects() {
        return this.subjects.getSubjects()
    }

    @UseGuards(SessionGuard)
    @Get(':slug/categories')
    getCategories(@Param('slug') slug: string) {
        return this.subjects.getCategories(slug)
    }
}
