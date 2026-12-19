import type { BoardName, Language, LearningMode, NavTab } from '../types/app';

export interface Translations {
  brand: string;
  nav: Record<NavTab, string>;
  greeting: string;
  heroTitle: string;
  heroSubtitle: string;
  askPlaceholder: string;
  askButton: string;
  voiceButton: string;
  uploadButton: string;
  continueLearning: string;
  dailyGoal: string;
  subjectsHeading: string;
  modesHeading: string;
  offlineBadge: string;
  onlineRequired: string;
  saveNote: string;
  saved: string;
  gapLabel: string;
  gapText: string;
  shiftLabel: string;
  shiftText: string;
  voiceLabel: string;
  voiceText: string;
  onlineStatus: string;
  offlineStatus: string;
  learningStreak: string;
  questionsSolved: string;
  plannerTasks: string;
  openPlanner: string;
  openTools: string;
  keepMomentum: string;
  stepGuided: string;
  startBasics: string;
  mistakeCardTitle: string;
  mistakeCardDesc: string;
  mistakeCardCta: string;
  labCardTitle: string;
  labCardDesc: string;
  labCardCta: string;
}

export const UI_COPY: Record<Language, Translations> = {
  en: {
    brand: 'VidyaMitra AI',
    nav: {
      home: 'Home',
      tutor: 'AI Tutor',
      practice: 'Practice',
      saved: 'Saved',
      learning: 'Progress',
      profile: 'Profile',
    },
    greeting: 'Welcome back',
    heroTitle: 'Learn every step in the language you think in.',
    heroSubtitle:
      'Ask a doubt by typing, speaking, or uploading your notebook page. Get gentle step-by-step guidance in English, Hindi, or Marathi.',
    askPlaceholder: 'Ask any question or paste your attempted solution...',
    askButton: 'Ask Tutor',
    voiceButton: 'Speak',
    uploadButton: 'Attach image / PDF',
    continueLearning: 'Continue learning',
    dailyGoal: 'Daily goal',
    subjectsHeading: 'Start with a subject',
    modesHeading: 'Learning modes',
    offlineBadge: 'Available offline',
    onlineRequired: 'Requires internet for live AI',
    saveNote: 'Save note',
    saved: 'Saved',
    gapLabel: 'The gap',
    gapText: 'Rural learners rarely receive step-level feedback on where their reasoning drifted.',
    shiftLabel: 'The shift',
    shiftText: 'VidyaMitra reads your attempted steps and pinpoints the exact mistake kindly.',
    voiceLabel: 'Native voice',
    voiceText: 'Everyday analogies in Marathi, Hindi, and English — never stiff textbook translation.',
    onlineStatus: 'Online — Live AI tutor ready',
    offlineStatus: 'Offline — Saved notes & calculators available',
    learningStreak: 'Learning streak',
    questionsSolved: 'Questions solved',
    plannerTasks: 'Planner tasks',
    openPlanner: 'Open study planner',
    openTools: 'Open 20 study tools',
    keepMomentum: 'Keep steady momentum',
    stepGuided: 'Step-by-step guided',
    startBasics: 'Start from basics',
    mistakeCardTitle: 'Step-level Mistake Detection',
    mistakeCardDesc: 'Upload a photo of your handwritten solution or type your steps. Find the exact line where reasoning drifted.',
    mistakeCardCta: 'Try mistake checker',
    labCardTitle: 'Offline STEM Lab & 20 Study Tools',
    labCardDesc: 'Equation solver, graph plotter, chemical balancer, periodic table, and unit converter work even without internet.',
    labCardCta: 'Explore interactive tools',
  },
  hi: {
    brand: 'विद्यामित्र AI',
    nav: {
      home: 'होम',
      tutor: 'AI शिक्षक',
      practice: 'अभ्यास',
      saved: 'सहेजा हुआ',
      learning: 'प्रगति',
      profile: 'प्रोफ़ाइल',
    },
    greeting: 'वापस स्वागत है',
    heroTitle: 'अपनी भाषा में हर कदम समझकर सीखें।',
    heroSubtitle:
      'टाइप करके, बोलकर, या अपनी कॉपी की फ़ोटो अपलोड करके सवाल पूछें। हिन्दी, मराठी या अंग्रेज़ी में आसान कदम-दर-कदम समझ पाएं।',
    askPlaceholder: 'कोई भी प्रश्न पूछें या अपना हल किया हुआ उत्तर लिखें...',
    askButton: 'शिक्षक से पूछें',
    voiceButton: 'बोलें',
    uploadButton: 'फ़ोटो / PDF जोड़ें',
    continueLearning: 'पढ़ाई जारी रखें',
    dailyGoal: 'दैनिक लक्ष्य',
    subjectsHeading: 'विषय चुनें',
    modesHeading: 'सीखने के तरीके',
    offlineBadge: 'ऑफ़लाइन उपलब्ध',
    onlineRequired: 'लाइव AI के लिए इंटरनेट ज़रूरी',
    saveNote: 'नोट सहेजें',
    saved: 'सहेजा गया',
    gapLabel: 'असली कमी',
    gapText: 'गाँव के छात्रों को यह नहीं बताया जाता कि उनके हल के किस कदम में गलती हुई।',
    shiftLabel: 'नया बदलाव',
    shiftText: 'विद्यामित्र आपका पूरा हल पढ़कर ठीक गलत कदम को प्यार से समझाता है।',
    voiceLabel: 'अपनी भाषा',
    voiceText: 'हिन्दी और मराठी में रोज़मर्रा के उदाहरण — कठिन अनुवाद नहीं।',
    onlineStatus: 'ऑनलाइन — लाइव AI शिक्षक तैयार',
    offlineStatus: 'ऑफ़लाइन — सहेजे गए नोट्स और कैलकुलेटर उपलब्ध',
    learningStreak: 'लगातार दिन',
    questionsSolved: 'हल किए गए प्रश्न',
    plannerTasks: 'योजना कार्य',
    openPlanner: 'अभ्यास योजना खोलें',
    openTools: '20 अध्ययन उपकरण देखें',
    keepMomentum: 'नियमित अभ्यास बनाए रखें',
    stepGuided: 'कदम-दर-कदम समझ',
    startBasics: 'मूल बातों से शुरू करें',
    mistakeCardTitle: 'कदम-दर-कदम गलती पहचान',
    mistakeCardDesc: 'अपनी कॉपी की फ़ोटो अपलोड करें या हल लिखें और ठीक वही कदम जानें जहाँ चूक हुई।',
    mistakeCardCta: 'गलती जाँच शुरू करें',
    labCardTitle: 'ऑफ़लाइन विज्ञान लैब व 20 उपकरण',
    labCardDesc: 'समीकरण हल, ग्राफ़ प्लॉटर, रसायन संतुलक और आवर्त सारणी बिना इंटरनेट के भी चलते हैं।',
    labCardCta: 'उपकरण खोलें',
  },
  mr: {
    brand: 'विद्यामित्र AI',
    nav: {
      home: 'मुख्यपान',
      tutor: 'AI शिक्षक',
      practice: 'सराव',
      saved: 'जतन केलेले',
      learning: 'प्रगती',
      profile: 'प्रोफाइल',
    },
    greeting: 'पुन्हा स्वागत आहे',
    heroTitle: 'तुमच्या मातृभाषेत प्रत्येक पायरी समजून शिका.',
    heroSubtitle:
      'टाइप करून, बोलून किंवा वहीचा फोटो जोडून प्रश्न विचारा. मराठी, हिंदी किंवा इंग्रजीत सोप्या पायऱ्यांनी मार्गदर्शन मिळवा.',
    askPlaceholder: 'कोणताही प्रश्न विचारा किंवा तुमचे सोडवलेले गणित लिहा...',
    askButton: 'शिक्षकांना विचारा',
    voiceButton: 'बोला',
    uploadButton: 'फोटो / PDF जोडा',
    continueLearning: 'पुढे शिका',
    dailyGoal: 'दैनंदिन उद्दिष्ट',
    subjectsHeading: 'विषय निवडा',
    modesHeading: 'शिकण्याचे प्रकार',
    offlineBadge: 'ऑफलाइन उपलब्ध',
    onlineRequired: 'थेट AI साठी इंटरनेट आवश्यक',
    saveNote: 'नोंद जतन करा',
    saved: 'जतन केले',
    gapLabel: 'मुख्य अडचण',
    gapText: 'ग्रामीण विद्यार्थ्यांना नेमक्या कोणत्या पायरीत चूक झाली याचे मार्गदर्शन मिळत नाही.',
    shiftLabel: 'नवा बदल',
    shiftText: 'विद्यामित्र तुमचे सोडवलेले उत्तर वाचून नेमकी चूक आपुलकीने दाखवतो.',
    voiceLabel: 'मातृभाषेतील समज',
    voiceText: 'मराठी व हिंदीत दैनंदिन आयुष्यातील सोपी उदाहरणे — क्लिष्ट भाषांतर नाही.',
    onlineStatus: 'ऑनलाइन — थेट AI शिक्षक तयार',
    offlineStatus: 'ऑफलाइन — जतन केलेल्या नोंदी व साधने उपलब्ध',
    learningStreak: 'सलग दिवस',
    questionsSolved: 'सोडवलेले प्रश्न',
    plannerTasks: 'अभ्यास कार्ये',
    openPlanner: 'अभ्यास वेळापत्रक उघडा',
    openTools: '20 अभ्यास साधने पहा',
    keepMomentum: 'सातत्य टिकवून ठेवा',
    stepGuided: 'पायरी-पायरीने मार्गदर्शन',
    startBasics: 'मुळापासून सुरुवात करा',
    mistakeCardTitle: 'पायरीनिहाय चूक शोधक',
    mistakeCardDesc: 'वहीतील सोडवलेल्या उत्तराचा फोटो अपलोड करा किंवा पायऱ्या लिहा आणि नेमकी चूक ओळखा.',
    mistakeCardCta: 'चूक तपासणी सुरू करा',
    labCardTitle: 'ऑफलाइन विज्ञान लॅब व 20 साधने',
    labCardDesc: 'समीकरण उकल, आलेख, रासायनिक समीकरण संतुलक व आवर्तसारणी इंटरनेटशिवायही चालतात.',
    labCardCta: 'साधने पहा',
  },
};

export const LEARNING_MODES: Array<{
  id: LearningMode;
  label: Record<Language, string>;
  desc: Record<Language, string>;
  sample: string;
}> = [
  {
    id: 'doubt',
    label: { en: 'Doubt Solver', hi: 'शंका समाधान', mr: 'शंका निरसन' },
    desc: {
      en: 'Step-by-step explanation with verification and a practice problem.',
      hi: 'पूरे कदम-दर-कदम हल और अभ्यास प्रश्न के साथ समझ।',
      mr: 'तपासणी आणि सराव प्रश्नासह पायरी-पायरीने स्पष्टीकरण.',
    },
    sample: 'Explain Ohm’s Law with an everyday water pipe analogy and solve V = ? if I = 2A and R = 5Ω.',
  },
  {
    id: 'mistake',
    label: { en: 'Mistake Detector', hi: 'गलती पहचान', mr: 'चूक शोधक' },
    desc: {
      en: 'Paste or upload your attempt to pinpoint the exact wrong step.',
      hi: 'अपना हल लिखें या फ़ोटो भेजें — ठीक गलत कदम जानें।',
      mr: 'तुमचे उत्तर लिहा किंवा फोटो पाठवा — नेमकी चूक शोधा.',
    },
    sample: 'Check my solution:\n2x + 5 = 15\n2x = 15 + 5\n2x = 20\nx = 10',
  },
  {
    id: 'zero',
    label: { en: 'Teach From Zero', hi: 'शून्य से सीखें', mr: 'शून्यापासून शिका' },
    desc: {
      en: 'No prior knowledge assumed — starts from absolute basics.',
      hi: 'बिल्कुल शुरुआती स्तर से सरल भाषा में सीखें।',
      mr: 'कोणतीही पूर्वमाहिती न धरता अगदी मुळापासून शिका.',
    },
    sample: 'Teach me photosynthesis from zero as if I am hearing it for the first time.',
  },
  {
    id: 'exam',
    label: { en: 'Exam Preparation', hi: 'परीक्षा तैयारी', mr: 'परीक्षा तयारी' },
    desc: {
      en: 'Marks-oriented definitions, key points, formulas, and FAQs.',
      hi: 'अंकों के अनुसार परिभाषाएँ, सूत्र और मुख्य बिंदु।',
      mr: 'गुणांनुसार व्याख्या, महत्त्वाचे मुद्दे आणि सूत्रे.',
    },
    sample: 'Give a 3-mark board exam answer for Newton’s Second Law of Motion with units and example.',
  },
  {
    id: 'practice',
    label: { en: 'Practice With Me', hi: 'साथ में अभ्यास', mr: 'सोबत सराव' },
    desc: {
      en: 'Guided problems with gentle hints before revealing solutions.',
      hi: 'उत्तर बताने से पहले छोटे संकेत के साथ अभ्यास।',
      mr: 'उत्तर देण्याआधी छोट्या संकेतासह सराव प्रश्न.',
    },
    sample: 'Give me one beginner practice problem on quadratic factorization with two hints.',
  },
  {
    id: 'quiz',
    label: { en: 'Quick Quiz', hi: 'त्वरित क्विज़', mr: 'त्वरित प्रश्नमंजुषा' },
    desc: {
      en: 'Fast conceptual checks with instant answer explanations.',
      hi: 'त्वरित प्रश्न और तुरंत व्याख्या।',
      mr: 'झटपट प्रश्न आणि त्वरित स्पष्टीकरण.',
    },
    sample: 'Give me a 3-question check on acids, bases, and pH scale.',
  },
  {
    id: 'homework',
    label: { en: 'Homework Checker', hi: 'होमवर्क जाँच', mr: 'गृहपाठ तपासणी' },
    desc: {
      en: 'Upload notebook pages or PDFs for encouraging feedback.',
      hi: 'कॉपी का पेज या PDF अपलोड करके जाँच करवाएँ।',
      mr: 'वहीचे पान किंवा PDF जोडून तपासणी करा.',
    },
    sample: 'Check my homework: Area of triangle with base 8 cm and height 5 cm = 8 × 5 = 40 cm².',
  },
  {
    id: 'conversation',
    label: { en: 'Voice & Chat Tutor', hi: 'संवाद शिक्षक', mr: 'संवाद शिक्षक' },
    desc: {
      en: 'Natural back-and-forth Socratic learning conversation.',
      hi: 'स्वाभाविक बातचीत द्वारा गहराई से सीखें।',
      mr: 'सहज संवादातून विषय समजून घ्या.',
    },
    sample: 'Let’s talk about why we see lightning before we hear thunder.',
  },
  {
    id: 'revision',
    label: { en: 'Exam Revision', hi: 'पुनरावलोकन', mr: 'उजळणी' },
    desc: {
      en: 'Chapter summaries, formula sheets, and rapid flashcards.',
      hi: 'अध्याय सारांश, सूत्र सूची और फ्लैशकार्ड।',
      mr: 'प्रकरण सारांश, सूत्रतक्ता आणि फ्लॅशकार्ड.',
    },
    sample: 'Make quick revision notes and 5 flashcards for Trigonometry basics.',
  },
];

export const SUBJECT_GROUPS = [
  {
    category: 'Mathematics',
    subjects: ['Algebra', 'Geometry', 'Trigonometry', 'Calculus', 'Statistics', 'Probability', 'Arithmetic'],
  },
  {
    category: 'Science',
    subjects: ['Physics', 'Chemistry', 'Biology'],
  },
  {
    category: 'Languages & Humanities',
    subjects: ['English', 'Hindi', 'Marathi', 'History', 'Geography', 'Civics', 'Economics', 'Computer Science'],
  },
];

export const ALL_SUBJECTS = [
  'Mathematics',
  'Physics',
  'Chemistry',
  'Biology',
  'English',
  'Hindi',
  'Marathi',
  'History',
  'Geography',
  'Civics',
  'Economics',
  'Computer Science',
];

export const BOARDS: BoardName[] = [
  'Maharashtra State Board',
  'CBSE',
  'ICSE',
  'Other State Board',
];

export const GRADES = [
  'All Levels',
  'Primary School',
  'Middle School',
  'High School',
  'College / University',
  'Competitive Exams',
  'Self-Learner',
  'Working Professional',
];

export const INTEREST_TOPICS = [
  'Mathematics',
  'Physics',
  'Chemistry',
  'Biology',
  'Computer Science',
  'AI & Data',
  'Geometry & Visuals',
  'Space & Astronomy',
  'Economics & Finance',
  'History & Polity',
  'Literature & Writing',
  'Engineering',
  'Medicine & Health',
  'Competitive Reasoning',
];

export interface TranslateLanguageOption {
  code: string;
  label: string;
  native: string;
}

export const TRANSLATE_LANGUAGES: TranslateLanguageOption[] = [
  { code: 'en', label: 'English', native: 'EN' },
  { code: 'hi', label: 'Hindi', native: 'हिन्दी' },
  { code: 'mr', label: 'Marathi', native: 'मराठी' },
  { code: 'bn', label: 'Bengali', native: 'বাংলা' },
  { code: 'ta', label: 'Tamil', native: 'தமிழ்' },
  { code: 'te', label: 'Telugu', native: 'తెలుగు' },
  { code: 'gu', label: 'Gujarati', native: 'ગુજરાતી' },
  { code: 'kn', label: 'Kannada', native: 'ಕನ್ನಡ' },
  { code: 'es', label: 'Spanish', native: 'ES' },
  { code: 'fr', label: 'French', native: 'FR' },
];

export interface PeriodicElement {
  number: number;
  symbol: string;
  name: string;
  mass: string;
  group: string;
  category: string;
}

export const PERIODIC_ELEMENTS: PeriodicElement[] = [
  { number: 1, symbol: 'H', name: 'Hydrogen', mass: '1.008', group: '1', category: 'Nonmetal' },
  { number: 2, symbol: 'He', name: 'Helium', mass: '4.003', group: '18', category: 'Noble Gas' },
  { number: 3, symbol: 'Li', name: 'Lithium', mass: '6.941', group: '1', category: 'Alkali Metal' },
  { number: 4, symbol: 'Be', name: 'Beryllium', mass: '9.012', group: '2', category: 'Alkaline Earth' },
  { number: 5, symbol: 'B', name: 'Boron', mass: '10.81', group: '13', category: 'Metalloid' },
  { number: 6, symbol: 'C', name: 'Carbon', mass: '12.01', group: '14', category: 'Nonmetal' },
  { number: 7, symbol: 'N', name: 'Nitrogen', mass: '14.01', group: '15', category: 'Nonmetal' },
  { number: 8, symbol: 'O', name: 'Oxygen', mass: '16.00', group: '16', category: 'Nonmetal' },
  { number: 9, symbol: 'F', name: 'Fluorine', mass: '19.00', group: '17', category: 'Halogen' },
  { number: 10, symbol: 'Ne', name: 'Neon', mass: '20.18', group: '18', category: 'Noble Gas' },
  { number: 11, symbol: 'Na', name: 'Sodium', mass: '22.99', group: '1', category: 'Alkali Metal' },
  { number: 12, symbol: 'Mg', name: 'Magnesium', mass: '24.31', group: '2', category: 'Alkaline Earth' },
  { number: 13, symbol: 'Al', name: 'Aluminium', mass: '26.98', group: '13', category: 'Post-Transition' },
  { number: 14, symbol: 'Si', name: 'Silicon', mass: '28.09', group: '14', category: 'Metalloid' },
  { number: 15, symbol: 'P', name: 'Phosphorus', mass: '30.97', group: '15', category: 'Nonmetal' },
  { number: 16, symbol: 'S', name: 'Sulfur', mass: '32.07', group: '16', category: 'Nonmetal' },
  { number: 17, symbol: 'Cl', name: 'Chlorine', mass: '35.45', group: '17', category: 'Halogen' },
  { number: 18, symbol: 'Ar', name: 'Argon', mass: '39.95', group: '18', category: 'Noble Gas' },
  { number: 19, symbol: 'K', name: 'Potassium', mass: '39.10', group: '1', category: 'Alkali Metal' },
  { number: 20, symbol: 'Ca', name: 'Calcium', mass: '40.08', group: '2', category: 'Alkaline Earth' },
  { number: 22, symbol: 'Ti', name: 'Titanium', mass: '47.87', group: '4', category: 'Transition Metal' },
  { number: 24, symbol: 'Cr', name: 'Chromium', mass: '52.00', group: '6', category: 'Transition Metal' },
  { number: 25, symbol: 'Mn', name: 'Manganese', mass: '54.94', group: '7', category: 'Transition Metal' },
  { number: 26, symbol: 'Fe', name: 'Iron', mass: '55.85', group: '8', category: 'Transition Metal' },
  { number: 27, symbol: 'Co', name: 'Cobalt', mass: '58.93', group: '9', category: 'Transition Metal' },
  { number: 28, symbol: 'Ni', name: 'Nickel', mass: '58.69', group: '10', category: 'Transition Metal' },
  { number: 29, symbol: 'Cu', name: 'Copper', mass: '63.55', group: '11', category: 'Transition Metal' },
  { number: 30, symbol: 'Zn', name: 'Zinc', mass: '65.38', group: '12', category: 'Transition Metal' },
  { number: 35, symbol: 'Br', name: 'Bromine', mass: '79.90', group: '17', category: 'Halogen' },
  { number: 36, symbol: 'Kr', name: 'Krypton', mass: '83.80', group: '18', category: 'Noble Gas' },
  { number: 47, symbol: 'Ag', name: 'Silver', mass: '107.87', group: '11', category: 'Transition Metal' },
  { number: 50, symbol: 'Sn', name: 'Tin', mass: '118.71', group: '14', category: 'Post-Transition' },
  { number: 53, symbol: 'I', name: 'Iodine', mass: '126.90', group: '17', category: 'Halogen' },
  { number: 79, symbol: 'Au', name: 'Gold', mass: '196.97', group: '11', category: 'Transition Metal' },
  { number: 80, symbol: 'Hg', name: 'Mercury', mass: '200.59', group: '12', category: 'Transition Metal' },
  { number: 82, symbol: 'Pb', name: 'Lead', mass: '207.20', group: '14', category: 'Post-Transition' },
];

export interface PhysicsFormula {
  id: string;
  topic: string;
  name: string;
  equation: string;
  variables: string;
  unit: string;
  analogy: Record<Language, string>;
}

export const PHYSICS_FORMULAS: PhysicsFormula[] = [
  {
    id: 'ohm',
    topic: 'Electricity',
    name: "Ohm's Law",
    equation: 'V = I × R',
    variables: 'V = Voltage, I = Current, R = Resistance',
    unit: 'Volt (V)',
    analogy: {
      en: 'Voltage pushes charge like water pressure pushes water through a pipe.',
      hi: 'वोल्टेज पानी के दबाव जैसा है जो पाइप में धारा को आगे बढ़ाता है।',
      mr: 'व्होल्टेज हे पाण्याच्या दाबासारखे आहे जे पाइपमधून विद्युत प्रवाह पुढे ढकलते.',
    },
  },
  {
    id: 'newton2',
    topic: 'Laws of Motion',
    name: "Newton's Second Law",
    equation: 'F = m × a',
    variables: 'F = Force, m = Mass, a = Acceleration',
    unit: 'Newton (N)',
    analogy: {
      en: 'Pushing an empty cart takes far less force than pushing a loaded bullock cart.',
      hi: 'खाली गाड़ी को धकेलना भरी हुई गाड़ी से कहीं आसान होता है।',
      mr: 'रिकामी गाडी ढकलणे भरलेल्या गाडीपेक्षा खूप सोपे असते.',
    },
  },
  {
    id: 'kinetic',
    topic: 'Work & Energy',
    name: 'Kinetic Energy',
    equation: 'KE = ½ × m × v²',
    variables: 'm = Mass (kg), v = Velocity (m/s)',
    unit: 'Joule (J)',
    analogy: {
      en: 'Doubling a bicycle’s speed multiplies its motion energy by four.',
      hi: 'साइकिल की रफ़्तार दोगुनी होने पर गतिज ऊर्जा चार गुनी हो जाती है।',
      mr: 'सायकलचा वेग दुप्पट झाला की गतिज ऊर्जा चौपट होते.',
    },
  },
  {
    id: 'potential',
    topic: 'Work & Energy',
    name: 'Potential Energy',
    equation: 'PE = m × g × h',
    variables: 'm = Mass (kg), g = 9.8 m/s², h = Height (m)',
    unit: 'Joule (J)',
    analogy: {
      en: 'Water stored in a hilltop tank holds energy ready to flow down.',
      hi: 'ऊँची टंकी में भरा पानी नीचे गिरने के लिए ऊर्जा संचित रखता है।',
      mr: 'उंच टाकीत साठवलेल्या पाण्यात खाली वाहण्यासाठी स्थितीज ऊर्जा असते.',
    },
  },
  {
    id: 'mirror',
    topic: 'Optics',
    name: 'Mirror Formula',
    equation: '1/f = 1/v + 1/u',
    variables: 'f = Focal length, v = Image distance, u = Object distance',
    unit: 'Meter (m) / cm',
    analogy: {
      en: 'Relates where an object stands to where a curved mirror forms its image.',
      hi: 'वस्तु की दूरी और दर्पण से बनने वाले प्रतिबिंब की दूरी का संबंध।',
      mr: 'वस्तूचे अंतर आणि आरशात तयार होणाऱ्या प्रतिमेचे अंतर यातील संबंध.',
    },
  },
  {
    id: 'pressure',
    topic: 'Fluids',
    name: 'Pressure',
    equation: 'P = F / A',
    variables: 'F = Normal force (N), A = Area (m²)',
    unit: 'Pascal (Pa)',
    analogy: {
      en: 'A sharp knife cuts easily because the same force acts on a tiny area.',
      hi: 'तेज़ चाकू कम क्षेत्र पर ज़्यादा दबाव डालकर आसानी से काटता है।',
      mr: 'धारदार सुरी कमी क्षेत्रफळावर अधिक दाब टाकून सहज कापते.',
    },
  },
  {
    id: 'power',
    topic: 'Electricity',
    name: 'Electric Power',
    equation: 'P = V × I = I²R',
    variables: 'P = Power, V = Voltage, I = Current, R = Resistance',
    unit: 'Watt (W)',
    analogy: {
      en: 'Measures how fast an electrical appliance uses energy every second.',
      hi: 'कोई बिजली का उपकरण प्रति सेकंड कितनी ऊर्जा खर्च करता है।',
      mr: 'विजेचे उपकरण दर सेकंदाला किती ऊर्जा वापरते याचे मोजमाप.',
    },
  },
  {
    id: 'kinematics',
    topic: 'Kinematics',
    name: 'First Equation of Motion',
    equation: 'v = u + a × t',
    variables: 'v = Final velocity, u = Initial velocity, a = Acceleration, t = Time',
    unit: 'm/s',
    analogy: {
      en: 'Speed after acceleration equals starting speed plus steady speed gained.',
      hi: 'अंतिम वेग = प्रारंभिक वेग + त्वरण से बढ़ा हुआ वेग।',
      mr: 'अंतिम वेग = सुरुवातीचा वेग + त्वरणाने वाढलेला वेग.',
    },
  },
];
