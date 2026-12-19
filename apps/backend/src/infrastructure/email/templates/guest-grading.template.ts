import { normaliseLocale } from './locale.util.js';

import type {
  EmailLocale,
  GuestGradingMailEvent,
  RenderedEmail,
  SendGuestEnrolmentConfirmArgs,
  SendGuestEnrolmentDecisionArgs,
  SendGuestGradingResultArgs,
} from '../email.types.js';

/**
 * The mails to a taidoka who enrolled in a grading through its shared link,
 * without an account (plan 2026-12-19-guest-grading-enrolment): confirm the
 * address, the examiners' decision, and the result.
 */

/** "Spring grading, 2027-03-14, Stockholm (Stockholm Taido)". */
function describe(event: GuestGradingMailEvent, locale: EmailLocale): string {
  const fallback = { en: 'Grading', sv: 'Gradering', fi: 'Vyökoe' }[locale];
  const where = event.location ? `, ${event.location}` : '';
  return `${event.title ?? fallback}, ${event.date}${where} (${event.organiser})`;
}

export function renderGuestEnrolmentConfirmEmail(
  args: SendGuestEnrolmentConfirmArgs,
): RenderedEmail {
  const locale = normaliseLocale(args.locale);
  const event = describe(args.event, locale);
  switch (locale) {
    case 'sv':
      return {
        subject: 'Bekräfta din anmälan till graderingen',
        body:
          `Hej!\n\n` +
          `Du har anmält dig till ${event} för ${args.rank}. Öppna länken nedan för att ` +
          `bekräfta din e-postadress:\n\n` +
          `${args.confirmUrl}\n\n` +
          `Länken slutar gälla om 24 timmar. När du har bekräftat går anmälan till ` +
          `graderingens förrättare, som godkänner den.\n\n` +
          `Här ser du din anmälan och kan återkalla den:\n${args.manageUrl}\n\n` +
          `Om du inte anmälde dig kan du ignorera meddelandet.`,
      };
    case 'fi':
      return {
        subject: 'Vahvista ilmoittautumisesi vyökokeeseen',
        body:
          `Hei!\n\n` +
          `Olet ilmoittautunut vyökokeeseen ${event} arvoon ${args.rank}. Avaa alla oleva ` +
          `linkki vahvistaaksesi sähköpostiosoitteesi:\n\n` +
          `${args.confirmUrl}\n\n` +
          `Linkki vanhenee 24 tunnin kuluttua. Vahvistamisen jälkeen ilmoittautuminen menee ` +
          `vyökokeen tarkastajille hyväksyttäväksi.\n\n` +
          `Täällä näet ilmoittautumisesi ja voit perua sen:\n${args.manageUrl}\n\n` +
          `Jos et ilmoittautunut, voit jättää viestin huomiotta.`,
      };
    default:
      return {
        subject: 'Confirm your enrolment in the grading',
        body:
          `Hi,\n\n` +
          `You enrolled in ${event} for ${args.rank}. Open the link below to confirm your ` +
          `email address:\n\n` +
          `${args.confirmUrl}\n\n` +
          `This link expires in 24 hours. Once you confirm, the grading's examiners ` +
          `approve your enrolment.\n\n` +
          `See your enrolment, or withdraw it, here:\n${args.manageUrl}\n\n` +
          `If you didn't enrol, you can ignore this message.`,
      };
  }
}

export function renderGuestEnrolmentDecisionEmail(
  args: SendGuestEnrolmentDecisionArgs,
): RenderedEmail {
  const locale = normaliseLocale(args.locale);
  const event = describe(args.event, locale);
  switch (locale) {
    case 'sv':
      return args.approved
        ? {
            subject: 'Din anmälan till graderingen är godkänd',
            body:
              `Hej!\n\n` +
              `Din anmälan till ${event} för ${args.rank} är godkänd. Välkommen!\n\n` +
              `Din anmälan:\n${args.manageUrl}`,
          }
        : {
            subject: 'Din anmälan till graderingen godkändes inte',
            body:
              `Hej!\n\n` +
              `Förrättarna har inte godkänt din anmälan till ${event} för ${args.rank}. ` +
              `Kontakta din klubb om du har frågor.`,
          };
    case 'fi':
      return args.approved
        ? {
            subject: 'Ilmoittautumisesi vyökokeeseen on hyväksytty',
            body:
              `Hei!\n\n` +
              `Ilmoittautumisesi vyökokeeseen ${event} arvoon ${args.rank} on hyväksytty. ` +
              `Tervetuloa!\n\n` +
              `Ilmoittautumisesi:\n${args.manageUrl}`,
          }
        : {
            subject: 'Ilmoittautumistasi vyökokeeseen ei hyväksytty',
            body:
              `Hei!\n\n` +
              `Tarkastajat eivät hyväksyneet ilmoittautumistasi vyökokeeseen ${event} arvoon ` +
              `${args.rank}. Ota yhteyttä seuraasi, jos sinulla on kysyttävää.`,
          };
    default:
      return args.approved
        ? {
            subject: 'Your enrolment in the grading is approved',
            body:
              `Hi,\n\n` +
              `Your enrolment in ${event} for ${args.rank} is approved. Welcome!\n\n` +
              `Your enrolment:\n${args.manageUrl}`,
          }
        : {
            subject: 'Your enrolment in the grading was not approved',
            body:
              `Hi,\n\n` +
              `The examiners did not approve your enrolment in ${event} for ${args.rank}. ` +
              `Contact your club if you have questions.`,
          };
  }
}

export function renderGuestGradingResultEmail(args: SendGuestGradingResultArgs): RenderedEmail {
  const locale = normaliseLocale(args.locale);
  const event = describe(args.event, locale);
  switch (locale) {
    case 'sv': {
      const score = args.score === null ? '' : ` Poäng: ${args.score}.`;
      return {
        subject: args.corrected
          ? 'Rättat resultat från graderingen'
          : 'Grattis! Du är godkänd i graderingen',
        body:
          `Hej!\n\n` +
          (args.corrected ? `Resultatet från ${event} är rättat. ` : '') +
          `Du är godkänd till ${args.rank} vid ${event}.${score}\n\n` +
          `Skapa ett konto på TaidoHub med den här e-postadressen så kan du lägga till ` +
          `graderingen i din gradhistorik:\n${args.registerUrl}`,
      };
    }
    case 'fi': {
      const score = args.score === null ? '' : ` Pisteet: ${args.score}.`;
      return {
        subject: args.corrected ? 'Korjattu tulos vyökokeesta' : 'Onnittelut! Läpäisit vyökokeen',
        body:
          `Hei!\n\n` +
          (args.corrected ? `Vyökokeen ${event} tulosta on korjattu. ` : '') +
          `Läpäisit vyökokeen ${event} arvoon ${args.rank}.${score}\n\n` +
          `Luo TaidoHub-tili tällä sähköpostiosoitteella, niin voit lisätä vyökokeen ` +
          `vyöhistoriaasi:\n${args.registerUrl}`,
      };
    }
    default: {
      const score = args.score === null ? '' : ` Score: ${args.score}.`;
      return {
        subject: args.corrected
          ? 'Corrected result from the grading'
          : 'Congratulations! You passed the grading',
        body:
          `Hi,\n\n` +
          (args.corrected ? `The result from ${event} has been corrected. ` : '') +
          `You passed to ${args.rank} at ${event}.${score}\n\n` +
          `Create a TaidoHub account with this email address to add the grading to your ` +
          `rank history:\n${args.registerUrl}`,
      };
    }
  }
}
