import { IsString, IsStrongPassword, Length } from 'class-validator';

export class UpdatePasswordDto {
  @IsString({ message: 'Введите текущий пароль.' })
  @Length(1, 128, { message: 'Пароль содержит не более 128 символов.' })
  currentPassword: string;

  @IsString({ message: 'Пароль должен быть строкой.' })
  @Length(8, 128, { message: 'Пароль длиной от 8 до 128 симв.' })
  @IsStrongPassword(
    {
      minLength: 8,
      minLowercase: 1,
      minUppercase: 1,
      minNumbers: 1,
      minSymbols: 1,
    },
    {
      message:
        'Пароль должен содержать строчную и заглавную буквы, цифру и спецсимвол',
    },
  )
  newPassword: string;
}
