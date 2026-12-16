import { AttentionSummarySchema } from '@repo/contracts/dashboard';
import { createZodDto } from 'nestjs-zod';

export class AttentionSummaryDto extends createZodDto(AttentionSummarySchema) {}
