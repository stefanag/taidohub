import { HealthResponseSchema } from '@repo/contracts/health';
import { createZodDto } from 'nestjs-zod';
export class HealthResponseDto extends createZodDto(HealthResponseSchema) {}
