/**
 * The sections of the Taido Hon'in grading checklists ("Grading Checklist
 * for Taido", Hon'in Grading Committee), with every check point's stable key,
 * its canonical romaji term and its label in English, Swedish and Finnish.
 *
 * Keys are permanent: a protocol stores marks by key, so a key is never
 * renamed or reused. A changed checklist gets a new form version
 * (grading-checklists.ts) instead. The romaji follows the Hon'in
 * "Explanation of the Grading Checklist". The labels follow the checklist
 * form; the Swedish and Finnish labels await review by the federation.
 *
 * See docs/superpowers/plans/2026-12-10-grading-protocols.md.
 */

/** A text in each of the app's languages. */
export interface ChecklistText {
  en: string;
  sv: string;
  fi: string;
}

export interface ChecklistCheckpoint {
  /** Stable key, `<section>.<item>.<checkpoint>`. */
  key: string;
  romaji: string;
  label: ChecklistText;
}

export interface ChecklistItem {
  /** Stable key, `<section>.<item>`. */
  key: string;
  romaji: string;
  label: ChecklistText;
  checkpoints: ChecklistCheckpoint[];
}

/**
 * How a section's marks count against the technical score:
 * - `fault`: each marked check point takes 1 point.
 * - `graded`: each marked check point takes 1 to `max` points, and the
 *   section takes at most `sectionCap` points in total.
 */
export type ChecklistScoring =
  { kind: 'fault' } | { kind: 'graded'; max: number; sectionCap: number };

export interface ChecklistSection {
  key: string;
  /** The section's number in the explanation book, I to VI. */
  numeral: string;
  romaji: string;
  label: ChecklistText;
  scoring: ChecklistScoring;
  items: ChecklistItem[];
}

const t = (en: string, sv: string, fi: string): ChecklistText => ({ en, sv, fi });
/** A label that is the same romaji term in every language. */
const same = (term: string): ChecklistText => ({ en: term, sv: term, fi: term });

type CheckpointSpec = [key: string, romaji: string, label: ChecklistText];

function item(
  section: string,
  key: string,
  romaji: string,
  label: ChecklistText,
  checkpoints: CheckpointSpec[],
): ChecklistItem {
  return {
    key: `${section}.${key}`,
    romaji,
    label,
    checkpoints: checkpoints.map(([cp, r, l]) => ({
      key: `${section}.${key}.${cp}`,
      romaji: r,
      label: l,
    })),
  };
}

const START = t('Start-up', 'Startrörelse', 'Liikkeelle lähtö');
const BODY = t('Body movement', 'Kroppsrörelse', 'Vartalon liike');
const TARGET = t('Target', 'Mål', 'Kohde');
const PART = t('Part', 'Träffyta', 'Osuma-alue');
const CONTINUOUS = t('Continuous movement', 'Kontinuerlig rörelse', 'Jatkuva liike');
const ADAPTABILITY = t('Adaptability', 'Anpassningsförmåga', 'Sopeutuminen');
const FEINTS = t('Feints', 'Finter', 'Harhautukset');
const SPEED = t('Speed', 'Hastighet', 'Nopeus');
const POWER = t('Power', 'Kraft', 'Voima');
const EFFECT = t('Effect', 'Effekt', 'Vaikutus');
const UNDERSTANDING = t('Understanding of hōkei', 'Förståelse av hōkei', 'Hōkein ymmärrys');

const KISO: ChecklistSection = {
  key: 'kiso',
  numeral: 'I',
  romaji: 'Kiso dōsa',
  label: t('Basic movements', 'Grundrörelser', 'Perusliikkeet'),
  scoring: { kind: 'fault' },
  items: [
    item('kiso', 'rei', 'Reihō & shosa', t('Rei & carriage', 'Rei & hållning', 'Rei ja ryhti'), [
      ['shui', 'Shui', t('Hand position', 'Handposition', 'Käsien asento')],
      ['sekaku', 'Sekaku', t('Angle of the bow', 'Bugningens vinkel', 'Kumarruksen kulma')],
      ['metsuke', 'Metsuke', t('Look', 'Blick', 'Katse')],
      ['zai', 'Za-i', t('Sitting', 'Sittande', 'Istuminen')],
      ['shosa', 'Shosa', t('Carriage', 'Hållning', 'Ryhti')],
    ]),
    item('kiso', 'kamae', 'Kamaete sōhō', t('Kamae hands', 'Kamae – händer', 'Kamae – kädet'), [
      ['wancho', 'Wanchō', t('Arm movements', 'Armrörelser', 'Käsivarsien liikkeet')],
      ['honte', 'Honte', same('Honte')],
      ['soete', 'Soete', same('Soete')],
      ['santen', 'Santen', same('Santen')],
      ['sankatsu', 'Sankatsu', same('Sankatsu')],
    ]),
    item(
      'kiso',
      'tachikata',
      'Tachikata hattai',
      t('The eight basic stances', 'De åtta grundställningarna', 'Kahdeksan perusasentoa'),
      [
        ['yoten', 'Yōten', t('Hip position', 'Höftposition', 'Lantion asento')],
        ['zenkei', 'Zenkei', t('Leans forward', 'Framåtlutning', 'Etunojaus')],
        ['kokei', 'Kōkei', t('Leans backward', 'Bakåtlutning', 'Takanojaus')],
        ['shitsukaku', 'Shitsukaku', t('Knee angle', 'Knävinkel', 'Polven kulma')],
        ['sokuko', 'Soku-kō', t('Foot direction', 'Fotens riktning', 'Jalkaterän suunta')],
      ],
    ),
    item(
      'kiso',
      'unsoku',
      'Unsoku happō',
      t('Unsoku happō', 'Unsoku happō (fotarbete)', 'Unsoku happō (askellus)'),
      [
        ['kisen', 'Kisen', same('Kidōsen')],
        [
          'taigi',
          'Taigi',
          t('Coordination of movements', 'Rörelsekoordination', 'Liikkeiden koordinaatio'),
        ],
        ['shudo', 'Shudō', t('Hand movements', 'Handrörelser', 'Käsien liikkeet')],
        ['sokudo', 'Sokudō', t('Foot movements', 'Fotrörelser', 'Jalkojen liikkeet')],
        ['yodo', 'Yōdō', t('Hip movements', 'Höftrörelser', 'Lantion liikkeet')],
      ],
    ),
  ],
};

const KIHON: ChecklistSection = {
  key: 'kihon',
  numeral: 'II',
  romaji: 'Kihon gihō',
  label: t('Basic techniques', 'Grundtekniker', 'Perustekniikat'),
  scoring: { kind: 'fault' },
  items: [
    item('kihon', 'sentai', 'Sentai', same('Sentai'), [
      ['kihatsu', 'Kihatsu', START],
      ['sotai', 'Sōtai', BODY],
      ['sando', 'Sandō', t('Three moves in one', 'Tre rörelser i en', 'Kolme liikettä yhtenä')],
      ['koka', 'Kōka', t('Descent', 'Nedåtgående rörelse', 'Laskeutuminen')],
      ['mokuhyo', 'Mokuhyō', TARGET],
    ]),
    item('kihon', 'untai', 'Untai', same('Untai'), [
      ['kihatsu', 'Kihatsu', START],
      ['sotai', 'Sōtai', BODY],
      ['sansetsu', 'Sansetsu', t('Three joints', 'Tre leder', 'Kolme niveltä')],
      ['totetsu', 'Tōtetsu', t('Foot stamp', 'Stampande fot', 'Jalan polkaisu')],
      ['mokuhyo', 'Mokuhyō', TARGET],
    ]),
    item('kihon', 'hentai', 'Hentai', same('Hentai'), [
      ['kihatsu', 'Kihatsu', START],
      ['sotai', 'Sōtai', BODY],
      ['santei', 'Santei', t('Three points of support', 'Tre stödpunkter', 'Kolme tukipistettä')],
      ['fubi', 'Fūbi', t('Swaying', 'Svajning', 'Huojunta')],
      ['mokuhyo', 'Mokuhyō', TARGET],
    ]),
    item('kihon', 'nentai', 'Nentai', same('Nentai'), [
      ['kihatsu', 'Kihatsu', START],
      ['sotai', 'Sōtai', BODY],
      ['ryotai', 'Ryōtai', t('Both thighs', 'Båda låren', 'Molemmat reidet')],
      [
        'shokuhatsu',
        'Shokuhatsu',
        t('Start twist at touch', 'Vridning vid beröring', 'Kierto kosketuksesta'),
      ],
      ['mokuhyo', 'Mokuhyō', TARGET],
    ]),
    item('kihon', 'tentai', 'Tentai', same('Tentai'), [
      ['kihatsu', 'Kihatsu', START],
      ['sotai', 'Sōtai', BODY],
      ['sankyoku', 'Sankyoku', t('Three flexions', 'Tre böjningar', 'Kolme koukistusta')],
      ['raika', 'Raika', t('Stroke of lightning', 'Blixtnedslag', 'Salamanisku')],
      ['mokuhyo', 'Mokuhyō', TARGET],
    ]),
    item('kihon', 'tsuki', 'Tsuki', t('Tsuki (punch)', 'Tsuki (stöt)', 'Tsuki (lyönti)'), [
      ['wansen', 'Wansen', t('Arm movements', 'Armrörelser', 'Käsivarren liike')],
      ['shui', 'Shui', t('Hand position', 'Handposition', 'Käden asento')],
      ['boshu', 'Bōshu', t('Protecting hand', 'Skyddande hand', 'Suojaava käsi')],
      ['bui', 'Bu-i', PART],
      ['rengi', 'Rengi', CONTINUOUS],
    ]),
    item('kihon', 'keri', 'Keri', t('Keri (kick)', 'Keri (spark)', 'Keri (potku)'), [
      ['hikiashi', 'Hiki ashi', t('Hiki ashi', 'Hiki ashi (indragning)', 'Hiki ashi (veto)')],
      ['dangeri', 'Dangeri', t('Smoothness', 'Jämnhet', 'Sujuvuus')],
      ['botai', 'Bōtai', t('Protection', 'Skydd', 'Suojaus')],
      ['bui', 'Bu-i', PART],
      ['rengi', 'Rengi', CONTINUOUS],
    ]),
  ],
};

const HOKEI: ChecklistSection = {
  key: 'hokei',
  numeral: 'III',
  romaji: 'Hōkei no shosa',
  label: t('Carriage in hōkei', 'Utförande av hōkei', 'Hōkein suoritus'),
  scoring: { kind: 'fault' },
  items: [
    item(
      'hokei',
      'posture',
      'Seitai no hoji',
      t('Posture & kamae', 'Hållning & kamae', 'Ryhti ja kamae'),
      [
        ['tokaku', 'Tōkaku', t('Head angle', 'Huvudets vinkel', 'Pään kulma')],
        ['kyokaku', 'Kyōkaku', t('Chest angle', 'Bröstets vinkel', 'Rinnan kulma')],
        ['jotai', 'Jōtai', t('Upper body', 'Överkropp', 'Ylävartalo')],
        ['katai', 'Katai', t('Lower body', 'Underkropp', 'Alavartalo')],
        ['zentai', 'Zentai', t('Whole body', 'Hela kroppen', 'Koko vartalo')],
      ],
    ),
    item(
      'hokei',
      'rhythm',
      'Kankyū & kokyū',
      t(
        'Fastness/slowness & breathing',
        'Snabbhet/långsamhet & andning',
        'Nopeus/hitaus ja hengitys',
      ),
      [
        ['kando', 'Kando', t('Slowness', 'Långsamhet', 'Hitaus')],
        ['kyudo', 'Kyūdo', t('Fastness', 'Snabbhet', 'Nopeus')],
        ['kyuki', 'Kyūki', t('Inhalation', 'Inandning', 'Sisäänhengitys')],
        ['toki', 'Toki', t('Exhalation', 'Utandning', 'Uloshengitys')],
        ['kodo', 'Kodō', t('Breathing and movement', 'Andning och rörelse', 'Hengitys ja liike')],
      ],
    ),
    item(
      'hokei',
      'strength',
      'Kyōjaku & iryoku',
      t('Degree of hardness/softness', 'Grad av hårdhet/mjukhet', 'Kovuuden ja pehmeyden aste'),
      [
        ['kyodo', 'Kyōdo', t('Hardness', 'Hårdhet', 'Kovuus')],
        ['jakudo', 'Jakudo', t('Softness', 'Mjukhet', 'Pehmeys')],
        ['kenko', 'Kenko', t('Shoulder stiffness', 'Stela axlar', 'Hartioiden jäykkyys')],
        ['jushin', 'Jūshin', t('Centre of gravity', 'Tyngdpunkt', 'Painopiste')],
        ['iryoku', 'Iryoku', POWER],
      ],
    ),
    item('hokei', 'kiai', 'Kiai', same('Kiai'), [
      ['kigi', 'Kigi', t('Kiai & techniques', 'Kiai & teknik', 'Kiai ja tekniikka')],
      ['seiryo', 'Seiryō', t('Voice volume', 'Röststyrka', 'Äänen voimakkuus')],
      ['tekiki', 'Tekiki', t('Timing', 'Tajming', 'Ajoitus')],
      ['kigo', 'Kigo', t('After kiai', 'Efter kiai', 'Kiain jälkeen')],
      ['koka', 'Kōka', EFFECT],
    ]),
    item(
      'hokei',
      'look',
      'Chakugan & mokuhyō',
      t('Look & target', 'Blick & mål', 'Katse ja kohde'),
      [
        ['mokugi', 'Mokugi', t('Eyes & technique', 'Ögon & teknik', 'Silmät ja tekniikka')],
        ['uwame', 'Uwame', t('Look up', 'Blick uppåt', 'Katse ylös')],
        ['shitame', 'Shitame', t('Look down', 'Blick nedåt', 'Katse alas')],
        ['yokome', 'Yokome', t('Look sideways', 'Sidoblick', 'Katse sivulle')],
        ['shundo', 'Shundō', t('Eye movements', 'Ögonrörelser', 'Silmien liikkeet')],
      ],
    ),
  ],
};

const SOTAI: ChecklistSection = {
  key: 'sotai',
  numeral: 'IV',
  romaji: 'Sōtai gihō',
  label: t('Methods of sōtai', 'Sōtai-teknik', 'Sōtai-tekniikka'),
  scoring: { kind: 'fault' },
  items: [
    item(
      'sotai',
      'rendo',
      'Rendō & tenkai',
      t('Continuous movements & deployment', 'Kontinuitet & utveckling', 'Jatkuvuus ja kehittely'),
      [
        ['dosoku', 'Dōsoku', SPEED],
        ['kotai', 'Kōtai', t('Attack', 'Anfall', 'Hyökkäys')],
        ['botai', 'Bōtai', t('Defence', 'Försvar', 'Puolustus')],
        ['taio', 'Taiō', ADAPTABILITY],
        ['tenkai', 'Tenkai', t('Deployment', 'Utveckling', 'Kehittely')],
      ],
    ),
    item('sotai', 'maai', 'Maai & mokuhyō', t('Ma-ai & targeting', 'Maai & mål', 'Maai ja kohde'), [
      ['unsoku', 'Unsoku', same('Unsoku')],
      ['ninoashi', 'Ni no ashi', same('Ni no ashi')],
      ['kyori', 'Kyori', t('Distance', 'Avstånd', 'Etäisyys')],
      ['kyojitsu', 'Kyojitsu', FEINTS],
      ['ohen', 'Ōhen', ADAPTABILITY],
    ]),
    item(
      'sotai',
      'iso',
      'Isō & mokuhyō',
      t('Angle & targeting', 'Vinkel & mål', 'Kulma ja kohde'),
      [
        ['unsoku', 'Unsoku', same('Unsoku')],
        ['ninoashi', 'Ni no ashi', same('Ni no ashi')],
        ['hoko', 'Hōkō', t('Direction', 'Riktning', 'Suunta')],
        ['kyojitsu', 'Kyojitsu', FEINTS],
        ['ohen', 'Ōhen', ADAPTABILITY],
      ],
    ),
    item(
      'sotai',
      'kimegi',
      'Kimegi & kōka',
      t('Kimegi & effect', 'Kimegi & effekt', 'Kimegi ja vaikutus'),
      [
        ['dosoku', 'Dōsoku', SPEED],
        ['iryoku', 'Iryoku', POWER],
        ['mokuhyo', 'Mokuhyō', TARGET],
        ['gentai', 'Gentai', t('Back to origin', 'Åter till utgångsläget', 'Paluu lähtöasentoon')],
        ['koka', 'Kōka', EFFECT],
      ],
    ),
  ],
};

const SEIHO: ChecklistSection = {
  key: 'seiho',
  numeral: 'V',
  romaji: 'Seihō go tai',
  label: t('Five methods to block', 'Fem blockeringsmetoder', 'Viisi torjuntatapaa'),
  scoring: { kind: 'fault' },
  items: [
    item(
      'seiho',
      'shugi',
      'Shugi uke go tai',
      t(
        'Five blocks for hand techniques',
        'Fem blockeringar mot handtekniker',
        'Viisi torjuntaa käsitekniikoita vastaan',
      ),
      [
        ['age_uke', 'Age uke', same('Age uke')],
        ['harai_uke', 'Harai uke', same('Harai uke')],
        ['soto_uke', 'Soto uke', same('Soto uke')],
        ['uchi_uke', 'Uchi uke', same('Uchi uke')],
        ['tori_uke', 'Tori uke', same('Tori uke')],
      ],
    ),
    item(
      'seiho',
      'sokugi',
      'Sokugi uke go tai',
      t('Five blocks for kicks', 'Fem blockeringar mot sparkar', 'Viisi torjuntaa potkuja vastaan'),
      [
        ['ue_tome', 'Ue tome', same('Ue tome')],
        ['shita_tome', 'Shita tome', same('Shita tome')],
        ['sho_uke', 'Shō uke', same('Shō uke')],
        ['ura_tome', 'Ura tome', same('Ura tome')],
        ['nagashi_uke', 'Nagashi uke', same('Nagashi uke')],
      ],
    ),
    item(
      'seiho',
      'hijigi',
      'Hijigi gohō ate',
      t('Five elbow techniques', 'Fem armbågstekniker', 'Viisi kyynärpäätekniikkaa'),
      [
        ['mae_ate', 'Mae ate', same('Mae ate')],
        ['yoko_ate', 'Yoko ate', same('Yoko ate')],
        ['mawashi_ate', 'Mawashi ate', same('Mawashi ate')],
        ['ushiro_ate', 'Ushiro ate', same('Ushiro ate')],
        ['shita_ate', 'Shita ate', same('Shita ate')],
      ],
    ),
    item('seiho', 'rikaido', 'Hōkei no rikaido', UNDERSTANDING, [
      ['tai_sen', 'Tai sen', same('Tai no sen')],
      ['go_sen', 'Go sen', same('Go no sen')],
      ['sen_sen', 'Sen sen', same('Sen no sen')],
      ['seigyo', 'Seigyo', same('Seigyo')],
      ['rendo', 'Rendō', same('Rendō')],
    ]),
  ],
};

const TAIKI: ChecklistSection = {
  key: 'taiki',
  numeral: 'VI',
  romaji: 'Taiki kyūhō',
  label: t('Nine breathing methods', 'Nio andningsmetoder', 'Yhdeksän hengitystapaa'),
  scoring: { kind: 'graded', max: 2, sectionCap: 20 },
  items: [
    item(
      'taiki',
      'kyuho',
      'Taiki kyūhō',
      t('Nine breathing methods', 'Nio andningsmetoder', 'Yhdeksän hengitystapaa'),
      [
        [
          'muki_yutai',
          'Muki yūtai',
          t(
            'Apnea after exhalation',
            'Andningsuppehåll efter utandning',
            'Hengityskatko uloshengityksen jälkeen',
          ),
        ],
        [
          'yuki_mutai',
          'Yūki mutai',
          t(
            'Apnea after inhalation',
            'Andningsuppehåll efter inandning',
            'Hengityskatko sisäänhengityksen jälkeen',
          ),
        ],
        [
          'taiki_getan',
          'Taiki getan',
          t('Breath in the lower abdomen', 'Andning i nedre buken', 'Hengitys alavatsaan'),
        ],
        [
          'taiki_chutan',
          'Taiki chūtan',
          t('Breath in the chest', 'Andning i bröstet', 'Hengitys rintaan'),
        ],
        [
          'taiki_jotan',
          'Taiki jōtan',
          t('Breath at the back of the head', 'Andning i bakhuvudet', 'Hengitys takaraivoon'),
        ],
        [
          'danki_tanun',
          'Danki tanun',
          t('Chest to lower abdomen', 'Från bröstet till nedre buken', 'Rinnasta alavatsaan'),
        ],
        [
          'tanki_danun',
          'Tanki danun',
          t('Lower abdomen to chest', 'Från nedre buken till bröstet', 'Alavatsasta rintaan'),
        ],
        [
          'kyuki_shuho',
          'Kyūki shūhō',
          t(
            'Inhalation to strong exhalation with kiai',
            'Inandning till kraftig utandning med kiai',
            'Sisäänhengityksestä voimakkaaseen uloshengitykseen kiain kanssa',
          ),
        ],
        [
          'kyuki_haibatsu',
          'Kyūki haibatsu',
          t(
            'Releasing the remaining air',
            'Släppa ut kvarvarande luft',
            'Jäljelle jääneen ilman vapautus',
          ),
        ],
        ['rikaido', 'Hōkei no rikaido', UNDERSTANDING],
      ],
    ),
  ],
};

export const CHECKLIST_SECTIONS = {
  kiso: KISO,
  kihon: KIHON,
  hokei: HOKEI,
  sotai: SOTAI,
  seiho: SEIHO,
  taiki: TAIKI,
} as const satisfies Record<string, ChecklistSection>;

export type ChecklistSectionKey = keyof typeof CHECKLIST_SECTIONS;
