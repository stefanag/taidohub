import { SetSbkIdSchema } from '@repo/contracts/organisations';
import { createZodDto } from 'nestjs-zod';
export class SetSbkIdDto extends createZodDto(SetSbkIdSchema) {}
