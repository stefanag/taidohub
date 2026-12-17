/**
 * Helpers for browsing catalogues (techniques, patterns): names in the
 * user's language, and the list/cards view remembered per page.
 */
export {
  classificationName,
  localName,
  nameLangOf,
  searchableNames,
  type CatalogueNames,
  type LocalisedCode,
  type NameLang,
} from './name.js';
export {
  parseListView,
  readViewPreference,
  saveViewPreference,
  type ListView,
} from './view-preference.js';
