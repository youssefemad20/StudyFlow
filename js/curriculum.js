/**
 * StudyFlow – Egyptian curriculum data (single source of truth)
 * Edit SUBJECTS and MAPS here when the MoE list changes.
 * Exposes: window.curriculum
 */
(function () {
  'use strict';

  const PALETTE = [
    'var(--color-primary)',
    'var(--color-secondary)',
    'var(--text-base)',
    'var(--text-muted)',
  ];

  /** Bilingual subject catalog — id is stable; en/ar are display names */
  const SUBJECTS = {
    arabic:            { id: 'arabic',            en: 'Arabic',                    ar: 'اللغة العربية' },
    english:           { id: 'english',           en: 'English',                   ar: 'اللغة الإنجليزية' },
    french:            { id: 'french',            en: 'French',                    ar: 'اللغة الفرنسية' },
    german:            { id: 'german',            en: 'German',                    ar: 'اللغة الألمانية' },
    math:              { id: 'math',              en: 'Mathematics',               ar: 'الرياضيات' },
    science:           { id: 'science',           en: 'Science',                   ar: 'العلوم' },
    social:            { id: 'social',            en: 'Social Studies',            ar: 'الدراسات الاجتماعية' },
    religion:          { id: 'religion',          en: 'Religious Education',       ar: 'التربية الدينية' },
    activity:          { id: 'activity',          en: 'Activities',                ar: 'الأنشطة' },
    computer:          { id: 'computer',          en: 'Computer / ICT',            ar: 'الحاسب الآلي' },
    art:               { id: 'art',               en: 'Art',                       ar: 'التربية الفنية' },
    music:             { id: 'music',             en: 'Music',                     ar: 'التربية الموسيقية' },
    pe:                { id: 'pe',                en: 'Physical Education',        ar: 'التربية الرياضية' },
    values:            { id: 'values',            en: 'Values & Respect',          ar: 'القيم واحترام الآخر' },
    discover:          { id: 'discover',          en: 'Discover',                  ar: 'اكتشف' },
    history:           { id: 'history',           en: 'History',                   ar: 'التاريخ' },
    history_egypt:     { id: 'history_egypt',     en: 'Egyptian History',          ar: 'التاريخ المصري' },
    geography:         { id: 'geography',         en: 'Geography',                 ar: 'الجغرافيا' },
    civics:            { id: 'civics',            en: 'Civics / National Education', ar: 'التربية الوطنية' },
    physics:           { id: 'physics',           en: 'Physics',                   ar: 'الفيزياء' },
    physics_adv:       { id: 'physics_adv',       en: 'Physics (Advanced)',        ar: 'الفيزياء (مستوى رفيع)' },
    chemistry:         { id: 'chemistry',         en: 'Chemistry',                 ar: 'الكيمياء' },
    chemistry_adv:     { id: 'chemistry_adv',     en: 'Chemistry (Advanced)',      ar: 'الكيمياء (مستوى رفيع)' },
    biology:           { id: 'biology',           en: 'Biology',                   ar: 'الأحياء' },
    biology_adv:       { id: 'biology_adv',       en: 'Biology (Advanced)',        ar: 'الأحياء (مستوى رفيع)' },
    geology:           { id: 'geology',           en: 'Geology',                   ar: 'الجيولوجيا' },
    pure_math:         { id: 'pure_math',         en: 'Pure Mathematics',          ar: 'الرياضيات البحتة' },
    applied_math:      { id: 'applied_math',      en: 'Applied Mathematics',       ar: 'الرياضيات التطبيقية' },
    math_adv:          { id: 'math_adv',          en: 'Mathematics (Advanced)',    ar: 'الرياضيات (مستوى رفيع)' },
    philosophy:        { id: 'philosophy',        en: 'Philosophy',                ar: 'الفلسفة' },
    psychology:        { id: 'psychology',        en: 'Psychology',                ar: 'علم النفس' },
    sociology:         { id: 'sociology',         en: 'Sociology',                 ar: 'علم الاجتماع' },
    psych_soc:         { id: 'psych_soc',         en: 'Psychology & Sociology',    ar: 'علم النفس والاجتماع' },
    economics:         { id: 'economics',         en: 'Economics',                 ar: 'الاقتصاد' },
    economics_adv:     { id: 'economics_adv',     en: 'Economics (Advanced)',      ar: 'الاقتصاد (مستوى رفيع)' },
    statistics:        { id: 'statistics',        en: 'Statistics',                ar: 'الإحصاء' },
    second_lang:       { id: 'second_lang',       en: 'Second Foreign Language',   ar: 'اللغة الأجنبية الثانية' },
    // ── بكالوريا: مواد تخصصية ────────────────────────────────────────────────
    integrated_science:{ id: 'integrated_science',en: 'Integrated Science',        ar: 'العلوم المتكاملة' },
    logic:             { id: 'logic',             en: 'Philosophy & Logic',        ar: 'الفلسفة والمنطق' },
    bac_prog_ai:       { id: 'bac_prog_ai',       en: 'Programming & AI',          ar: 'البرمجة والذكاء الاصطناعي' },
    bac_accounting:    { id: 'bac_accounting',    en: 'Accounting',                ar: 'المحاسبة' },
    bac_business:      { id: 'bac_business',      en: 'Business Administration',   ar: 'إدارة الأعمال' },
    bac_fin_literacy:  { id: 'bac_fin_literacy',  en: 'Financial Literacy',        ar: 'الثقافة المالية' },
    geography_adv:     { id: 'geography_adv',     en: 'Geography (Advanced)',      ar: 'الجغرافيا (مستوى رفيع)' },
  };

  const STAGES = {
    primary:        { id: 'primary',        grades: [1, 2, 3, 4, 5, 6], en: 'Primary',              ar: 'ابتدائي' },
    preparatory:    { id: 'preparatory',    grades: [1, 2, 3],          en: 'Preparatory',          ar: 'إعدادي' },
    secondary:      { id: 'secondary',      grades: [1, 2, 3],          en: 'Secondary (Thanawya)', ar: 'ثانوي (ثانوية عامة)' },
    baccalaureate:  { id: 'baccalaureate',  grades: [1, 2, 3],          en: 'Baccalaureate (BAC)',  ar: 'البكالوريا المصرية' },
  };

  const SYSTEMS = {
    arabic:    { id: 'arabic',    en: 'Arabic',     ar: 'عربي' },
    languages: { id: 'languages', en: 'Languages',  ar: 'لغات' },
  };

  // ── Tracks for Thanawya Amma (ثانوية عامة) ────────────────────────────────
  // في الصف الثاني: علمي، أدبي
  // في الصف الثالث: علمي علوم، علمي رياضة، أدبي
  const TRACKS_GRADE2 = {
    scientific: { id: 'scientific', en: 'Scientific',         ar: 'الشعبة العلمية' },
    literary:   { id: 'literary',   en: 'Literary',           ar: 'الشعبة الأدبية' },
  };

  const TRACKS_GRADE3 = {
    science:    { id: 'science',    en: 'Scientific Science', ar: 'شعبة علمي علوم' },
    math:       { id: 'math',       en: 'Scientific Math',    ar: 'شعبة علمي رياضة' },
    literary:   { id: 'literary',   en: 'Literary',           ar: 'الشعبة الأدبية' },
  };

  const TRACKS = {
    scientific: { id: 'scientific', en: 'Scientific',         ar: 'الشعبة العلمية' },
    science:    { id: 'science',    en: 'Scientific Science', ar: 'علمي علوم' },
    math:       { id: 'math',       en: 'Scientific Math',    ar: 'علمي رياضة' },
    literary:   { id: 'literary',   en: 'Literary',           ar: 'أدبي' },
  };

  // ── Tracks for Egyptian Baccalaureate (مسارات البكالوريا) ─────────────────
  const BAC_TRACKS = {
    bac_medicine:    { id: 'bac_medicine',    en: 'Medicine & Life Sciences', ar: 'مسار الطب وعلوم الحياة' },
    bac_engineering: { id: 'bac_engineering', en: 'Engineering & Computer Science', ar: 'مسار الهندسة وعلوم الحاسب' },
    bac_business:    { id: 'bac_business',    en: 'Business',                 ar: 'مسار الأعمال' },
    bac_arts:        { id: 'bac_arts',        en: 'Arts & Humanities',        ar: 'مسار الآداب والفنون' },
  };

  // ── المواد الاختيارية التخصصية للصف الثاني بكالوريا (مادتين لكل مسار يختار الطالب واحدة) ──
  const BAC_GRADE2_ELECTIVES = {
    bac_medicine: [
      { id: 'math', en: 'Mathematics', ar: 'الرياضيات' },
      { id: 'physics', en: 'Physics', ar: 'الفيزياء' }
    ],
    bac_engineering: [
      { id: 'chemistry', en: 'Chemistry', ar: 'الكيمياء' },
      { id: 'bac_prog_ai', en: 'Programming & AI', ar: 'البرمجة والذكاء الاصطناعي' }
    ],
    bac_business: [
      { id: 'bac_accounting', en: 'Accounting', ar: 'المحاسبة' },
      { id: 'bac_business', en: 'Business Administration', ar: 'إدارة الأعمال' }
    ],
    bac_arts: [
      { id: 'psychology', en: 'Psychology', ar: 'علم النفس' },
      { id: 'second_lang', en: 'Second Foreign Language', ar: 'اللغة الأجنبية الثانية' }
    ],
  };

  const TERMS = {
    1: { id: 1, en: 'First Term',  ar: 'الفصل الدراسي الأول' },
    2: { id: 2, en: 'Second Term', ar: 'الفصل الدراسي الثاني' },
  };

  /**
   * Maps: key = `${stage}|${grade}|${system}|${track||'none'}`
   * Values are subject id arrays from SUBJECTS.
   * Starting point for Egyptian MoE-style lists — verify against official curriculum.
   */
  const MAPS = {
    // ── Primary (grades 1–6) ──────────────────────────────────────────────
    'primary|1|arabic|none':    ['arabic', 'math', 'discover', 'english', 'religion', 'activity', 'pe', 'art'],
    'primary|1|languages|none': ['arabic', 'math', 'discover', 'english', 'french', 'religion', 'activity', 'pe', 'art'],
    'primary|2|arabic|none':    ['arabic', 'math', 'discover', 'english', 'religion', 'activity', 'pe', 'art'],
    'primary|2|languages|none': ['arabic', 'math', 'discover', 'english', 'french', 'religion', 'activity', 'pe', 'art'],
    'primary|3|arabic|none':    ['arabic', 'math', 'discover', 'english', 'religion', 'activity', 'pe', 'art', 'values'],
    'primary|3|languages|none': ['arabic', 'math', 'discover', 'english', 'french', 'religion', 'activity', 'pe', 'art', 'values'],
    'primary|4|arabic|none':    ['arabic', 'math', 'science', 'social', 'english', 'religion', 'computer', 'pe', 'art'],
    'primary|4|languages|none': ['arabic', 'math', 'science', 'social', 'english', 'french', 'religion', 'computer', 'pe', 'art'],
    'primary|5|arabic|none':    ['arabic', 'math', 'science', 'social', 'english', 'religion', 'computer', 'pe', 'art'],
    'primary|5|languages|none': ['arabic', 'math', 'science', 'social', 'english', 'french', 'religion', 'computer', 'pe', 'art'],
    'primary|6|arabic|none':    ['arabic', 'math', 'science', 'social', 'english', 'religion', 'computer', 'pe', 'art'],
    'primary|6|languages|none': ['arabic', 'math', 'science', 'social', 'english', 'french', 'religion', 'computer', 'pe', 'art'],

    // ── Preparatory (grades 1–3) ──────────────────────────────────────────
    'preparatory|1|arabic|none':    ['arabic', 'english', 'math', 'science', 'social', 'religion', 'computer', 'pe', 'art'],
    'preparatory|1|languages|none': ['arabic', 'english', 'french', 'math', 'science', 'social', 'religion', 'computer', 'pe', 'art'],
    'preparatory|2|arabic|none':    ['arabic', 'english', 'math', 'science', 'social', 'religion', 'computer', 'pe', 'art'],
    'preparatory|2|languages|none': ['arabic', 'english', 'french', 'math', 'science', 'social', 'religion', 'computer', 'pe', 'art'],
    'preparatory|3|arabic|none':    ['arabic', 'english', 'math', 'science', 'social', 'religion', 'computer', 'pe', 'art'],
    'preparatory|3|languages|none': ['arabic', 'english', 'french', 'math', 'science', 'social', 'religion', 'computer', 'pe', 'art'],

    // ── الثانوية العامة — الصف الأول (grade 1) — عام بدون شعبة ───────────
    // المواد الأساسية المضافة: اللغة العربية، اللغة الأجنبية، التاريخ، الرياضيات، العلوم المتكاملة، الفلسفة والمنطق
    // مواد خارج المجموع: اللغة الأجنبية الثانية، التربية الدينية، البرمجة وعلوم الحاسب
    'secondary|1|arabic|none':    ['arabic', 'english', 'history', 'math', 'integrated_science', 'logic', 'religion', 'second_lang', 'bac_prog_ai'],
    'secondary|1|languages|none': ['arabic', 'french',  'history', 'math', 'integrated_science', 'logic', 'religion', 'second_lang', 'bac_prog_ai'],

    // ── الثانوية العامة — الصف الثاني (grade 2) — علمي / أدبي ───────────────
    // الشعبة العلمية: اللغة العربية، اللغة الأجنبية الأولى، الرياضيات، التاريخ، الكيمياء، الفيزياء
    // + خارج المجموع: التربية الدينية، اللغة الأجنبية الثانية، التربية الوطنية
    'secondary|2|arabic|scientific':   ['arabic', 'english', 'math', 'history', 'chemistry', 'physics', 'religion', 'second_lang', 'civics'],
    'secondary|2|arabic|science':      ['arabic', 'english', 'math', 'history', 'chemistry', 'physics', 'religion', 'second_lang', 'civics'], // alias
    'secondary|2|languages|scientific':['arabic', 'french',  'math', 'history', 'chemistry', 'physics', 'religion', 'second_lang', 'civics'],
    'secondary|2|languages|science':   ['arabic', 'french',  'math', 'history', 'chemistry', 'physics', 'religion', 'second_lang', 'civics'], // alias

    // الشعبة الأدبية: اللغة العربية، اللغة الأجنبية الأولى، التاريخ، الجغرافيا، الرياضيات، علم النفس والاجتماع
    // + خارج المجموع: التربية الدينية، اللغة الأجنبية الثانية، التربية الوطنية
    'secondary|2|arabic|literary':     ['arabic', 'english', 'history', 'geography', 'math', 'psych_soc', 'religion', 'second_lang', 'civics'],
    'secondary|2|languages|literary':  ['arabic', 'french',  'history', 'geography', 'math', 'psych_soc', 'religion', 'second_lang', 'civics'],

    // ── الثانوية العامة — الصف الثالث (grade 3) — الشعب التخصصية ───────────
    // 1. شعبة علمي علوم: اللغة العربية، اللغة الأجنبية الأولى، الفيزياء، الكيمياء، الأحياء
    // + خارج المجموع: التربية الدينية، التربية الوطنية، اللغة الأجنبية الثانية، التربية الرياضية
    'secondary|3|arabic|science':    ['arabic', 'english', 'physics', 'chemistry', 'biology', 'religion', 'civics', 'second_lang', 'pe'],
    'secondary|3|languages|science': ['arabic', 'french',  'physics', 'chemistry', 'biology', 'religion', 'civics', 'second_lang', 'pe'],

    // 2. شعبة علمي رياضة: اللغة العربية، اللغة الأجنبية الأولى، الرياضيات، الفيزياء، الكيمياء
    // + خارج المجموع: التربية الدينية، التربية الوطنية، اللغة الأجنبية الثانية، التربية الرياضية
    'secondary|3|arabic|math':       ['arabic', 'english', 'math', 'physics', 'chemistry', 'religion', 'civics', 'second_lang', 'pe'],
    'secondary|3|languages|math':    ['arabic', 'french',  'math', 'physics', 'chemistry', 'religion', 'civics', 'second_lang', 'pe'],

    // 3. الشعبة الأدبية: اللغة العربية، اللغة الأجنبية الأولى، التاريخ، الجغرافيا، الإحصاء
    // + خارج المجموع: التربية الدينية، التربية الوطنية، اللغة الأجنبية الثانية، التربية الرياضية
    'secondary|3|arabic|literary':   ['arabic', 'english', 'history', 'geography', 'statistics', 'religion', 'civics', 'second_lang', 'pe'],
    'secondary|3|languages|literary':['arabic', 'french',  'history', 'geography', 'statistics', 'religion', 'civics', 'second_lang', 'pe'],

    // ── البكالوريا المصرية — الصف الأول (grade 1) — سنة تمهيدية عامة بدون مسار ──
    // مواد مضافة للمجموع: اللغة العربية، اللغة الأجنبية، الرياضيات، التاريخ المصري، الفلسفة والمنطق، العلوم المتكاملة
    // مواد غير مضافة: التربية الدينية، اللغة الأجنبية الثانية، البرمجة وعلوم الحاسب
    'baccalaureate|1|arabic|none':    ['arabic', 'english', 'math', 'history_egypt', 'logic', 'integrated_science', 'religion', 'second_lang', 'bac_prog_ai'],
    'baccalaureate|1|languages|none': ['arabic', 'french',  'math', 'history_egypt', 'logic', 'integrated_science', 'religion', 'second_lang', 'bac_prog_ai'],

    // ── البكالوريا المصرية — الصف الثاني (grade 2) ────────────────────────
    // مواد مشتركة لجميع المسارات: اللغة العربية + اللغة الأجنبية الأولى + التاريخ المصري
    // + مادة تخصصية يختارها الطالب من مادتين + مواد غير مضافة (التربية الدينية، التربية الرياضية، الثقافة المالية)

    // مسار الطب وعلوم الحياة (الرياضيات أو الفيزياء)
    'baccalaureate|2|arabic|bac_medicine':               ['arabic', 'english', 'history_egypt', 'math',        'religion', 'pe', 'bac_fin_literacy'],
    'baccalaureate|2|arabic|bac_medicine_math':          ['arabic', 'english', 'history_egypt', 'math',        'religion', 'pe', 'bac_fin_literacy'],
    'baccalaureate|2|arabic|bac_medicine_physics':       ['arabic', 'english', 'history_egypt', 'physics',     'religion', 'pe', 'bac_fin_literacy'],
    'baccalaureate|2|languages|bac_medicine':            ['arabic', 'french',  'history_egypt', 'math',        'religion', 'pe', 'bac_fin_literacy'],
    'baccalaureate|2|languages|bac_medicine_math':       ['arabic', 'french',  'history_egypt', 'math',        'religion', 'pe', 'bac_fin_literacy'],
    'baccalaureate|2|languages|bac_medicine_physics':    ['arabic', 'french',  'history_egypt', 'physics',     'religion', 'pe', 'bac_fin_literacy'],

    // مسار الهندسة وعلوم الحاسب (الكيمياء أو البرمجة والذكاء الاصطناعي)
    'baccalaureate|2|arabic|bac_engineering':            ['arabic', 'english', 'history_egypt', 'chemistry',   'religion', 'pe', 'bac_fin_literacy'],
    'baccalaureate|2|arabic|bac_engineering_chemistry':  ['arabic', 'english', 'history_egypt', 'chemistry',   'religion', 'pe', 'bac_fin_literacy'],
    'baccalaureate|2|arabic|bac_engineering_prog':       ['arabic', 'english', 'history_egypt', 'bac_prog_ai', 'religion', 'pe', 'bac_fin_literacy'],
    'baccalaureate|2|arabic|bac_engineering_bac_prog_ai':['arabic', 'english', 'history_egypt', 'bac_prog_ai', 'religion', 'pe', 'bac_fin_literacy'],
    'baccalaureate|2|languages|bac_engineering':         ['arabic', 'french',  'history_egypt', 'chemistry',   'religion', 'pe', 'bac_fin_literacy'],
    'baccalaureate|2|languages|bac_engineering_chemistry':['arabic', 'french',  'history_egypt', 'chemistry',  'religion', 'pe', 'bac_fin_literacy'],
    'baccalaureate|2|languages|bac_engineering_prog':    ['arabic', 'french',  'history_egypt', 'bac_prog_ai', 'religion', 'pe', 'bac_fin_literacy'],
    'baccalaureate|2|languages|bac_engineering_bac_prog_ai':['arabic', 'french','history_egypt','bac_prog_ai', 'religion', 'pe', 'bac_fin_literacy'],

    // مسار الأعمال (المحاسبة أو إدارة الأعمال)
    'baccalaureate|2|arabic|bac_business':               ['arabic', 'english', 'history_egypt', 'bac_accounting', 'religion', 'pe', 'bac_fin_literacy'],
    'baccalaureate|2|arabic|bac_business_accounting':    ['arabic', 'english', 'history_egypt', 'bac_accounting', 'religion', 'pe', 'bac_fin_literacy'],
    'baccalaureate|2|arabic|bac_business_business':      ['arabic', 'english', 'history_egypt', 'bac_business',   'religion', 'pe', 'bac_fin_literacy'],
    'baccalaureate|2|languages|bac_business':            ['arabic', 'french',  'history_egypt', 'bac_accounting', 'religion', 'pe', 'bac_fin_literacy'],
    'baccalaureate|2|languages|bac_business_accounting': ['arabic', 'french',  'history_egypt', 'bac_accounting', 'religion', 'pe', 'bac_fin_literacy'],
    'baccalaureate|2|languages|bac_business_business':   ['arabic', 'french',  'history_egypt', 'bac_business',   'religion', 'pe', 'bac_fin_literacy'],

    // مسار الآداب والفنون (علم النفس أو اللغة الأجنبية الثانية)
    'baccalaureate|2|arabic|bac_arts':                   ['arabic', 'english', 'history_egypt', 'psychology',  'religion', 'pe', 'bac_fin_literacy'],
    'baccalaureate|2|arabic|bac_arts_psychology':        ['arabic', 'english', 'history_egypt', 'psychology',  'religion', 'pe', 'bac_fin_literacy'],
    'baccalaureate|2|arabic|bac_arts_second_lang':       ['arabic', 'english', 'history_egypt', 'second_lang', 'religion', 'pe', 'bac_fin_literacy'],
    'baccalaureate|2|languages|bac_arts':                ['arabic', 'french',  'history_egypt', 'psychology',  'religion', 'pe', 'bac_fin_literacy'],
    'baccalaureate|2|languages|bac_arts_psychology':     ['arabic', 'french',  'history_egypt', 'psychology',  'religion', 'pe', 'bac_fin_literacy'],
    'baccalaureate|2|languages|bac_arts_second_lang':    ['arabic', 'french',  'history_egypt', 'second_lang', 'religion', 'pe', 'bac_fin_literacy'],

    // ── البكالوريا المصرية — الصف الثالث (grade 3) ────────────────────────
    // مادتان تخصصيتان فقط بمستوى رفيع + التربية الدينية (شرط اجتياز 70%) بدون عربي أو لغة أولى
    'baccalaureate|3|arabic|bac_medicine':       ['biology_adv',   'chemistry_adv', 'religion'],
    'baccalaureate|3|arabic|bac_engineering':    ['math_adv',      'physics_adv',   'religion'],
    'baccalaureate|3|arabic|bac_business':       ['economics_adv', 'math',          'religion'],
    'baccalaureate|3|arabic|bac_arts':           ['geography_adv', 'statistics',    'religion'],
    'baccalaureate|3|languages|bac_medicine':    ['biology_adv',   'chemistry_adv', 'religion'],
    'baccalaureate|3|languages|bac_engineering': ['math_adv',      'physics_adv',   'religion'],
    'baccalaureate|3|languages|bac_business':    ['economics_adv', 'math',          'religion'],
    'baccalaureate|3|languages|bac_arts':        ['geography_adv', 'statistics',    'religion'],
  };

  function mapKey(stage, grade, system, track) {
    const t = track || 'none';
    return `${stage}|${grade}|${system}|${t}`;
  }

  function getStages() {
    return Object.values(STAGES);
  }

  function getGrades(stage) {
    const s = STAGES[stage];
    return s ? s.grades.slice() : [];
  }

  function getSystems() {
    return Object.values(SYSTEMS);
  }

  function getTracks(stage, grade) {
    const g = Number(grade);
    if (stage === 'baccalaureate') {
      if (g === 1) return []; // الصف الأول سنة تمهيدية بدون مسار
      if (g === 2 || g === 3) return Object.values(BAC_TRACKS);
      return [];
    }
    if (stage !== 'secondary') return [];
    if (g === 1) return [];
    if (g === 2) return Object.values(TRACKS_GRADE2);
    if (g === 3) return Object.values(TRACKS_GRADE3);
    return [];
  }

  function getTerms() {
    return Object.values(TERMS);
  }

  function trackRequired(stage, grade) {
    const g = Number(grade);
    if (stage === 'baccalaureate') return g >= 2;
    return stage === 'secondary' && g >= 2;
  }

  function resolveSubjectIds(selection) {
    if (!selection || !selection.stage || !selection.grade || !selection.system) return [];
    const track = trackRequired(selection.stage, selection.grade)
      ? (selection.track || null)
      : null;
    if (trackRequired(selection.stage, selection.grade) && !track) return [];

    // إذا كانت هناك مادة تخصصية مختارة في الصف الثاني بكالوريا (مثل: bac_engineering_bac_prog_ai أو bac_engineering_chemistry)
    let fullTrackKey = track;
    if (selection.stage === 'baccalaureate' && Number(selection.grade) === 2 && selection.elective) {
      // نتحقق من الصيغ المحتملة للمفتاح
      const tryKey1 = `${track}_${selection.elective}`;
      const shortElective = selection.elective.replace('bac_', '');
      const tryKey2 = `${track}_${shortElective}`;

      const keyCheck1 = mapKey(selection.stage, selection.grade, selection.system, tryKey1);
      const keyCheck2 = mapKey(selection.stage, selection.grade, selection.system, tryKey2);

      if (MAPS[keyCheck1]) {
        fullTrackKey = tryKey1;
      } else if (MAPS[keyCheck2]) {
        fullTrackKey = tryKey2;
      }
    }

    // جرّب أولاً المفتاح الكامل بالتخصص، وإذا لم يوجد عد للمسار الأساسي
    let key = mapKey(selection.stage, selection.grade, selection.system, fullTrackKey);
    if (!MAPS[key]) {
      key = mapKey(selection.stage, selection.grade, selection.system, track);
    }
    return (MAPS[key] || []).slice();
  }

  /**
   * Build subject objects for storage from a curriculum selection.
   * @returns {Array<{id, name, nameAr, color, notes, source, curriculumId}>}
   */
  function resolveSubjects(selection) {
    const ids = resolveSubjectIds(selection);
    return ids.map((sid, index) => {
      const def = SUBJECTS[sid];
      if (!def) return null;
      return {
        id: 'auto_' + sid,
        name: def.en,
        nameAr: def.ar,
        color: PALETTE[index % PALETTE.length],
        notes: '',
        source: 'auto',
        curriculumId: sid,
      };
    }).filter(Boolean);
  }

  function subjectDisplayName(subject, lang) {
    if (!subject) return '';
    if (lang === 'ar') {
      return subject.nameAr || subject.name || '';
    }
    return subject.name || subject.nameAr || '';
  }

  /**
   * Merge new auto subjects with existing list, keeping manual subjects.
   */
  function mergeSubjects(existing, autoSubjects) {
    const prev = Array.isArray(existing) ? existing : [];
    const manual = prev.filter(s => s.source === 'manual' || (!s.source && !String(s.id || '').startsWith('auto_')));
    // Preserve manual subjects that don't collide with a new auto curriculumId / name
    const autoIds = new Set(autoSubjects.map(s => s.curriculumId));
    const autoNames = new Set(autoSubjects.map(s => (s.name || '').toLowerCase()));
    const keptManual = manual.filter(s => {
      if (s.curriculumId && autoIds.has(s.curriculumId)) return false;
      if (autoNames.has((s.name || '').toLowerCase())) return false;
      return true;
    }).map(s => ({ ...s, source: s.source || 'manual' }));
    return [...autoSubjects, ...keptManual];
  }

  function validateSelection(selection) {
    if (!selection) return { ok: false, errorKey: 'curriculum.errorRequired' };
    if (!selection.stage || !STAGES[selection.stage]) return { ok: false, errorKey: 'curriculum.errorStage' };
    if (!selection.grade || !getGrades(selection.stage).includes(Number(selection.grade))) {
      return { ok: false, errorKey: 'curriculum.errorGrade' };
    }
    if (!selection.system || !SYSTEMS[selection.system]) return { ok: false, errorKey: 'curriculum.errorSystem' };
    if (trackRequired(selection.stage, selection.grade)) {
      // البكالوريا تستخدم BAC_TRACKS، الثانوية العامة تستخدم TRACKS حسب الصف
      let validTracks = TRACKS;
      if (selection.stage === 'baccalaureate') {
        validTracks = BAC_TRACKS;
      } else if (selection.stage === 'secondary') {
        validTracks = Number(selection.grade) === 2 ? TRACKS_GRADE2 : TRACKS_GRADE3;
      }
      if (!selection.track || (!validTracks[selection.track] && !TRACKS[selection.track])) {
        return { ok: false, errorKey: 'curriculum.errorTrack' };
      }
    }
    return { ok: true };
  }

  function getElectives(stage, grade, track) {
    if (stage === 'baccalaureate' && Number(grade) === 2 && track && BAC_GRADE2_ELECTIVES[track]) {
      return BAC_GRADE2_ELECTIVES[track].slice();
    }
    return [];
  }

  window.curriculum = {
    SUBJECTS,
    STAGES,
    SYSTEMS,
    TRACKS,
    BAC_TRACKS,
    BAC_GRADE2_ELECTIVES,
    TERMS,
    MAPS,
    getStages,
    getGrades,
    getSystems,
    getTracks,
    getElectives,
    getTerms,
    trackRequired,
    resolveSubjectIds,
    resolveSubjects,
    subjectDisplayName,
    mergeSubjects,
    validateSelection,
    mapKey,
  };

  console.log('[StudyFlow] curriculum.js loaded');
})();
