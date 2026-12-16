import { AbilityBuilder, createMongoAbility } from '@casl/ability';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { type AbilityFactory } from '../../infrastructure/ability/ability.factory.js';
import { type AppAbility } from '../../infrastructure/ability/ability.types.js';
import { type AuthenticatedUser } from '../../infrastructure/auth/auth.types.js';
import { type FilesService } from '../files/files.service.js';
import { type MembershipsService } from '../memberships/memberships.service.js';
import { type OrganisationsService } from '../organisations/organisations.service.js';

import { QuotesAbilityRules } from './quotes.abilities.js';
import { type QuotesRepository } from './quotes.repository.js';
import { QuotesService } from './quotes.service.js';

import type { DbQuote } from '../../infrastructure/database/schema/index.js';

const CLUB = '11111111-1111-1111-1111-111111111111';
const OTHER_CLUB = '22222222-2222-2222-2222-222222222222';
const FEDERATION = '33333333-3333-3333-3333-333333333333';
const now = new Date('2026-12-16T10:00:00Z');

function user(overrides: Partial<AuthenticatedUser> = {}): AuthenticatedUser {
  return {
    id: 'u-1',
    email: 'u@example.com',
    emailVerified: true,
    name: null,
    image: null,
    role: 'user',
    locale: 'en',
    deactivatedAt: null,
    memberships: [],
    ...overrides,
  };
}

function row(overrides: Partial<DbQuote> = {}): DbQuote {
  return {
    id: 'q-1',
    organisationId: CLUB,
    textSv: 'Att hålla i är styrka.',
    textEn: 'Perseverance is strength.',
    textFi: 'Sinnikkyys on voimaa.',
    originalText: '継続は力なり',
    sourceSv: 'Japanskt ordspråk',
    sourceEn: 'Japanese proverb',
    sourceFi: null,
    backgroundFileId: null,
    fallbackBackground: 'gradient',
    createdByUserId: 'u-1',
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

const orgs: Record<
  string,
  { id: string; type: string; nameEn: string; nameSv: string; nameFi: string }
> = {
  [CLUB]: { id: CLUB, type: 'club', nameEn: 'B club', nameSv: 'B-klubben', nameFi: 'B-seura' },
  [OTHER_CLUB]: {
    id: OTHER_CLUB,
    type: 'club',
    nameEn: 'A club',
    nameSv: 'A-klubben',
    nameFi: 'A-seura',
  },
  [FEDERATION]: {
    id: FEDERATION,
    type: 'national_federation',
    nameEn: 'F',
    nameSv: 'F',
    nameFi: 'F',
  },
};

describe('QuotesService', () => {
  let repo: Record<string, ReturnType<typeof vi.fn>>;
  let files: Record<string, ReturnType<typeof vi.fn>>;
  let memberships: { listForUser: ReturnType<typeof vi.fn> };
  let service: QuotesService;

  beforeEach(() => {
    repo = {
      listByScope: vi.fn().mockResolvedValue([row()]),
      findRandom: vi.fn().mockResolvedValue(null),
      findById: vi.fn().mockResolvedValue(row()),
      insert: vi
        .fn()
        .mockImplementation(async (organisationId, fields) => row({ organisationId, ...fields })),
      update: vi.fn().mockImplementation(async (_id, fields) => row(fields)),
      setBackground: vi
        .fn()
        .mockImplementation(async (_id, fileId) => row({ backgroundFileId: fileId })),
      delete: vi.fn().mockResolvedValue(row({ backgroundFileId: 'f-old' })),
      findSettings: vi.fn().mockResolvedValue(null),
      insertMany: vi.fn().mockImplementation(async (_org, items: unknown[]) => items.length),
      saveSettings: vi.fn().mockImplementation(async (organisationId, includeSystemQuotes) => ({
        organisationId,
        includeSystemQuotes,
      })),
    };
    files = {
      store: vi.fn(),
      remove: vi.fn().mockResolvedValue(undefined),
      urls: vi
        .fn()
        .mockImplementation(
          async (ids: (string | null)[]) =>
            new Map(ids.filter(Boolean).map((id) => [id!, `/api/files/${id}`])),
        ),
    };
    memberships = { listForUser: vi.fn().mockResolvedValue([]) };
    const organisations = {
      findById: vi.fn(async (id: string) => orgs[id] ?? null),
      listClubs: vi.fn(async () => [orgs[CLUB], orgs[OTHER_CLUB]]),
    };
    const abilityFactory = {
      createForUser: (u: AuthenticatedUser) => {
        const builder = new AbilityBuilder<AppAbility>(createMongoAbility);
        new QuotesAbilityRules().contributeTo(builder, u);
        return builder.build();
      },
    };
    service = new QuotesService(
      repo as unknown as QuotesRepository,
      files as unknown as FilesService,
      memberships as unknown as MembershipsService,
      organisations as unknown as OrganisationsService,
      abilityFactory as unknown as AbilityFactory,
    );
  });

  const instructor = user({ memberships: [{ organisationId: CLUB, role: 'instructor' }] });
  const student = user({ memberships: [{ organisationId: CLUB, role: 'student' }] });
  const sysadmin = user({ id: 'admin', role: 'sysadmin' });
  const input = {
    text: { sv: 'Att hålla i är styrka.', en: 'Perseverance is strength.', fi: 'Sinnikkyys.' },
    originalText: '',
    source: { sv: '', en: 'Japanese proverb', fi: null },
    fallbackBackground: 'standard' as const,
  };

  it("lists a club's quotes for its instructor, in three languages with picture URLs", async () => {
    repo.listByScope!.mockResolvedValue([row({ backgroundFileId: 'f-1' })]);
    const [quote] = await service.list(instructor, { organisationId: CLUB });
    expect(repo.listByScope).toHaveBeenCalledWith(CLUB);
    expect(quote!.imageUrl).toBe('/api/files/f-1');
    expect(quote!.text).toEqual({
      sv: 'Att hålla i är styrka.',
      en: 'Perseverance is strength.',
      fi: 'Sinnikkyys on voimaa.',
    });
    expect(quote!.source).toEqual({ sv: 'Japanskt ordspråk', en: 'Japanese proverb', fi: null });
  });

  it("refuses another club's quotes, the system quotes, and a student", async () => {
    await expect(service.list(instructor, { organisationId: OTHER_CLUB })).rejects.toThrow();
    await expect(service.list(instructor, { scope: 'system' })).rejects.toThrow();
    await expect(service.list(student, { organisationId: CLUB })).rejects.toThrow();
    expect(repo.listByScope).not.toHaveBeenCalled();
  });

  it('keeps quotes to clubs: a federation is refused, an unknown one is 404', async () => {
    const fedAdmin = user({ memberships: [{ organisationId: FEDERATION, role: 'orgadmin' }] });
    await expect(service.list(fedAdmin, { organisationId: FEDERATION })).rejects.toBeInstanceOf(
      BadRequestException,
    );
    await expect(
      service.list(sysadmin, { organisationId: '99999999-9999-9999-9999-999999999999' }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('creates a quote in the scope, storing empty optional text as null', async () => {
    const quote = await service.create(instructor, { organisationId: CLUB }, input);
    expect(repo.insert).toHaveBeenCalledWith(
      CLUB,
      {
        textSv: 'Att hålla i är styrka.',
        textEn: 'Perseverance is strength.',
        textFi: 'Sinnikkyys.',
        originalText: null,
        sourceSv: null,
        sourceEn: 'Japanese proverb',
        sourceFi: null,
        fallbackBackground: 'standard',
      },
      'u-1',
    );
    expect(quote.organisationId).toBe(CLUB);
  });

  it('lets only sysadmin create a system standard quote', async () => {
    await service.create(sysadmin, { scope: 'system' }, input);
    expect(repo.insert).toHaveBeenCalledWith(null, expect.anything(), 'admin');
  });

  it('checks the row before a change or delete', async () => {
    repo.findById!.mockResolvedValue(row({ organisationId: OTHER_CLUB }));
    await expect(service.update(instructor, 'q-1', input)).rejects.toThrow();
    await expect(service.delete(instructor, 'q-1')).rejects.toThrow();
    expect(repo.update).not.toHaveBeenCalled();
    expect(repo.delete).not.toHaveBeenCalled();
    repo.findById!.mockResolvedValue(null);
    await expect(service.update(sysadmin, 'q-1', input)).rejects.toBeInstanceOf(NotFoundException);
  });

  it('deletes the background picture with the quote', async () => {
    await service.delete(instructor, 'q-1');
    expect(files.remove).toHaveBeenCalledWith('f-old');
  });

  it('stores a background as a private quote-background and removes the old one', async () => {
    repo.findById!.mockResolvedValue(row({ backgroundFileId: 'f-old' }));
    files.store!.mockImplementation(async (_p, _u, _user, link) => ({
      file: { id: 'f-new' },
      linked: await link({ id: 'f-new' }),
    }));
    const upload = { contentType: 'image/jpeg', body: Buffer.from('x') };
    const quote = await service.setBackground(instructor, 'q-1', upload);
    expect(files.store).toHaveBeenCalledWith(
      'quote-background',
      upload,
      'u-1',
      expect.any(Function),
    );
    expect(repo.setBackground).toHaveBeenCalledWith('q-1', 'f-new');
    expect(files.remove).toHaveBeenCalledWith('f-old');
    expect(quote.imageUrl).toBe('/api/files/f-new');
  });

  it('removes a background', async () => {
    repo.findById!.mockResolvedValue(row({ backgroundFileId: 'f-old' }));
    const quote = await service.removeBackground(instructor, 'q-1');
    expect(repo.setBackground).toHaveBeenCalledWith('q-1', null);
    expect(files.remove).toHaveBeenCalledWith('f-old');
    expect(quote.imageUrl).toBeNull();
  });

  describe('random', () => {
    const inClub = [{ organisationId: CLUB, role: 'student', updatedAt: now }];

    it('draws from the club of the latest student membership, with the system quotes', async () => {
      memberships.listForUser.mockResolvedValue([
        { organisationId: OTHER_CLUB, role: 'student', updatedAt: new Date('2026-01-01') },
        { organisationId: CLUB, role: 'student', updatedAt: new Date('2026-06-01') },
      ]);
      repo.findRandom!.mockResolvedValueOnce(row());
      expect((await service.random(student))?.id).toBe('q-1');
      expect(repo.findSettings).toHaveBeenCalledWith(CLUB);
      expect(repo.findRandom).toHaveBeenCalledWith(CLUB, true);
    });

    it('uses the first club one teaches at when one is not a student, skipping federations', async () => {
      memberships.listForUser.mockResolvedValue([
        { organisationId: FEDERATION, role: 'orgadmin', updatedAt: now },
        { organisationId: OTHER_CLUB, role: 'instructor', updatedAt: now },
      ]);
      await service.random(instructor);
      expect(repo.findRandom).toHaveBeenNthCalledWith(1, OTHER_CLUB, true);
    });

    it("draws only from the club's own quotes when the club turned the system quotes off", async () => {
      memberships.listForUser.mockResolvedValue(inClub);
      repo.findSettings!.mockResolvedValue({ organisationId: CLUB, includeSystemQuotes: false });
      repo.findRandom!.mockResolvedValueOnce(row());
      expect((await service.random(student))?.organisationId).toBe(CLUB);
      expect(repo.findRandom).toHaveBeenCalledTimes(1);
      expect(repo.findRandom).toHaveBeenCalledWith(CLUB, false);
    });

    it('still shows a system quote when such a club has none of its own', async () => {
      memberships.listForUser.mockResolvedValue(inClub);
      repo.findSettings!.mockResolvedValue({ organisationId: CLUB, includeSystemQuotes: false });
      repo
        .findRandom!.mockResolvedValueOnce(null)
        .mockResolvedValueOnce(row({ organisationId: null }));
      expect((await service.random(student))?.organisationId).toBeNull();
      expect(repo.findRandom).toHaveBeenNthCalledWith(2, null, true);
    });

    it('gives a federation member or a user without a club a system quote, or null', async () => {
      memberships.listForUser.mockResolvedValue([
        { organisationId: FEDERATION, role: 'orgadmin', updatedAt: now },
      ]);
      expect(await service.random(user())).toBeNull();
      expect(repo.findRandom).toHaveBeenCalledTimes(1);
      expect(repo.findRandom).toHaveBeenCalledWith(null, true);
      expect(repo.findSettings).not.toHaveBeenCalled();
    });
  });

  describe('export and import', () => {
    it("exports the scope's quotes as a file, without pictures or ids", async () => {
      repo.listByScope!.mockResolvedValue([row({ backgroundFileId: 'f-1' })]);
      const file = await service.exportFile(instructor, { organisationId: CLUB });
      expect(repo.listByScope).toHaveBeenCalledWith(CLUB);
      expect(file).toMatchObject({ format: 'taidohub-quotes', version: 1 });
      expect(file.quotes).toEqual([
        {
          text: {
            sv: 'Att hålla i är styrka.',
            en: 'Perseverance is strength.',
            fi: 'Sinnikkyys on voimaa.',
          },
          originalText: '継続は力なり',
          source: { sv: 'Japanskt ordspråk', en: 'Japanese proverb', fi: null },
          fallbackBackground: row().fallbackBackground,
        },
      ]);
    });

    it('imports new quotes and skips the same texts already there or earlier in the batch', async () => {
      repo.listByScope!.mockResolvedValue([row()]);
      const existing = {
        text: {
          sv: 'Att hålla i är styrka.',
          en: ' Perseverance is strength. ',
          fi: 'Sinnikkyys on voimaa.',
        },
        fallbackBackground: 'gradient' as const,
      };
      const fresh = {
        text: { sv: 'Ny', en: 'New', fi: 'Uusi' },
        source: { en: 'Someone' },
        fallbackBackground: 'standard' as const,
      };
      await expect(
        service.importQuotes(instructor, { organisationId: CLUB }, [existing, fresh, fresh]),
      ).resolves.toEqual({ imported: 1, skipped: 2 });
      expect(repo.insertMany).toHaveBeenCalledWith(
        CLUB,
        [
          {
            textSv: 'Ny',
            textEn: 'New',
            textFi: 'Uusi',
            originalText: null,
            sourceSv: null,
            sourceEn: 'Someone',
            sourceFi: null,
            fallbackBackground: 'standard',
          },
        ],
        instructor.id,
      );
    });

    it('refuses export and import outside the scopes one manages', async () => {
      await expect(service.exportFile(student, { organisationId: CLUB })).rejects.toThrow();
      await expect(service.exportFile(instructor, { scope: 'system' })).rejects.toThrow();
      await expect(
        service.importQuotes(instructor, { organisationId: OTHER_CLUB }, []),
      ).rejects.toThrow();
      expect(repo.insertMany).not.toHaveBeenCalled();
    });
  });

  describe('settings', () => {
    it("gives a club's defaults when nothing is saved", async () => {
      await expect(service.settings(instructor, CLUB)).resolves.toEqual({
        organisationId: CLUB,
        includeSystemQuotes: true,
      });
    });

    it("saves a club's choice for its instructor", async () => {
      await expect(service.saveSettings(instructor, CLUB, false)).resolves.toEqual({
        organisationId: CLUB,
        includeSystemQuotes: false,
      });
      expect(repo.saveSettings).toHaveBeenCalledWith(CLUB, false);
    });

    it('refuses a student, another club and a federation', async () => {
      await expect(service.settings(student, CLUB)).rejects.toThrow();
      await expect(service.saveSettings(instructor, OTHER_CLUB, false)).rejects.toThrow();
      const fedAdmin = user({ memberships: [{ organisationId: FEDERATION, role: 'orgadmin' }] });
      await expect(service.saveSettings(fedAdmin, FEDERATION, false)).rejects.toBeInstanceOf(
        BadRequestException,
      );
      expect(repo.saveSettings).not.toHaveBeenCalled();
    });
  });

  it('lists the clubs one may manage, by Swedish name; all clubs for sysadmin', async () => {
    const both = user({
      memberships: [
        { organisationId: CLUB, role: 'orgadmin' },
        { organisationId: OTHER_CLUB, role: 'student' },
        { organisationId: FEDERATION, role: 'orgadmin' },
      ],
    });
    expect((await service.clubs(both)).map((c) => c.id)).toEqual([CLUB]);
    expect((await service.clubs(sysadmin)).map((c) => c.nameSv)).toEqual([
      'A-klubben',
      'B-klubben',
    ]);
  });
});
