import { IsString, Length, Matches } from 'class-validator'
import { USERNAME_MAX, USERNAME_MIN, USERNAME_PATTERN, USERNAME_RULES_MESSAGE } from '../../users/username.js'

export class LoginDto {
    @IsString({ message: 'Неподходящий юзернейм.' })
    @Length(USERNAME_MIN, USERNAME_MAX, { message: 'Неподходящий юзернейм.' })
    @Matches(USERNAME_PATTERN, {
        message: USERNAME_RULES_MESSAGE
    })
    username: string
    
    @IsString({
            message: 'Неподходящий пароль'
        })
    @Length(1,128, {
        message: 'Пароль содержит не более 128 символов'
    })
    password: string
}