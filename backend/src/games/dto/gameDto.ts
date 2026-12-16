import { IsInt, Max, Min } from "class-validator";

export class GameDto {
    @IsInt({message: 'Количество игроков должно быть числом!'})
    @Min(2, { message: 'Минимум 2 игрока!' })
    @Max(35, { message: 'Максимум 35 игроков!' })
    maxPlayers: number

    @IsInt({message: 'Количество вопросов - это число от 5 до 30.'})
    @Min(5, {message: 'Минимум - 5 вопросов'})
    @Max(30, {message: 'Максимум - 30 вопросов'})
    questionsCount: number
}