import {
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Length,
  Matches,
  MaxLength,
  ValidateIf,
} from 'class-validator'

export class UpdateDto {
    @IsOptional()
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

    @IsOptional()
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

    @IsOptional()
    @ValidateIf((_, value) => value !== null)
    @IsString({
        message: 'Описание «О себе» должно быть строкой.'
    })
    @MaxLength(200, {
        message: 'Описание «О себе» должно быть не длиннее 200 символов.'
    })
    about?: string | null

    @IsOptional()
    @IsBoolean({
        message: 'Поле приватности должно быть булевым значением.'
    })
    isPrivate?: boolean
}
