export interface SubjectDetectionResult {
  subject:
    | 'Mathematics'
    | 'Physics'
    | 'Chemistry'
    | 'Biology'
    | 'Computer Science'
    | 'History & Civics'
    | 'Geography & Economics'
    | 'English & Grammar'
    | 'General';
  topic: string;
  confidence: 'high' | 'medium' | 'low';
  formatHint: string;
}

interface TopicRule {
  subject: SubjectDetectionResult['subject'];
  topic: string;
  pattern: RegExp;
}

const TOPIC_RULES: TopicRule[] = [
  // Mathematics
  {
    subject: 'Mathematics',
    topic: 'Circles & Geometry',
    pattern: /\b(circle|radius|diameter|circumference|chord|tangent|arc|sector)\b|त्रिज्या|व्यास|वृत्त|परिधि|वर्तुळ|परीघ/i,
  },
  {
    subject: 'Mathematics',
    topic: 'Triangles & Pythagoras',
    pattern: /\b(triangle|pythagor\w*|hypotenuse|congruen\w*|similar\s+triangle\w*)\b|पायथागोरस|त्रिभुज|त्रिकोण|कर्ण/i,
  },
  {
    subject: 'Mathematics',
    topic: 'Trigonometry',
    pattern: /\b(sin|cos|tan|cosec|sec|cot|trigonometr\w*|sine|cosine)\b|त्रिकोणमिति/i,
  },
  {
    subject: 'Mathematics',
    topic: 'Quadratic & Polynomials',
    pattern: /\b(quadratic|parabola|discriminant|polynomial\w*|factori[sz]\w*|ax\^2|roots\s+of)\b|द्विघात|वर्गसमीकरण|बहुपद/i,
  },
  {
    subject: 'Mathematics',
    topic: 'Linear Equations & Algebra',
    pattern: /\b(linear\s+equation\w*|solve\s+for\s+[xyz]|simultaneous|algebra\w*|[0-9]+[xyz]\s*[+\-=])\b|समीकरण|बीजगणित/i,
  },
  {
    subject: 'Mathematics',
    topic: 'Calculus (Derivatives & Integrals)',
    pattern: /\b(derivative\w*|differentiat\w*|integrat\w*|calculus|limit\w*|dy\/dx)\b|अवकलन|समाकलन/i,
  },
  {
    subject: 'Mathematics',
    topic: 'Probability & Statistics',
    pattern: /\b(probability|median|variance|standard\s+deviation|permutation\w*|combination\w*|bayes)\b|प्रायिकता|सांख्यिकी|संभाव्यता/i,
  },
  {
    subject: 'Mathematics',
    topic: 'Arithmetic & Percentages',
    pattern: /\b(percentage\w*|profit|loss|compound\s+interest|simple\s+interest|ratio|fraction\w*|lcm|hcf|gcd)\b|प्रतिशत|ब्याज|अनुपात|अपूर्णांक/i,
  },

  // Physics
  {
    subject: 'Physics',
    topic: 'Electricity & Circuits',
    pattern: /\b(ohm\w*|voltage|current|resistance|resistor\w*|circuit\w*|kirchhoff|ampere|watt|capacitor\w*)\b|ओम|विद्युत|प्रतिरोध|व्होल्टेज/i,
  },
  {
    subject: 'Physics',
    topic: 'Laws of Motion & Mechanics',
    pattern: /\b(newton\w*|force|acceleration|velocity|momentum|friction|projectile|inertia|gravitation\w*|pendulum)\b|बल|त्वरण|वेग|गति|गुरुत्वाकर्षण|लोलक/i,
  },
  {
    subject: 'Physics',
    topic: 'Work, Energy & Power',
    pattern: /\b(kinetic\s+energy|potential\s+energy|work\s+done|joule|mechanical\s+energy)\b|गतिज\s*ऊर्जा|स्थितिज\s*ऊर्जा/i,
  },
  {
    subject: 'Physics',
    topic: 'Light & Optics',
    pattern: /\b(refraction|reflection|concave|convex|lens\w*|mirror\w*|focal\s+length|snell|prism)\b|अपवर्तन|परावर्तन|दर्पण|भिंग/i,
  },
  {
    subject: 'Physics',
    topic: 'Thermodynamics & Waves',
    pattern: /\b(thermodynamic\w*|entropy|enthalpy|heat\s+transfer|wavelength|frequency|doppler)\b|ऊष्मागतिकी|तरंग/i,
  },

  // Chemistry
  {
    subject: 'Chemistry',
    topic: 'Acids, Bases & Salts',
    pattern: /\b(acid\w*|alkali|ph\s+scale|neutrali[sz]\w*|titration|litmus|hcl|naoh|h2so4)\b|अम्ल|क्षार|आम्ल/i,
  },
  {
    subject: 'Chemistry',
    topic: 'Chemical Reactions & Stoichiometry',
    pattern: /\b(chemical\s+equation\w*|reactant\w*|stoichiometr\w*|redox|oxidation|reduction|molar\s+mass|mole\s+concept|avogadro)\b|रासायनिक\s*अभिक्रिया|संतुलित/i,
  },
  {
    subject: 'Chemistry',
    topic: 'Atomic Structure & Periodic Table',
    pattern: /\b(periodic\s+table|valence|valency|electron\w*|proton\w*|neutron\w*|isotope\w*|covalent|ionic\s+bond|orbital\w*)\b|परमाणु|आवर्त\s*सारणी|संयोजकता/i,
  },
  {
    subject: 'Chemistry',
    topic: 'Organic Chemistry',
    pattern: /\b(alkane\w*|alkene\w*|alkyne\w*|hydrocarbon\w*|isomer\w*|ester\w*|polymer\w*|iupac|benzene)\b|कार्बनिक/i,
  },

  // Biology
  {
    subject: 'Biology',
    topic: 'Photosynthesis & Plant Biology',
    pattern: /\b(photosynthesis|chlorophyll|stomata|xylem|phloem|transpiration)\b|प्रकाश\s*संश्लेषण|हरितलवक/i,
  },
  {
    subject: 'Biology',
    topic: 'Cell & Genetics',
    pattern: /\b(mitochondria|ribosome\w*|mitosis|meiosis|dna|rna|chromosome\w*|mendel|heredity|gene\w*|cell\s+organelle\w*)\b|कोशिका|पेशी|अनुवांशिकता/i,
  },
  {
    subject: 'Biology',
    topic: 'Human Physiology',
    pattern: /\b(digestion|respiration|nephron|neuron|heart|hemoglobin|artery|vein|endocrine|hormone\w*)\b|पाचन|श्वसन|हृदय/i,
  },

  // Computer Science
  {
    subject: 'Computer Science',
    topic: 'Programming & Algorithms',
    pattern: /\b(algorithm\w*|recursion|binary\s+search|sorting|linked\s+list|array\w*|python|javascript|typescript|java|c\+\+|sql|time\s+complexity|big[\s-]o)\b/i,
  },
  {
    subject: 'Computer Science',
    topic: 'AI, Networks & Databases',
    pattern: /\b(neural\s+network\w*|machine\s+learning|transformer\w*|llm\w*|http|tcp\/ip|database|dbms|operating\s+system)\b/i,
  },

  // Humanities & Economics
  {
    subject: 'History & Civics',
    topic: 'History & Constitution',
    pattern: /\b(constitution|parliament|fundamental\s+rights|democracy|freedom\s+struggle|mughal|maurya|world\s+war|industrial\s+revolution)\b|संविधान|इतिहास|लोकतंत्र/i,
  },
  {
    subject: 'Geography & Economics',
    topic: 'Economics & Markets',
    pattern: /\b(inflation|gdp|demand\s+and\s+supply|stock\s+market|monetary\s+policy|monsoon|tectonic|latitude|longitude)\b|अर्थव्यवस्था|शेयर\s*बाजार|भूगोल/i,
  },
  {
    subject: 'English & Grammar',
    topic: 'Grammar & Writing',
    pattern: /\b(active\s+and\s+passive|direct\s+and\s+indirect|figure\s+of\s+speech|metaphor|tense\w*|essay\s+writing|grammar)\b|व्याकरण/i,
  },
];

const SUBJECT_FORMAT_HINTS: Record<SubjectDetectionResult['subject'], string> = {
  Mathematics:
    'Format strictly for Mathematics: state Given values, write the exact Formula in LaTeX ($...$ or $$...$$), show every algebraic/geometric substitution step without skipping, highlight the Final Answer with units, and show a 1-line Quick Check.',
  Physics:
    'Format strictly for Physics: list Given quantities converted to SI units, state the Physical Law/Formula in LaTeX, show step-by-step substitution with units carried accurately, connect to an everyday real-world analogy, and box the Final Answer with SI units.',
  Chemistry:
    'Format strictly for Chemistry: write balanced chemical equations (using $\\rightarrow$ and proper subscripts), identify reactants/products or mechanism clearly, show mole/pH/stoichiometric steps cleanly, and highlight key observations or exceptions.',
  Biology:
    'Format strictly for Biology: break the biological process into numbered stages, use a clean flow sequence (Stage A -> Stage B -> Stage C), highlight key terms and functions, and give a memorable mnemonic.',
  'Computer Science':
    'Format strictly for Computer Science: explain the core intuition first, provide clean minimal code in a fenced block, trace a small example dry-run step-by-step, and state Time & Space complexity.',
  'History & Civics':
    'Format strictly for History/Civics: organize chronologically or under Cause -> Key Events -> Impact bullets suitable for scoring full exam marks.',
  'Geography & Economics':
    'Format strictly for Geography/Economics: define the core term clearly, explain the cause-and-effect mechanism with a real Indian or everyday market example, and summarize key takeaways.',
  'English & Grammar':
    'Format strictly for Language/Grammar: state the grammar rule simply, show 3 clear examples (Incorrect vs Correct where helpful), and give 1 quick practice sentence.',
  General:
    'Use clear headings, relatable analogies, clean LaTeX for any mathematical expressions, and a concise takeaway summary.',
};

/**
 * Deterministically detects Subject, Topic, Confidence, and Subject-Specific Prompt Formatting
 * from English, Hindi, Marathi, or mixed Hinglish student prompts.
 */
export function detectSubjectAndTopic(text: string, fallbackSubject = 'General'): SubjectDetectionResult {
  const clean = text.trim();
  if (!clean) {
    return {
      subject: 'General',
      topic: 'General Doubt',
      confidence: 'low',
      formatHint: SUBJECT_FORMAT_HINTS.General,
    };
  }

  for (const rule of TOPIC_RULES) {
    if (rule.pattern.test(clean)) {
      return {
        subject: rule.subject,
        topic: rule.topic,
        confidence: 'high',
        formatHint: SUBJECT_FORMAT_HINTS[rule.subject],
      };
    }
  }

  // Secondary broad math symbol heuristic (e.g. "2x + 5 = 15" or "∫ x dx" or "3/4 + 5/6")
  if (/[0-9]+\s*[+\-×÷*/=^]\s*[0-9xyz]/i.test(clean)) {
    return {
      subject: 'Mathematics',
      topic: 'Problem Solving',
      confidence: 'medium',
      formatHint: SUBJECT_FORMAT_HINTS.Mathematics,
    };
  }

  const matchedFallback = (Object.keys(SUBJECT_FORMAT_HINTS) as Array<SubjectDetectionResult['subject']>).find(
    (k) => k.toLowerCase() === fallbackSubject.toLowerCase()
  );

  const subj = matchedFallback || 'General';
  return {
    subject: subj,
    topic: subj === 'General' ? 'Conceptual Doubt' : `${subj} Concept`,
    confidence: 'low',
    formatHint: SUBJECT_FORMAT_HINTS[subj],
  };
}
