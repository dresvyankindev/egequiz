import { IsIn, IsInt, IsOptional, IsString, IsStrongPassword, Length, Matches } from 'class-validator'
import { USERNAME_MAX, USERNAME_MIN, USERNAME_PATTERN, USERNAME_RULES_MESSAGE } from '../../users/username.js'

export class RegisterDto {
    @IsString({
        message: 'Имя пользователя должно быть строкой.'
    })
    @Length(USERNAME_MIN, USERNAME_MAX, {
        message: 'Длина юзернейма от 4 до 16 симв.'
    })
    @Matches(USERNAME_PATTERN, {
        message: USERNAME_RULES_MESSAGE
    })
    username: string

    @IsString({
        message: 'Имя должно быть строкой.'
    })
    @Length(2, 32, {
        message: 'Длина имени от 2 до 32 симв.'
    })
    @Matches(/^(?:[a-zA-Z-]|(?=\p{Script=Cyrillic})\p{Letter})+$/u, {
        message: 'Используйте только буквы (кириллица или латиница) и дефис.'
    })
    firstName: string

    @IsString({
        message: 'Фамилия должна быть строкой.'
    })
    @Length(2, 32, {
        message: 'Длина фамилии от 2 до 32 симв.'
    })
    @Matches(/^(?:[a-zA-Z-]|(?=\p{Script=Cyrillic})\p{Letter})+$/u, {
        message: 'Используйте только буквы (кириллица или латиница) и дефис.'
    })
    lastName: string

    @IsOptional()
    @IsInt({
        message: 'Класс должен быть числом.'
    })
    @IsIn([9, 10, 11], {
        message: 'Выберите 9, 10 или 11 класс.'
    })
    grade?: number

    @IsString({
        message: 'Пароль должен быть строкой.'
    })
    @Length(8,128, {
        message: 'Пароль длиной от 8 до 128 симв.'
    })
    @IsStrongPassword({
        minLength: 8,
        minLowercase: 1,
        minUppercase: 1,
        minNumbers: 1,
        minSymbols: 1
    }, {
        message: 'Пароль должен содержать строчную и заглавную буквы, цифру и спецсимвол'
    })
    password: string
}
