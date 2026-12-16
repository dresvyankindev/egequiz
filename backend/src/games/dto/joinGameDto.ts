import { IsString, Length, Matches } from 'class-validator';

export class JoinGameDto {
  @Matches(/^[АБВГДЕЖЗИКЛМНОПРСТУФХЦЧШЩЭЮЯ]{6}$/iu, {
    message: 'Код должен состоять из 6 русских букв (без Ё, Й, Ъ, Ы, Ь).',
  })
  @IsString({ message: 'Код должен быть строкой.' })
  @Length(6, 6, {
    message: 'Длина кода - 6 символов.',
  })
  code: string;
}
