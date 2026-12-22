import {
  BadRequestException,
  UnsupportedMediaTypeException,
} from '@nestjs/common';

export const AVATAR_MAX_BYTES = 5 * 1024 * 1024;
export const AVATAR_FIELD = 'avatar';
export const BANNER_MAX_BYTES = 8 * 1024 * 1024;
export const BANNER_FIELD = 'banner';

export interface UploadedImage {
  buffer: Buffer;
  mimetype: string;
  size: number;
}

const signatures: Array<{ mime: string; test: (b: Buffer) => boolean }> = [
  {
    mime: 'image/jpeg',
    test: (b) => b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  },
  {
    mime: 'image/png',
    test: (b) =>
      b.length > 8 &&
      b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
  },
  {
    mime: 'image/webp',
    test: (b) =>
      b.length > 12 &&
      b.toString('ascii', 0, 4) === 'RIFF' &&
      b.toString('ascii', 8, 12) === 'WEBP',
  },
];

export const AVATAR_MIME_TYPES = signatures.map((s) => s.mime);

function assertUploadedImage(
  file: UploadedImage | undefined,
  field: string,
  maxBytes: number,
  maxLabel: string,
): Buffer {
  if (!file?.buffer?.length) {
    throw new BadRequestException(
      `Прикрепите изображение в поле "${field}".`,
    );
  }
  if (file.size > maxBytes) {
    throw new BadRequestException(`Изображение должно быть не больше ${maxLabel}.`);
  }
  if (!signatures.some((s) => s.test(file.buffer))) {
    throw new UnsupportedMediaTypeException(
      'Поддерживаются только JPEG, PNG и WebP.',
    );
  }
  return file.buffer;
}

export function assertAvatarImage(file: UploadedImage | undefined): Buffer {
  return assertUploadedImage(file, AVATAR_FIELD, AVATAR_MAX_BYTES, '5 МБ');
}

export function assertBannerImage(file: UploadedImage | undefined): Buffer {
  return assertUploadedImage(file, BANNER_FIELD, BANNER_MAX_BYTES, '8 МБ');
}
