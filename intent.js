// Match questions locally. Keep the source indices so replies can open the original entries.
const topics = [
  ['hello', /^(?:hi|hello|hey|안녕(?:하세요|하십니까)?|반가워(?:요)?|하이)(?:[ ,]+(?:there|yg|yeo[ -]?gyeong))?[!?.\s~👋]*$/u],
  ['coauthors', /\b(?:co[ -]?authors?|collaborators?|who.*(?:work|collaborat)\w* with)\b|공동\s*저자|공저자|공동\s*연구|같이 연구|누구.*협업/],
  ['contact', /\b(?:contact|e-?mail|reach|github|connect|get in touch|collaborate|collaboration)\b|연락|메일|깃허브|협업/],
  ['cv', /\b(?:cv|résumé|resume|curriculum vitae)\b|이력서|경력/],
  ['metrics', /\b(?:metrics|citations?|cited|(?:i10|h)[ -]?index|scholar)\b|인용|스칼라|연구 지표/],
  ['courses', /\b(?:courses?|coursework|classes|subjects)\b|과목|수업|강의|수강/],
  ['education', /\b(?:education|academic background|degrees?|majors?|university|college|school|studied|where.*study|did you study|ph\.?d|graduate[ds]?)\b|학력|전공|학위|학교|대학|졸업|학사|석사|박사/],
  ['updates', /\b(?:updates?|milestones|what'?s new|been up to)\b|(?:recent|latest) news[?.!]*$|근황|소식|업데이트|요즘 뭐/],
  ['selected', /\b(?:highlights?|selected|featured|favorite projects?|best work)\b|대표\s*(?:연구|작|논문|프로젝트)|주요\s*(?:연구|성과)/],
  ['travel', /\b(?:travel\w*|trips?|places|visited|photos?|pictures?)\b|여행|사진|방문/],
  ['games', /\b(?:games?|gaming|play(?:ed|ing)?)\b|게임|오락/],
  ['personal', /\b(?:personal|hobby|hobbies|free time|for fun|off duty|outside|spare time)\b|취미|일상|쉬는|여가|연구 말고|연구실 밖/],
];

const aliases = [
  [/시선|안구|아이트래킹/g, 'gaze'], [/인증|식별/g, 'authentication'], [/가상\s*현실|브이알/g, 'vr'],
  [/증강\s*현실/g, 'ar'], [/뉴스|기사/g, 'news'], [/카드/g, 'card'], [/편향|편견/g, 'bias'],
  [/회상/g, 'reminiscence'], [/치매/g, 'dementia'], [/접근성/g, 'accessibility'], [/노인|고령/g, 'seniors'],
  [/청각|난청/g, 'hearing'], [/음악/g, 'music'], [/박물관/g, 'museum'], [/데이터셋/g, 'dataset'],
  [/챗봇/g, 'chatbot'], [/대화형/g, 'conversational'], [/에이전트/g, 'agent'], [/인공지능/g, 'ai'],
];
const ignored = new Set(`about all am an and any are at be by can could did do does for from have how in into is it like
  me more my of on or please recent see show some tell that the there these this to was what when where which who with
  would you your hi hello hey yeo gyeong yeogyeong noh latest currently current interested interests topics focus based
  working work research study studies projects project paper papers publication publications published list share explain
  find know`.split(/\s+/));

function tokens(text) {
  return new Set(text.toLowerCase().replace(/\b(cards|agents|llms|chatbots|datasets)\b/g, word => word.slice(0, -1))
    .match(/[a-z0-9]{2,}/g));
}

function keywords(query) {
  for (const [pattern, word] of aliases) query = query.replace(pattern, ` ${word} `);
  // Split Latin names from Korean particles, e.g. “BIASsist에 대해” and “VR은”.
  return [...tokens(query)].filter(word => !ignored.has(word));
}

function search(query, data, scope) {
  const words = keywords(query);
  if (!words.length) return [];
  const results = [];
  for (const [kind, entries] of [['project', data.projects], ['paper', data.publications]]) {
    if (scope && scope !== kind) continue;
    entries.forEach((item, index) => {
      const fields = [
        item.title,
        [...item.tags, ...(item.categories || [])].join(' '),
        [item.description, item.conference, item.date, item.authors, item.year, item.status].join(' '),
      ].map(tokens);
      let hits = 0;
      let score = 0;
      for (const word of words) {
        const field = fields.findIndex(tokens => tokens.has(word));
        if (field < 0) continue;
        hits++;
        score += 3 - field;
      }
      if (hits) results.push({kind, index, hits, score});
    });
  }
  // Prefer complete matches but allow unknown words in conversational questions.
  results.sort((a, b) => b.hits - a.hits || b.score - a.score);
  return results.filter(row => row.hits === results[0].hits).map(({kind, index}) => ({kind, index}));
}

function followUp(query, { choices = [], items = [] }) {
  const normalize = s => s.toLowerCase().replaceAll('’', "'").replace(/[?.!]+$/, '');
  const q = normalize(query);
  const exact = choices.find(c => normalize(c.text) === q);
  if (exact) return exact;
  if (/^(?:show (?:me )?more|more|next|더|더 보여줘|다음)$/.test(q)) return choices.find(c => c.more);
  if (/^(?:abstract|show (?:me )?the abstract|초록(?: 보여줘)?)$/.test(q)) return choices.find(c => c.topic === 'abstract');
  const ordinal = q.replace(/^(?:tell me about |show me )?(?:the )?/, '')
    .replace(/( one| paper| project|번| 거| 것| 논문| 프로젝트)?( 보여줘| 알려줘)?$/, '');
  const position = [
    /^(?:1|1st|first|첫\s*번째|첫째)$/,
    /^(?:2|2nd|second|두\s*번째|둘째)$/,
    /^(?:3|3rd|third|세\s*번째|셋째)$/,
  ].findIndex(pattern => pattern.test(ordinal));
  return items[position]?.action;
}

export function resolveQuestion(text, data, context = {}) {
  const query = text.normalize('NFKC').toLowerCase().replaceAll('’', "'").trim();
  const choice = followUp(query, context);
  if (choice) return choice;
  for (const [topic, pattern] of topics) {
    if (pattern.test(query)) return {topic};
  }
  const papers = /\b(?:papers?|publications?|published|publish)\b|논문|출판|학술/.test(query);
  const projects = /\b(?:projects?|working on|built|building)\b|프로젝트|작업|개발/.test(query);
  const scope = papers === projects ? null : papers ? 'paper' : 'project';
  const matches = search(query, data, scope);
  if (matches.length) return {topic: 'search', matches};
  if (papers) return {topic: 'publications'};
  if (projects) return {topic: 'projects'};
  if (/^(?:me|about)$|\b(?:yourself|who are|about you|introduce|skills?|background|name|what do you do|lab|gist|advisor|yeo[ -]?gyeong|where (?:do you work|are you based))\b|누구|소개|연구실|지도교수|이름|노여경/.test(query)) return {topic: 'me'};
  if (/\b(?:research|work|portfolio|interests|study)\b|연구|포트폴리오/.test(query)) return {topic: 'selected'};
  return {topic: 'unknown'};
}
