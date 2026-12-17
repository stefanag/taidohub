/**
 * The custom validation messages the schemas use, in English. Clients show
 * their own text for each (the web app: `validation.<key>` in its locale
 * files), so a schema refers to a message here instead of writing one inline.
 * Exported from `@repo/contracts/errors`.
 */
export const VALIDATION_MESSAGES = {
  dateFormat: 'Date must be in YYYY-MM-DD form.',
  ageGroupBound: 'An age group needs at least one bound.',
  ageGroupOrder: 'ageFrom must not be above ageTo.',
  legalTextTooLong: 'The text exceeds 200 KB.',
  aboutMeTooLong: 'aboutMe exceeds 50 KB.',
  countryFormat: 'Country must be ISO 3166-1 alpha-3.',
  sbkIdFormat: 'The SB&K number must be 1–6 digits.',
  countryUnknown: 'Unknown country code.',
  countryNotAllowed: 'International federations must not have a country.',
  countryRequired: 'Country is required for national federations and clubs.',
  classificationRequired: 'at least one classification required',
  hexColour: 'Must be a six-digit hex colour, e.g. #FFD700.',
  slugFormat: 'Slug must be lowercase letters, digits, and hyphens only.',
  timeFormat: 'Time must be in HH:MM form.',
  enrolmentClosesAfterGrading: 'Enrolment must close on or before the grading date.',
  duplicateExaminer: 'An examiner can only be listed once.',
  oneHeadExaminer: 'There can be only one head examiner.',
  periodOrder: 'The period must end on or after its start.',
  conditionRequired: 'A conditional pass needs what must be shown and a deadline.',
  thresholdConditionalOrder: 'conditionalFrom must be below passFrom.',
  thresholdDoubleOrder: 'doubleFrom must be above passFrom.',
  twoStepsPassOnly: 'Only a pass can be two steps.',
} as const;

export type ValidationMessageKey = keyof typeof VALIDATION_MESSAGES;
