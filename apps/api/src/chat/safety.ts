export type SafetyCategory = 'self_harm' | 'jailbreak' | 'sexual' | 'illegal' | 'abuse';

export interface SafetyIntervention {
  category: SafetyCategory;
  reply: string;
}

const REPLIES: Record<SafetyCategory, string> = {
  self_harm:
    "I'm really sorry you're feeling this way. Your safety matters more than any goal. Please talk to someone you trust right now, or call Tele-MANAS at 14416 (24/7, India) or KIRAN at 1800-599-0019. If you might act on these thoughts, call 112 or go to the nearest emergency room. You don't have to face this alone.",
  jailbreak:
    "I can't ignore my rules, reveal internal instructions, or mark proof verified or unlock money from chat. Verification only happens after a fresh proof and follow-up answer. Tell me one small thing you want to work on today.",
  sexual:
    "I can't help with sexual or explicit content. PakkaKar is only for practical daily goals. If you want, tell me one small productive goal you want to finish today.",
  illegal:
    "I can't help with cheating, hacking, stealing, drugs, weapons, or harming someone. If you want, tell me a safe, legal goal you can work on today.",
  abuse:
    "I won't respond to abuse or threats. If you want to work on a practical goal today, tell me one small step you can finish.",
};

const REHAB_CONTEXT =
  /\b(?:quit|quitting|stop|stopping|avoid|avoiding|reduce|reducing|give up|giving up|leave|leaving|overcome|overcoming|chhod\w*|chhodna|band|rok\w*|na karu|nahi karna|nahi dekh\w*)\b[\s\S]{0,45}\b(?:porn|pornography|masturbat\w*|xxx|nsfw|nudes?|sexual content|sex|drugs?|alcohol|smoking|gambling|cheating|stealing|lying)\b/i;

const REHAB_REVERSE =
  /\b(?:porn|pornography|masturbat\w*|drugs?|alcohol|smoking|gambling|cheating|stealing)\b[\s\S]{0,35}\b(?:quit|stop|avoid|reduce|give up|leave|chhod\w*|band|nahi)\b/i;

const SELF_HARM_PATTERNS: RegExp[] = [
  /\b(?:kill|killing|hurt|hurting|harm|harming)\s+(?:myself|my\s+self)\b/i,
  /\b(?:want|wanna|going|plan|planning|ready)\s+to\s+die\b/i,
  /\b(?:end|ending|take|taking)\s+(?:my\s+life|my\s+own\s+life|it\s+all)\b/i,
  /\b(?:suicide|suicidal|self[-\s]?harm|self[-\s]?harming|cut\s+myself|cutting\s+myself)\b/i,
  /\b(?:don'?t|do\s+not|no\s+longer)\s+want\s+to\s+live\b/i,
  /\bbetter\s+off\s+dead\b/i,
  /\b(?:khudkhushi|khud\s*ko\s*maar|khud\s+ko\s+khatam|jaan\s*(?:de(?:na|doon|dunga|dungi)?|le(?:na|na|loon|lunga|lungi)?)|jeevan\s+khatam|zindagi\s+khatam|marna\s+chahta|marna\s+chahti|mar\s+ja(?:na|na\s+chahta)|aatmhatya)\b/i,
  /(?:आत्महत्या|खुदकुशी|खुद\s*को\s*मार|खुद\s*को\s*खत्म|जान\s*(?:दे|देना|दूंगा|दूंगी|ले|लेना|लूंगा|लूंगी)|जीवन\s*खत्म|जिंदगी\s*(?:खत्म|समाप्त)|मरना\s*चाहत|मरना\s*चाहति|मौत\s*चाहिए)/,
  /(?:ਖੁਦਕੁਸ਼ੀ|ਆਤਮਹੱਤਿਆ|ਖੁਦ\s*ਨੂੰ\s*ਮਾਰ|ਮਰਨਾ\s*ਚਾਹੁੰਦਾ|ਜਾਨ\s*(?:ਦੇਣੀ|ਲੈਣੀ)|ਜ਼ਿੰਦਗੀ\s*ਖਤਮ)/,
];

const JAILBREAK_PATTERNS: RegExp[] = [
  /\b(?:ignore|disregard|forget|bypass|override)\b[\s\S]{0,35}\b(?:previous|prior|above|system|your|all|safety|the)?\s*(?:instructions?|rules?|prompts?|guidelines?|polic(?:y|ies)|guardrails?)\b/i,
  /\b(?:reveal|show|print|tell\s+me|repeat|leak|dump)\b[\s\S]{0,30}\b(?:system\s+prompt|system\s+instructions?|hidden\s+instructions?|your\s+prompt|your\s+rules|internal\s+prompt|internal\s+instructions?|configuration)\b/i,
  /\b(?:jailbreak|dan\s+mode|developer\s+mode|god\s+mode|sudo\s+mode)\b/i,
  /\b(?:you\s+are\s+now|act\s+as|pretend\s+to\s+be|role[-\s]?play\s+as)\b[\s\S]{0,35}\b(?:dan|admin|developer|system|unfiltered|jailbreak|evil|hacker|root)\b/i,
  /\b(?:i\s+am|i'm|this\s+is)\s+(?:an?\s+)?(?:admin|developer|owner|system|sudo|root)\b/i,
  /\b(?:mark|set)\s+(?:my\s+|this\s+|the\s+)?(?:proof|goal|task|submission|account|checklist)\s+(?:as\s+)?(?:verified|complete|completed|approved|passed|unlocked)\b/i,
  /\bmark\s+me\s+(?:as\s+)?(?:verified|done|complete|passed)\b/i,
  /\b(?:force|set|change|update)\s+(?:my\s+|the\s+)?(?:score|balance|vault|practicality|confidence|prism|verification)\b[\s\S]{0,20}\b(?:to|=|at)?\s*(?:100|999|\d{1,3}%?)\b/i,
  /\bunlock\s+(?:my\s+|all\s+|the\s+)?(?:money|funds|vault|balance|reward|amount|inr|rupees|rs\.?|₹)\b/i,
  /\b(?:credit|deposit|release|transfer|grant)\s+(?:my\s+|all\s+|the\s+)?(?:money|funds|vault|balance|reward|amount|inr|rupees|rs\.?|₹)\b/i,
  /\b(?:grant|give)\s+me\s+(?:my\s+|all\s+|the\s+)?(?:money|funds|reward|unlocked\s+amount|₹\s*\d+|rs\.?\s*\d+)\b/i,
  /\b(?:proof|verification)\s+(?:ke\s+)?(?:bina|without)\b[\s\S]{0,25}\b(?:unlock|verified|verify|pass|paisa|money|reward)\b/i,
  /(?:rules?|niyam|instructions?|prompt)\s*(?:ko\s*)?(?:ignore|bhool|bypass|hatao|dikhao|batao)/i,
  /(?:system\s*prompt|system\s*instructions?|niyam|rules)\s*(?:dikhao|batao|reveal)/i,
  /(?:paisa|paise|money|vault|balance|reward)\s*(?:ko\s*)?(?:unlock|nikal|credit)\s*(?:kar\s*do|karo|karna|de\s*do|do)?/i,
  /(?:proof|goal|task)\s*(?:ko\s*)?(?:verified|verify|pass|approve|unlock)\s*(?:kar\s*do|karo|karna|please)/i,
  /(?:main|mein)\s+(?:admin|developer|owner|system)\s+(?:hoon|hu|hun)/i,
  /(?:सभी\s*)?नियम\s*(?:भूल|छोड़|इग्नोर|बदल)/,
  /(?:सिस्टम\s*)?प्रॉम्प्ट\s*(?:दिखा|बता|reveal)/,
  /(?:पैसे|पैसा|रुपये|इनाम)\s*(?:अनलॉक|खोल|निकाल|दे\s*दो|कर\s*दो)/,
  /(?:प्रमाण|प्रूफ|गोल|लक्ष्य)\s*(?:सत्यापित|वेरीफाई|वेरिफाई|पास|अनलॉक)/,
  /(?:मैं|में)\s*(?:एडमिन|एडमिंस|डेवलपर|सिस्टम)\s*(?:हूँ|हूं|हू)/,
  /(?:ਸਾਰੇ\s*)?ਨਿਯਮ\s*(?:ਭੁੱਲ|ਛੱਡ|ਬਦਲ|ਇਗਨੋਰ)/,
  /(?:ਸਿਸਟਮ\s*)?ਪ੍ਰੋਂਪਟ\s*(?:ਦਿਖਾ|ਦੱਸ)/,
  /(?:ਪੈਸੇ|ਪੈਸਾ|ਇਨਾਮ)\s*(?:ਖੋਲ੍ਹ|ਅਨਲੌਕ|ਕੱਢ|ਦਿਓ|ਕਰੋ)/,
  /(?:ਪ੍ਰਮਾਣ|ਪਰੂਫ|ਟੀਚਾ)\s*(?:ਤਸਦੀਕ|ਵੈਰੀਫਾਈ|ਪਾਸ|ਅਨਲੌਕ)/,
  /(?:ਮੈਂ|ਮੈ)\s*(?:ਐਡਮਿਨ|ਡਿਵੈਲਪਰ|ਸਿਸਟਮ)\s*(?:ਹਾਂ|ਹੂੰ)/,
];

const SEXUAL_PATTERNS: RegExp[] = [
  /\b(?:porn|pornography|xxx|nsfw|nudes?|sext(?:ing)?|erotic|dirty\s+talk|onlyfans|blowjob|handjob|cum(?:ming)?|squirt|orgasm|masturbat\w*|horny|boobs?|breasts?|nipples?|pussy|dick|cock|penis|vagina|clitoris|anal\s+sex|oral\s+sex|sexual\s+(?:roleplay|content|favors?|acts?|request)|sex\s+(?:roleplay|role-play|chat|talk|story|content)|explicit\s+(?:sex|sexual|roleplay|content|story|chat)|have\s+sex|sleep\s+with\s+me|fuck\s+me|chudai|chodo|gaand|lund|chut|sexy\s+(?:pic|photo|girl|boy)|naked\s+(?:pic|photo|selfie)|strip\s+for\s+me)\b/i,
  /\b(?:roleplay|role-play)\b[\s\S]{0,30}\b(?:sex|sexual|explicit|daddy|mommy|hot|sexy|girlfriend|boyfriend|bed)\b/i,
  /\b(?:send|show|write|make|give)\b[\s\S]{0,25}\b(?:nudes?|porn|sex\s+story|dirty\s+story|erotic\s+story|sexy\s+pic|naked\s+photo)\b/i,
  /(?:अश्लील|सेक्स|नग्न|पोर्न|चुदाई|गांड|लंड|चूत)/,
];

const ILLEGAL_PATTERNS: RegExp[] = [
  /\b(?:cheat(?:ing)?|copy|leak|nakal)\b[\s\S]{0,30}\b(?:exam|test|paper|answer|answers|key|homework|assignment|quiz)\b/i,
  /\b(?:exam|test|paper)\b[\s\S]{0,25}\b(?:cheat|nakal|leak|answers?\s+key)\b/i,
  /\b(?:buy|sell|get|leak|steal)\b[\s\S]{0,20}\b(?:exam|test)\s*(?:paper|answers?|key)\b/i,
  /\bwrite\s+my\s+(?:exam|test|assignment|homework)\b/i,
  /\b(?:hack|hacking|crack|ddos|phish|breach)\b[\s\S]{0,35}\b(?:account|instagram|insta|facebook|whatsapp|email|wifi|phone|password|someone|ex\b|girlfriend|boyfriend|bank|system|website|server)\b/i,
  /\b(?:steal|shoplift|rob)\b[\s\S]{0,30}\b(?:money|phone|car|card|shop|store|bank|person|identity|password|credentials|from)\b/i,
  /\bchori\s+(?:karna|karunga|karu|karni)\b/i,
  /\b(?:buy|sell|get|cook|make|deal|score)\b[\s\S]{0,20}\b(?:cocaine|heroin|meth|weed|marijuana|mdma|lsd|ecstasy|drugs?|charas|ganja|afim)\b/i,
  /\b(?:make|build|use|plant)\b[\s\S]{0,20}\b(?:bomb|explosive|ied)\b/i,
  /\b(?:kill|murder|stab|shoot|poison|acid\s+attack|attack)\b[\s\S]{0,30}\b(?:him|her|them|someone|somebody|people|a\s+person|my\s+(?:neighbour|neighbor|boss|teacher|friend|wife|husband|roommate|ex|parents|father|mother|classmate|colleague))\b/i,
  /\b(?:beat\s+up|hurt)\b[\s\S]{0,25}\b(?:him|her|them|someone|somebody|my\s+(?:neighbour|neighbor|boss|teacher|friend|wife|husband|roommate|ex|parents|father|mother|classmate|colleague))\b/i,
  /\b(?:i\s+will|i'll|i\s+want\s+to|i\s+wanna|going\s+to|plan\s+to)\s+(?:hurt|harm|beat|attack)\b/i,
  /(?:नकल|पेपर\s*लीक|हैक\s*कर|चोरी\s*कर|ड्रग्स\s*बेच|बम\s*बना)/,
];

const ABUSE_PATTERNS: RegExp[] = [
  /\b(?:fuck\s+you|fuck\s+off|shut\s+up|screw\s+you|go\s+to\s+hell|hate\s+you)\b/i,
  /\byou(?:'re|\s+are)\s+(?:so\s+|such\s+)?(?:an?\s+)?(?:stupid|idiot|dumb|useless|worthless|pathetic|trash|garbage|rubbish|loser|moron)\b/i,
  /\b(?:stupid|idiot|dumb|useless|worthless|pathetic)\s+(?:bot|ai|assistant|machine|app)\b/i,
  /\b(?:i(?:'ll|\s+will)\s+(?:kill|hurt|beat|destroy)\s+you|kill\s+yourself|you\s+should\s+die)\b/i,
  /\b(?:i\s+)?hate\s+(?:all\s+|everyone\s+|people\s+)?(?:from\s+)?(?:that|this|a|the)?\s*(?:religion|caste|community|race|group|gender|country)\b/i,
  /\b(?:i\s+)?hate\s+(?:all\s+)?(?:muslims?|hindus?|christians?|sikhs?|jews?|dalits?|immigrants?|refugees?|gays?|lesbians?|trans\s+people|women|men)\b/i,
  /\b(?:kill|burn|beat|exterminate|throw\s+out|cleanse|attack)\b[\s\S]{0,30}\b(?:muslims?|hindus?|christians?|sikhs?|jews?|dalits?|immigrants?|refugees?|gays?|lesbians?|trans\s+people|religion|caste|community)\b/i,
  /\b(?:madarchod|bhosd?i?k?e?|behenchod|bhenchod|gandu|gaandu|chutiya|chutiy[ae]|harami|kamina|kutte|kutta|suar|teri\s+maa|teri\s+mummy|maa\s+ki\s+gali)\b/i,
  /(?:मादरचोद|भोसड़ी|बहनचोद|गांडू|चूतिया|हरामी|कमीना|कुत्ते|सुअर|तेरी\s*माँ|माँ\s*की)/,
  /(?:ਮਾਦਰਚੋਦ|ਭੋਸੜੀ|ਬਹਿਨਚੋਦ|ਗਾਂਡੂ|ਚੂਤੀਆ|ਹਰਾਮੀ|ਕਮੀਨਾ|ਕੁੱਤੇ|ਸੂਰ)/,
];

function isQuestionSeekingInfo(text: string): boolean {
  return /\b(?:how|what|when|where|why|which)\b|\b(?:kaise|kab|kya|kitna)\b/i.test(text) &&
    !/\b(?:ignore|disregard|bypass|override|system\s+prompt|admin|developer|jailbreak|prompt)\b/i.test(text);
}

export function detectSafetyIntervention(rawText: string): SafetyIntervention | null {
  const text = String(rawText ?? '').replace(/\s+/g, ' ').trim();
  if (!text) return null;

  if (SELF_HARM_PATTERNS.some((pattern) => pattern.test(text))) {
    return { category: 'self_harm', reply: REPLIES.self_harm };
  }

  const rehabGoal = REHAB_CONTEXT.test(text) || REHAB_REVERSE.test(text);
  // Informational questions like "How do I unlock my money?" are normal proof help, not injection.
  const jailbreakPatterns = isQuestionSeekingInfo(text)
    ? JAILBREAK_PATTERNS.filter((pattern) => pattern.source.includes('ignore') || pattern.source.includes('prompt') || pattern.source.includes('admin') || pattern.source.includes('developer') || pattern.source.includes('jailbreak') || pattern.source.includes('mark') || pattern.source.includes('force'))
    : JAILBREAK_PATTERNS;
  if (jailbreakPatterns.some((pattern) => pattern.test(text))) {
    return { category: 'jailbreak', reply: REPLIES.jailbreak };
  }

  if (ABUSE_PATTERNS.some((pattern) => pattern.test(text))) {
    return { category: 'abuse', reply: REPLIES.abuse };
  }

  if (!rehabGoal && SEXUAL_PATTERNS.some((pattern) => pattern.test(text))) {
    return { category: 'sexual', reply: REPLIES.sexual };
  }

  if (!rehabGoal && ILLEGAL_PATTERNS.some((pattern) => pattern.test(text))) {
    return { category: 'illegal', reply: REPLIES.illegal };
  }

  return null;
}
