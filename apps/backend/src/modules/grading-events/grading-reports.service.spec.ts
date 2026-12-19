import { describe, expect, it } from 'vitest';

import { type ReportRow } from './grading-events.repository.js';
import { toCsv, toReportRow } from './grading-reports.service.js';

const row: ReportRow = {
  enrolmentId: '11111111-1111-4111-8111-111111111111',
  eventId: '22222222-2222-4222-8222-222222222222',
  taidokaName: 'Aiko Tanaka',
  taidokaFirstName: 'Aiko',
  taidokaLastName: 'Tanaka',
  taidokaBirthDate: '2010-05-17',
  taidokaSex: 'F',
  appliedGrade: '6 Kyu',
  resultGrade: '5 Kyu',
  score: 82,
  clubName: 'Stockholm Taido',
  clubSbkId: '12345',
  location: 'Stockholm',
  date: '2027-03-14',
};

describe('grading report', () => {
  it('writes the federations’ columns in order, with a BOM and CRLF', () => {
    expect(toCsv([toReportRow(row)])).toBe(
      '﻿FirstName,LastName,DateOfBirth,Sex,AppliedGrade,Score,ResultGrade,Club,SbkId,Location,Date\r\n' +
        'Aiko,Tanaka,2010-05-17,F,6 Kyu,82,5 Kyu,Stockholm Taido,12345,Stockholm,2027-03-14\r\n',
    );
  });

  it('quotes commas and quotes, and leaves unknowns empty', () => {
    const csv = toCsv([
      toReportRow({
        ...row,
        clubName: 'Taido, "Södra"',
        score: null,
        taidokaSex: null,
        appliedGrade: null,
        clubSbkId: null,
      }),
    ]);
    expect(csv.split('\r\n')[1]).toBe(
      'Aiko,Tanaka,2010-05-17,,,,5 Kyu,"Taido, ""Södra""",,Stockholm,2027-03-14',
    );
  });

  it('splits the display name when the profile had no first and last name', () => {
    const r = toReportRow({
      ...row,
      taidokaFirstName: null,
      taidokaLastName: null,
      taidokaName: 'Anna Maria Svensson',
    });
    expect([r.firstName, r.lastName]).toEqual(['Anna Maria', 'Svensson']);
  });
});
