import {
  QuoteClubSchema,
  QuoteSchema,
  QuoteScopeQuerySchema,
  RandomQuoteQuerySchema,
  RandomQuoteSchema,
  SaveQuoteSchema,
} from '@repo/contracts/quotes';
import { createZodDto } from 'nestjs-zod';

export class QuoteDto extends createZodDto(QuoteSchema) {}
export class SaveQuoteDto extends createZodDto(SaveQuoteSchema) {}
export class QuoteScopeQueryDto extends createZodDto(QuoteScopeQuerySchema) {}
export class RandomQuoteQueryDto extends createZodDto(RandomQuoteQuerySchema) {}
export class RandomQuoteDto extends createZodDto(RandomQuoteSchema) {}
export class QuoteClubDto extends createZodDto(QuoteClubSchema) {}
