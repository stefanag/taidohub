/**
 * The URL search param for each technique filter group:
 * `/techniques?type=taidotechnique&sotai=sentai,hentai&attack=kick&status=learning`.
 */
export const TECHNIQUE_FILTER_PARAMS = {
  technique_type: 'type',
  sotai_category: 'sotai',
  attack_type: 'attack',
  status: 'status',
} as const;
