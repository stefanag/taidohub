import {
  QuoteClubSchema,
  QuoteSchema,
  ImportQuotesResultSchema,
  ImportQuotesSchema,
  QuoteFileSchema,
  QuoteScopeQuerySchema,
  QuoteSettingsQuerySchema,
  QuoteSettingsSchema,
  RandomQuoteSchema,
  SaveQuoteSchema,
  SaveQuoteSettingsSchema,
} from '@repo/contracts/quotes';
import { createZodDto } from 'nestjs-zod';

export class QuoteDto extends createZodDto(QuoteSchema) {}
export class SaveQuoteDto extends createZodDto(SaveQuoteSchema) {}
export class QuoteScopeQueryDto extends createZodDto(QuoteScopeQuerySchema) {}
export class RandomQuoteDto extends createZodDto(RandomQuoteSchema) {}
export class QuoteClubDto extends createZodDto(QuoteClubSchema) {}
export class QuoteSettingsDto extends createZodDto(QuoteSettingsSchema) {}
export class QuoteSettingsQueryDto extends createZodDto(QuoteSettingsQuerySchema) {}
export class SaveQuoteSettingsDto extends createZodDto(SaveQuoteSettingsSchema) {}
export class QuoteFileDto extends createZodDto(QuoteFileSchema) {}
export class ImportQuotesDto extends createZodDto(ImportQuotesSchema) {}
export class ImportQuotesResultDto extends createZodDto(ImportQuotesResultSchema) {}
