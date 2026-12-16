import { Test, TestingModule } from '@nestjs/testing';
import { CloudinaryService } from './cloudinary.service.js';

describe('CloudinaryService', () => {
  let service: CloudinaryService;

  beforeEach(async () => {
    vi.stubEnv('CLOUDINARY_CLOUD_NAME', 'test-cloud');
    vi.stubEnv('CLOUDINARY_API_KEY', 'test-key');
    vi.stubEnv('CLOUDINARY_API_SECRET', 'test-secret');

    const module: TestingModule = await Test.createTestingModule({
      providers: [CloudinaryService],
    }).compile();

    service = module.get<CloudinaryService>(CloudinaryService);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('fails fast when credentials are missing', () => {
    vi.stubEnv('CLOUDINARY_API_SECRET', '');
    expect(() => new CloudinaryService()).toThrow(
      'CLOUDINARY_API_SECRET is required',
    );
  });

  it('rejects unsupported attachment extensions', async () => {
    await expect(
      service.uploadExerciseAttachment(
        'informatics',
        'fipi_17',
        'malware.exe',
        Buffer.from('test'),
      ),
    ).rejects.toThrow('Неподдерживаемый формат файла');
  });

  it('rejects empty attachments', async () => {
    await expect(
      service.uploadExerciseAttachment(
        'informatics',
        'fipi_17',
        '17.txt',
        Buffer.alloc(0),
      ),
    ).rejects.toThrow('Размер файла');
  });
});
