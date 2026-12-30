// A reply is a short sequence of messages followed by the next possible questions.
// Keep requests as data so paging and follow-ups also work as typed messages.
export const prompts = {
  me: 'Tell me about yourself',
  projects: 'What are you working on?',
  publications: 'Can I see your papers?',
  personal: 'What do you do for fun?',
  contact: 'How can I reach you?',
  cv: 'Can I see your CV?',
  education: 'Where did you study?',
  courses: 'Which courses did you take?',
  updates: 'What’s new?',
  coauthors: 'Who are your coauthors?',
  metrics: 'Citation counts?',
  games: 'What games have you played?',
  travel: 'Show me your travel photos',
  selected: 'Show me your research highlights',
  projectTopics: 'Find projects by topic',
  paperTopics: 'Find papers by topic',
};
export const welcome = ['me', 'projects', 'publications', 'personal', 'contact'];
const request = (topic, text = prompts[topic], fields = {}) => ({ topic, text, ...fields });
const reply = (messages, ...choices) => ({
  messages,
  choices: choices.map(choice => typeof choice === 'string' ? request(choice) : choice),
});
const links = (...entries) => ({ links: entries.filter(([, href]) => /^https?:\/\/|^mailto:/.test(href)) });
const resources = item => links(['Paper', item.doi || item.paper], ['Poster', item.poster],
  ['Dataset', item.data || item.figshare], ['GitHub', item.github], ['Video', item.demo], ['More', item.article]);
const group = (label, lines) => ({ label, lines });
const titles = ['Card news production', 'Gaze-based identification in VR', 'BIASsist', 'Reminiscence conversations'];
const pick = (kind, index) => ({ kind, index });
const all = (items, kind) => items.map((_, index) => pick(kind, index));

function entry(data, { kind, index }) {
  if (kind === 'project') {
    const p = data.projects[index];
    return { title: p.title.trim(), image: p.image, meta: p.year, body: p.description, tags: p.tags, ...resources(p) };
  }
  if (kind === 'selected') {
    const p = data.selected[index];
    return { title: titles[index], image: p.image, meta: p.conference, body: p.paper.trim(),
      tags: p.tags, abstract: p.abstract.trim(), ...links(['Paper', p.link]) };
  }
  const p = data.publications[index];
  const highlight = data.selected.find(item => item.link === p.doi);
  return { title: p.title, meta: p.conference, body: p.authors, tags: [p.date, ...p.tags],
    abstract: highlight?.abstract.trim(), image: highlight?.image, ...resources(p) };
}

function results(data, query, matches, introduction, followUps) {
  const start = query.offset || 0;
  const page = matches.slice(start, start + 3);
  const next = start + page.length;
  const choices = [...followUps];
  if (next < matches.length) {
    choices.unshift({ ...query, offset: next, text: 'Show me more', more: true });
  }
  const intro = !start ? introduction : page.length === 1 ? 'Here’s the last one.' : `Here are the next ${page.length}.`;
  const items = page.map(row => {
    const { title, meta, image } = entry(data, row);
    const text = `Tell me about “${title}”`;
    return { title, meta, image, action: request('detail', text, { row, continuation: choices.find(c => c.more) }) };
  });
  return reply([intro, { items }], ...choices);
}

export function getReply(query, data) {
  const { topic, filter, offset = 0 } = query;
  const { projects, publications, selected, games, travels, updates, common } = data;
  const socials = Object.fromEntries(common.socials.map(s => [s.type, s.link]));
  const scholar = ['Google Scholar', socials.google_scholar];
  switch (topic) {
    case 'hello':
      return reply(['Hi! 👋 I’m Yeo-Gyeong’s portfolio bot. What are you curious about?'], ...welcome);
    case 'me':
      return reply([
        'I’m part of the Soft Computing & Interaction Lab at GIST in South Korea. My advisor is Prof. Jin-Hyuk Hong.',
        'I study human–computer interaction. Lately I’ve been exploring how a chatbot can help older adults recall and share their memories.',
        { audio: common.audioFile, title: 'Hear my name' },
        links(['My lab', 'https://iit.gist.ac.kr/sci/index.do'], ['My advisor', data.coauthors[0].url], scholar),
      ], 'selected', 'education', 'updates', 'cv');
    case 'contact':
      return reply(['The best way to reach me is by email. I’d love to hear what you’re working on!',
        links([socials.mail.slice(7), socials.mail]), links(['GitHub', socials.github], scholar)], 'cv', 'projects');
    case 'cv':
      return reply(['Here’s my CV. You can also ask me about my studies or the people I work with.',
        links(['Yeo-Gyeong Noh · CV', socials.curriculum_vitae])], 'education', 'coauthors', 'contact');
    case 'education':
      return reply(['I studied computer science at Handong and moved to GIST for graduate school.',
        ...data.education.map(e => group(e.date, [`${e.degree} · ${e.major}`]))], 'courses', 'cv');
    case 'courses': {
      const courses = filter === 'Computer science' ? data.courses : data.hciCourses;
      const other = filter === 'Computer science' ? 'Human–computer interaction' : 'Computer science';
      const choices = [request('courses', `What about ${other.toLowerCase()}?`, { filter: other }), 'education'];
      if (offset + 6 < courses.length) choices.unshift(request('courses', 'Show me more', { filter, offset: offset + 6, more: true }));
      return reply([group(filter || 'Human–computer interaction', courses.slice(offset, offset + 6))], ...choices);
    }
    case 'updates': {
      const year = updates[offset];
      const choices = ['publications', 'projects'];
      if (updates[offset + 1]) choices.unshift(request('updates', `What happened in ${updates[offset + 1].year}?`, { offset: offset + 1, more: true }));
      return reply(year.items.map(item => {
        const paper = publications.find(p => p.index === item.publicationIndex);
        return { ...group(`${item.date} ${year.year}`, [item.text]), ...links(['Read paper', paper?.doi]) };
      }), ...choices);
    }
    case 'projects': {
      const matches = all(projects, 'project').filter(({ index }) => !filter ||
        projects[index].categories.includes(filter) || projects[index].status === filter);
      const intro = filter ? 'Tap a project to see what we built.' :
        'I’m working on Joy, a chatbot for sharing memories, and a tool that turns news articles into cards. Tap a project to hear more.';
      return results(data, query, matches, intro, ['projectTopics', 'publications']);
    }
    case 'projectTopics':
      return reply(['Which projects would you like to see?'],
        ...['ongoing', 'previous', ...new Set(projects.flatMap(p => p.categories))].map(filter =>
          request('projects', filter === 'ongoing' ? 'Ongoing projects' : filter === 'previous' ? 'Previous projects' : filter, { filter })));
    case 'selected':
      return results(data, query, all(selected, 'selected'),
        'Here are a few studies I’ve worked on. Pick one for the abstract and paper.', ['projects', 'publications']);
    case 'publications': {
      const matches = all(publications, 'paper').reverse().filter(({ index }) => !filter ||
        data.topics.find(t => t.tab === filter)?.articles.includes(Number(publications[index].index)));
      return results(data, query, matches, filter ? 'Here’s what I’ve published on that topic.' :
        'Here’s my latest work. Tap a title for authors and links.', ['paperTopics', 'metrics', 'coauthors']);
    }
    case 'paperTopics':
      return reply(['What would you like to read about?'],
        ...data.topics.map(t => request('publications', t.tab === 'All' ? 'All publications' : t.tab, { filter: t.tab })));
    case 'search':
      if (query.matches.length === 1) return getReply({ topic: 'detail', row: query.matches[0] }, data);
      return results(data, query, query.matches, query.korean ? '관련된 연구를 찾았어요. 궁금한 항목을 눌러 보세요.' :
        'These are the closest matches I found in my work. Which one should we look at?', ['projects', 'publications']);
    case 'detail': {
      const item = entry(data, query.row);
      const choices = ['projects', 'publications'];
      if (query.continuation) choices.unshift(query.continuation);
      if (item.abstract) choices.unshift(request('abstract', 'Can I read the abstract?', { row: query.row, continuation: query.continuation }));
      return reply([{ detail: item }], ...choices);
    }
    case 'abstract':
      return reply([entry(data, query.row).abstract], query.continuation || 'publications', 'coauthors');
    case 'metrics': {
      const { citations, hIndex, i10Index } = data.metrics.metrics;
      return reply([`My Google Scholar profile shows ${citations.all} citations, an h-index of ${hIndex.all} and an i10-index of ${i10Index.all}.`,
        links(scholar)], 'publications', 'coauthors');
    }
    case 'coauthors':
      return reply(['I’ve written papers with these researchers. Tap a name for their profile.',
        links(...data.coauthors.map(person => [person.name, person.url]))], 'publications', 'contact');
    case 'personal':
      return reply(['I like traveling and playing games 🎮', 'I’ve been to Barcelona for CHI and played my way through several Zelda games.',
        { photos: travels.slice(0, 3), album: travels }], 'travel', 'games');
    case 'travel': {
      const album = travels.filter(place => !filter || filter === place.region);
      const choices = [...new Set(travels.map(p => p.region))].filter(r => r !== filter)
        .map(region => request('travel', `Show me ${region}`, { filter: region }));
      if (offset + 4 < album.length) choices.unshift(request('travel', 'More photos', { filter, offset: offset + 4, more: true }));
      return reply([filter ? `Here are photos from ${filter}.` : 'Here are a few photos from my trips. Tap one to flip through the album.',
        { photos: album.slice(offset, offset + 4), album }], ...choices, 'games');
    }
    case 'games': {
      const groups = [...new Set(games.map(([, , category]) => category))];
      const picks = games.filter(([, , category]) => !filter || category === filter);
      return reply([group(filter || 'Games I’ve finished', picks.slice(0, filter ? picks.length : 5).map(([icon, name]) => `${icon}  ${name}`))],
        ...groups.filter(category => category !== filter).map(category => request('games', category, { filter: category })), 'travel');
    }
    default:
      return reply([query.korean ? '포트폴리오에서 관련 내용을 찾지 못했어요. “뉴스 편향”이나 “시선 인증”처럼 주제를 물어보세요.' :
        'I couldn’t find that in my portfolio. Try a topic like “news bias” or “VR”, or pick a question below.'], ...welcome);
  }
}

// Destinations are relative to the portfolio root, including a GitHub Pages project prefix.
export function pageLink(query, data) {
  const { topic, row } = query;
  if (row?.kind === 'project') return ['View in Projects', `projects/#project-${row.index}`];
  if (row?.kind === 'paper') return ['View in Publications', `publications/#paper-${data.publications[row.index].index}`];
  if (row?.kind === 'selected') return ['Selected work', 'profile/#selected-work'];
  switch (topic) {
    case 'me': case 'cv': return ['Full profile', 'profile/'];
    case 'courses': case 'education': return ['Education', 'profile/#education'];
    case 'updates': return ['All updates', 'profile/#updates'];
    case 'selected': return ['Selected work', 'profile/#selected-work'];
    case 'projects': case 'projectTopics': return ['All projects', 'projects/'];
    case 'publications': case 'paperTopics': case 'metrics': return ['All publications', 'publications/'];
    case 'coauthors': return ['All co-authors', 'publications/#coauthors'];
    case 'personal': case 'travel': return ['Travel gallery', 'personal/#travel'];
    case 'games': return ['All games', 'personal/#games'];
    case 'search': {
      if (query.matches.length === 1) return pageLink({ row: query.matches[0] }, data);
      return query.matches[0].kind === 'paper' ? ['All publications', 'publications/'] : ['All projects', 'projects/'];
    }
  }
}
