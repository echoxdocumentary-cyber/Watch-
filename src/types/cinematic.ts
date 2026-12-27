export type CinematicSceneId =
  | 'profileReveal'
  | 'crownMacro'
  | 'bezelEdge'
  | 'strapMacro'
  | 'lugProfile'
  | 'claspMacro'
  | 'mistyDial'
  | 'deconstruct'
  | 'calendarFlow'
  | 'powerTrain'
  | 'escapementMacro'
  | 'rotorWind'
  | 'deconstructHold'
  | 'reassemble'
  | 'heroFinale';

export type WatchColorwayId = 'royalblue' | 'rosegold' | 'emerald';
export type ExportResolution = '1080p' | '4k';
export type ExportAspect = '16:9' | '9:16';
export type ExportFps = 30 | 60;
export type SubtitleMode = 'ar' | 'en' | 'off';

export interface CinematicSceneSpec {
  id: CinematicSceneId;
  index: string;
  startSec: number;
  endSec: number;
  title: {
    en: string;
    ar: string;
  };
  subtitle: {
    en: string;
    ar: string;
  };
}

export interface EngineeringCallout {
  anchorKey:
    | 'sapphire'
    | 'barrel'
    | 'center'
    | 'tourbillon'
    | 'balance'
    | 'escape'
    | 'rotor'
    | 'case'
    | 'engravingTop'
    | 'engravingBottom'
    | 'sideSignature'
    | 'casebackEngraving';
  label: {
    en: string;
    ar: string;
  };
  detail: {
    en: string;
    ar: string;
  };
  side: 'left' | 'right';
  slotY: number;
}

export interface CinematicExportOptions {
  resolution: ExportResolution;
  aspect: ExportAspect;
  fps: ExportFps;
  includeMusic: boolean;
  includeVoiceover: boolean;
  subtitles: SubtitleMode;
}

export type DirectorAnchorKey = EngineeringCallout['anchorKey'];

export interface CinematicEngineAdapter {
  getCanvas(): HTMLCanvasElement;
  enterDirectorMode(): void;
  exitDirectorMode(): void;
  setExportViewport(width: number, height: number): void;
  setExportRenderMode(enabled: boolean): void;
  resetDirectorSimulation(): void;
  setColorway?(id: WatchColorwayId): void;
  getColorway?(): WatchColorwayId;
  applyDirectorFrame(
    state: {
      cameraPos: [number, number, number];
      cameraTarget: [number, number, number];
      watchRotY: number;
      watchRotX: number;
      explode: number;
      exposure: number;
      gearSpeed: number;
      balanceSpeed: number;
      lightSweep?: number;
      hideStrap?: number;
    },
    dt: number
  ): void;
  getPartScreenAnchor(
    key: DirectorAnchorKey,
    width: number,
    height: number
  ): { x: number; y: number } | null;
}

export const WATCH_MODEL_CODE = 'AM-02';
export const TOTAL_AD_DURATION_SEC = 54.0;

/**
 * 54-second obsidian studio one-take horological film:
 * exterior sweep, dedicated signed clasp hero macro, live deconstruction,
 * deep mechanical working close-ups (calendar discs, barrel & gear train,
 * 8 Hz escapement, perpetual rotor), blueprint callouts, synchronized reassembly,
 * and designer signature lockup.
 */
export const CINEMATIC_SCENES: CinematicSceneSpec[] = [
  {
    id: 'profileReveal',
    index: '01',
    startSec: 0.0,
    endSec: 4.2,
    title: {
      en: 'SIGNATURE PROFILE',
      ar: 'الإطلالة والتوقيع',
    },
    subtitle: {
      en: 'Rising from the interlocking bracelet past the CNC-engraved Abdelkader Bahri flank.',
      ar: 'صعود هادئ من السلسلة المتشابكة مرورًا بنقش Abdelkader Bahri المحفور بتقنية CNC.',
    },
  },
  {
    id: 'crownMacro',
    index: '02',
    startSec: 4.2,
    endSec: 8.0,
    title: {
      en: 'SUNBURST & LOGO',
      ar: 'الميناء والشعار',
    },
    subtitle: {
      en: 'Sunburst dial with raised 3D square N emblem and crisp day and date apertures.',
      ar: 'ميناء شعاعي يتوسطه شعار حرف N ثلاثي الأبعاد داخل مربع ونوافذ اليوم والتاريخ.',
    },
  },
  {
    id: 'bezelEdge',
    index: '03',
    startSec: 8.0,
    endSec: 11.6,
    title: {
      en: 'CROWN & FLUTES',
      ar: 'التاج والإطار المخدّد',
    },
    subtitle: {
      en: 'Screw-down fluted crown grazing 72 mirror-cut bezel facets and Cyclops lens.',
      ar: 'التاج الملولب بجانب عدسة التاريخ و72 وجهًا مصقولًا للإطار المخدّد.',
    },
  },
  {
    id: 'lugProfile',
    index: '04',
    startSec: 11.6,
    endSec: 15.2,
    title: {
      en: 'BRACELET FLOW',
      ar: 'انسياب السلسلة',
    },
    subtitle: {
      en: 'Flat-beveled interlocking links with drilled bores and slotted flank screws.',
      ar: 'وصلات مسطحة متشابكة بثقوب حقيقية وبراغٍ مشقوقة على الجوانب.',
    },
  },
  {
    id: 'claspMacro',
    index: '05',
    startSec: 15.2,
    endSec: 19.6,
    title: {
      en: 'SIGNED CLASP',
      ar: 'القفل الموقّع',
    },
    subtitle: {
      en: 'Concealed folding clasp with raised 3D square N emblem and CNC Abdelkader Bahri · Tunisia Made engraving.',
      ar: 'القفل المخفي بشعار حرف N ثلاثي الأبعاد ونقش Abdelkader Bahri · TUNISIA MADE المحفور بالـCNC.',
    },
  },
  {
    id: 'deconstruct',
    index: '06',
    startSec: 19.6,
    endSec: 24.0,
    title: {
      en: 'DISASSEMBLY',
      ar: 'التفكيك المتواصل',
    },
    subtitle: {
      en: 'All mechanical layers glide apart live inside one unbroken camera move.',
      ar: 'تنفصل كل طبقات الساعة الميكانيكية مباشرة داخل لقطة واحدة متواصلة.',
    },
  },
  {
    id: 'calendarFlow',
    index: '07',
    startSec: 24.0,
    endSec: 28.4,
    title: {
      en: 'CALENDAR DRIVE',
      ar: 'آلية التقويم',
    },
    subtitle: {
      en: 'Concentric Day and Date discs indexed by the star wheel, driver, and ruby jumper.',
      ar: 'أقراص اليوم والتاريخ المتمركزة مع عجلة النجمة والعتلة الياقوتية لتبديل التاريخ.',
    },
  },
  {
    id: 'powerTrain',
    index: '08',
    startSec: 28.4,
    endSec: 33.4,
    title: {
      en: 'GEAR TRAIN',
      ar: 'نقل الطاقة والتروس',
    },
    subtitle: {
      en: 'Mainspring barrel driving center, third, and fourth wheels through meshing pinions.',
      ar: 'أسطوانة الزنبرك تنقل الطاقة عبر الترس المركزي والثالث والرابع بدوران متعاكس متقن.',
    },
  },
  {
    id: 'escapementMacro',
    index: '09',
    startSec: 33.4,
    endSec: 38.8,
    title: {
      en: 'ESCAPEMENT HEART',
      ar: 'الميزان ونبض الساعة',
    },
    subtitle: {
      en: 'Free-sprung balance wheel and hairspring regulating power at 28,800 beats per hour.',
      ar: 'عجلة الميزان والنابض الشعري ينظّمان نبض الساعة بسرعة 28,800 ذبذبة في الساعة.',
    },
  },
  {
    id: 'rotorWind',
    index: '10',
    startSec: 38.8,
    endSec: 43.2,
    title: {
      en: 'AUTO-WINDING ROTOR',
      ar: 'الدوار الأوتوماتيكي',
    },
    subtitle: {
      en: 'Signed 18k gold rotor spinning effortlessly on seven ceramic ball bearings.',
      ar: 'الدوار الذهبي الموقّع يدور بسلاسة على سبع كرات سيراميك للتعبئة الذاتية.',
    },
  },
  {
    id: 'deconstructHold',
    index: '11',
    startSec: 43.2,
    endSec: 47.2,
    title: {
      en: 'NIAPOLOR AM-02',
      ar: 'نظرة هندسية شاملة',
    },
    subtitle: {
      en: 'Complete exploded architecture revealing every working sub-assembly together.',
      ar: 'مخطط هندسي متكامل يستعرض جميع المجموعات الميكانيكية في تناغم واحد.',
    },
  },
  {
    id: 'reassemble',
    index: '12',
    startSec: 47.2,
    endSec: 50.8,
    title: {
      en: 'REASSEMBLY',
      ar: 'إعادة التجميع',
    },
    subtitle: {
      en: 'Every layer locks back into one sealed waterproof steel case.',
      ar: 'تعود كل قطعة لتستقر في موضعها الدقيق داخل العلبة المحكمة.',
    },
  },
  {
    id: 'heroFinale',
    index: '13',
    startSec: 50.8,
    endSec: 54.0,
    title: {
      en: 'NIAPOLOR',
      ar: 'توقيع المصمم',
    },
    subtitle: {
      en: 'Designed by Abdelkader Bahri.',
      ar: 'تصميم عبد القادر بحري.',
    },
  },
];

// Balanced 3-left (front & calendar stack) / 3-right (internal caliber & back) zero-crossing blueprint callouts
export const ENGINEERING_CALLOUTS: EngineeringCallout[] = [
  {
    anchorKey: 'sapphire',
    label: { en: 'Sapphire & Cyclops', ar: 'الياقوت وعدسة التاريخ' },
    detail: { en: '2.5× date magnifier', ar: 'تكبير التاريخ 2.5×' },
    side: 'left',
    slotY: 0.22,
  },
  {
    anchorKey: 'tourbillon',
    label: { en: 'Day & Date Discs', ar: 'أقراص اليوم والتاريخ' },
    detail: { en: 'Instant calendar jump', ar: 'قفز تقويمي فوري' },
    side: 'left',
    slotY: 0.48,
  },
  {
    anchorKey: 'case',
    label: { en: 'Fluted Bezel & Case', ar: 'الإطار المخدّد والعلبة' },
    detail: { en: '72 mirror-cut facets', ar: '72 وجهاً مصقولاً' },
    side: 'left',
    slotY: 0.74,
  },
  {
    anchorKey: 'barrel',
    label: { en: 'Gear Train & Balance', ar: 'التروس والميزان' },
    detail: { en: '28,800 vph • 8 Hz', ar: '28,800 ذبذبة/ساعة' },
    side: 'right',
    slotY: 0.24,
  },
  {
    anchorKey: 'rotor',
    label: { en: 'Auto-Winding Rotor', ar: 'الدوار الأوتوماتيكي' },
    detail: { en: 'Ball-bearing self-wind', ar: 'تعبئة ذاتية بمحمل كرات' },
    side: 'right',
    slotY: 0.5,
  },
  {
    anchorKey: 'casebackEngraving',
    label: { en: 'Exhibition Back', ar: 'الغطاء الخلفي الشفاف' },
    detail: { en: 'Signed sapphire view', ar: 'نافذة ياقوت موقّعة' },
    side: 'right',
    slotY: 0.76,
  },
];

export function getSceneAtTime(t: number): CinematicSceneSpec {
  const clamped = Math.max(0, Math.min(TOTAL_AD_DURATION_SEC - 0.001, t));
  for (let i = 0; i < CINEMATIC_SCENES.length; i++) {
    const s = CINEMATIC_SCENES[i];
    if (clamped >= s.startSec && clamped < s.endSec) return s;
  }
  return CINEMATIC_SCENES[CINEMATIC_SCENES.length - 1];
}

export function getExportDimensions(res: ExportResolution, aspect: ExportAspect): { width: number; height: number } {
  if (aspect === '9:16') {
    return res === '4k' ? { width: 2160, height: 3840 } : { width: 1080, height: 1920 };
  }
  return res === '4k' ? { width: 3840, height: 2160 } : { width: 1920, height: 1080 };
}
