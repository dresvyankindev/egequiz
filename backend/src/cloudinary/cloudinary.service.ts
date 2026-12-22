import {
  BadRequestException,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { extname } from 'node:path';
import { v2 as cloudinary, type UploadApiResponse } from 'cloudinary';

const AVATAR_FOLDER = 'quiz/avatars';
const BANNER_FOLDER = 'quiz/banners';
const EXERCISE_IMAGE_FOLDER = 'quiz/exercises/images';
const EXERCISE_ATTACHMENT_FOLDER = 'quiz/exercises/attachments';
const AVATAR_SIZE = 400;
const BANNER_WIDTH = 1600;
const BANNER_HEIGHT = 400;
const EXERCISE_IMAGE_MAX_WIDTH = 1600;
const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024;

const ALLOWED_ATTACHMENT_MIMES: Record<string, string> = {
  '.txt': 'text/plain; charset=utf-8',
  '.csv': 'text/csv; charset=utf-8',
  '.tsv': 'text/tab-separated-values; charset=utf-8',
  '.xlsx':
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  '.xls': 'application/vnd.ms-excel',
  '.ods': 'application/vnd.oasis.opendocument.spreadsheet',
  '.docx':
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.doc': 'application/msword',
  '.odt': 'application/vnd.oasis.opendocument.text',
  '.rtf': 'application/rtf',
  '.pdf': 'application/pdf',
  '.zip': 'application/zip',
};

export interface StoredImage {
  publicId: string;
  url: string;
}

export interface StoredAttachment {
  publicId: string;
  url: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
}

function required(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`${name} is required`);
  return value;
}

function sanitizePublicIdPart(value: string): string {
  return value
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 80);
}

function formatCloudinaryError(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (error && typeof error === 'object') {
    const { message, http_code, name } = error as {
      message?: unknown;
      http_code?: unknown;
      name?: unknown;
    };
    if (typeof message === 'string' && message.trim()) {
      const code = http_code !== undefined ? ` (http_code=${http_code})` : '';
      return `${typeof name === 'string' ? `${name}: ` : ''}${message}${code}`;
    }
    try {
      return JSON.stringify(error);
    } catch {
      return String(error);
    }
  }
  return String(error);
}

@Injectable()
export class CloudinaryService {
  private readonly logger = new Logger(CloudinaryService.name);

  constructor() {
    cloudinary.config({
      cloud_name: required('CLOUDINARY_CLOUD_NAME'),
      api_key: required('CLOUDINARY_API_KEY'),
      api_secret: required('CLOUDINARY_API_SECRET'),
      secure: true,
    });
  }

  async uploadAvatar(userId: number, buffer: Buffer): Promise<StoredImage> {
    let result: UploadApiResponse;
    try {
      result = await new Promise<UploadApiResponse>((resolve, reject) => {
        const stream = cloudinary.uploader.upload_stream(
          {
            folder: AVATAR_FOLDER,
            public_id: `user_${userId}_${randomUUID()}`,
            resource_type: 'image',
            allowed_formats: ['jpg', 'jpeg', 'png', 'webp'],
            overwrite: false,
            timeout: 60_000,
            transformation: [
              {
                width: AVATAR_SIZE,
                height: AVATAR_SIZE,
                crop: 'fill',
                gravity: 'face',
              },
            ],
          },
          (error, response) => {
            if (error || !response)
              return reject(error ?? new Error('Empty Cloudinary response'));
            resolve(response);
          },
        );
        stream.end(buffer);
      });
    } catch (error) {
      this.logger.error(
        `Avatar upload failed: ${formatCloudinaryError(error)}`,
      );
      throw new ServiceUnavailableException(
        'Не удалось загрузить изображение. Попробуйте позже.',
      );
    }

    return {
      publicId: result.public_id,
      url: this.deliveryUrl(result.public_id, result.version),
    };
  }

  async uploadBanner(userId: number, buffer: Buffer): Promise<StoredImage> {
    let result: UploadApiResponse;
    try {
      result = await new Promise<UploadApiResponse>((resolve, reject) => {
        const stream = cloudinary.uploader.upload_stream(
          {
            folder: BANNER_FOLDER,
            public_id: `user_${userId}_${randomUUID()}`,
            resource_type: 'image',
            allowed_formats: ['jpg', 'jpeg', 'png', 'webp'],
            overwrite: false,
            timeout: 60_000,
            transformation: [
              {
                width: BANNER_WIDTH,
                height: BANNER_HEIGHT,
                crop: 'fill',
                gravity: 'auto',
              },
            ],
          },
          (error, response) => {
            if (error || !response)
              return reject(error ?? new Error('Empty Cloudinary response'));
            resolve(response);
          },
        );
        stream.end(buffer);
      });
    } catch (error) {
      this.logger.error(
        `Banner upload failed: ${formatCloudinaryError(error)}`,
      );
      throw new ServiceUnavailableException(
        'Не удалось загрузить изображение. Попробуйте позже.',
      );
    }

    return {
      publicId: result.public_id,
      url: this.deliveryUrl(result.public_id, result.version),
    };
  }

  async uploadExerciseImage(
    subjectSlug: string,
    key: string,
    buffer: Buffer,
  ): Promise<StoredImage> {
    const safeSlug = sanitizePublicIdPart(subjectSlug) || 'common';
    const safeKey = sanitizePublicIdPart(key) || randomUUID();

    let result: UploadApiResponse;
    try {
      result = await new Promise<UploadApiResponse>((resolve, reject) => {
        const stream = cloudinary.uploader.upload_stream(
          {
            folder: `${EXERCISE_IMAGE_FOLDER}/${safeSlug}`,
            public_id: safeKey,
            resource_type: 'image',
            allowed_formats: ['jpg', 'jpeg', 'png', 'webp', 'gif', 'svg'],
            overwrite: true,
            invalidate: true,
            timeout: 60_000,
            transformation: [
              {
                width: EXERCISE_IMAGE_MAX_WIDTH,
                crop: 'limit',
              },
            ],
          },
          (error, response) => {
            if (error || !response)
              return reject(error ?? new Error('Empty Cloudinary response'));
            resolve(response);
          },
        );
        stream.end(buffer);
      });
    } catch (error) {
      this.logger.error(
        `Exercise image upload failed (${safeSlug}/${safeKey}): ${formatCloudinaryError(error)}`,
      );
      throw new ServiceUnavailableException(
        'Не удалось загрузить изображение задания. Попробуйте позже.',
      );
    }

    return {
      publicId: result.public_id,
      url: this.deliveryUrl(result.public_id, result.version),
    };
  }

  async uploadExerciseAttachment(
    subjectSlug: string,
    key: string,
    fileName: string,
    buffer: Buffer,
  ): Promise<StoredAttachment> {
    const cleanName = fileName.trim();
    const ext = extname(cleanName).toLowerCase();
    const mimeType = ALLOWED_ATTACHMENT_MIMES[ext];
    if (!mimeType) {
      throw new BadRequestException(
        `Неподдерживаемый формат файла: ${ext || '(без расширения)'}`,
      );
    }
    if (buffer.length === 0 || buffer.length > MAX_ATTACHMENT_BYTES) {
      throw new BadRequestException(
        'Размер файла должен быть от 1 байта до 10 МБ.',
      );
    }

    const safeSlug = sanitizePublicIdPart(subjectSlug) || 'common';
    const safeKey = sanitizePublicIdPart(key) || randomUUID();
    const baseName = sanitizePublicIdPart(cleanName.slice(0, -ext.length)) || 'file';
    const publicId = `${safeKey}_${baseName}${ext}`;

    let result: UploadApiResponse;
    try {
      result = await new Promise<UploadApiResponse>((resolve, reject) => {
        const stream = cloudinary.uploader.upload_stream(
          {
            folder: `${EXERCISE_ATTACHMENT_FOLDER}/${safeSlug}`,
            public_id: publicId,
            resource_type: 'raw',
            overwrite: true,
            invalidate: true,
            timeout: 60_000,
          },
          (error, response) => {
            if (error || !response)
              return reject(error ?? new Error('Empty Cloudinary response'));
            resolve(response);
          },
        );
        stream.end(buffer);
      });
    } catch (error) {
      this.logger.error(
        `Exercise attachment upload failed (${safeSlug}/${publicId}): ${formatCloudinaryError(error)}`,
      );
      throw new ServiceUnavailableException(
        'Не удалось загрузить файл задания. Попробуйте позже.',
      );
    }

    return {
      publicId: result.public_id,
      url: result.secure_url,
      fileName: cleanName,
      mimeType,
      sizeBytes: result.bytes ?? buffer.length,
    };
  }

  async deleteImage(publicId: string): Promise<void> {
    try {
      await cloudinary.uploader.destroy(publicId, {
        resource_type: 'image',
        invalidate: true,
      });
    } catch (error) {
      this.logger.warn(
        `Failed to delete image ${publicId}: ${formatCloudinaryError(error)}`,
      );
    }
  }

  async deleteRawFile(publicId: string): Promise<void> {
    try {
      await cloudinary.uploader.destroy(publicId, {
        resource_type: 'raw',
        invalidate: true,
      });
    } catch (error) {
      this.logger.warn(
        `Failed to delete raw file ${publicId}: ${formatCloudinaryError(error)}`,
      );
    }
  }

  private deliveryUrl(publicId: string, version: number): string {
    return cloudinary.url(publicId, {
      secure: true,
      version,
      transformation: [{ fetch_format: 'auto', quality: 'auto' }],
    });
  }
}
