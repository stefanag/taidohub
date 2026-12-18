import { FederationClubsResponseSchema } from '@repo/contracts/organisations';
import { createZodDto } from 'nestjs-zod';
export class FederationClubsResponseDto extends createZodDto(FederationClubsResponseSchema) {}
