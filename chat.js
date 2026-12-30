(() => {
  const root = document.querySelector('.chat-site');
  if (!root) return;
  const portfolio = JSON.parse(document.getElementById('site-data').textContent);
  const basePath = document.body.dataset.base;
  const page = document.body.dataset.page;
  const welcome = root.querySelector('.chat-welcome');
  const conversation = root.querySelector('.chat-conversation');
  const routeContent = root.querySelector('.chat-route-content');
  const answer = root.querySelector('#chat-answer');
  const question = root.querySelector('.chat-question');
  const input = root.querySelector('#portfolio-question');
  const form = root.querySelector('form');
  const status = root.querySelector('#chat-status');
  const make = (tag, text, className) => {
    const node = document.createElement(tag);
    if (text) node.textContent = text;
    if (className) node.className = className;
    return node;
  };
  function link(label, url) {
    const a = make('a', label);
    a.href = url;
    if (/^https?:/.test(url)) { a.target = '_blank'; a.rel = 'noopener noreferrer'; }
    return a;
  }
  function openAnswer(text, keepRoute = false) {
    welcome.hidden = true;
    conversation.hidden = false;
    routeContent.hidden = !keepRoute;
    question.textContent = text;
    answer.replaceChildren();
    root.classList.add('has-conversation');
    requestAnimationFrame(() => conversation.scrollIntoView({behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth', block:'start'}));
    status.textContent = 'Portfolio response updated.';
  }
  function topic(key, customQuestion) {
    const questions = {me:'Tell me about yourself.', projects:'What projects are you working on?', publications:'Can I see your research papers?', personal:'What do you do outside the lab?', cv:'Can I see your CV?', contact:'How can I reach you?'};
    const route = key === 'me' ? 'about' : key;
    if (['about','projects','publications','personal'].includes(route)) {
      if (route !== page) { window.location.href = `${basePath}${route}/?topic=${encodeURIComponent(key)}`; return; }
      openAnswer(customQuestion || questions[key], true);
      return;
    }
    openAnswer(customQuestion || questions[key]);
    if (key === 'contact') {
      answer.append(make('h2', 'Let’s connect.'), make('p', 'For research conversations, collaborations, or a quick hello, you can reach me here.'));
      const links = make('div', '', 'chat-answer-links');
      const email = portfolio.common.socials[2].link;
      links.append(link(email.replace('mailto:',''), email), link('Google Scholar ↗', portfolio.common.socials[1].link), link('GitHub ↗', portfolio.common.github));
      answer.append(links);
    } else if (key === 'cv') {
      answer.append(make('h2', 'My academic path.'), make('p', 'I’m a Ph.D. student at GIST, working on human–computer interaction.'));
      for (const item of portfolio.education) {
        const row = make('div', '', 'chat-education-row');
        row.append(make('small', item.date), make('strong', item.degree), make('p', item.major));
        answer.append(row);
      }
      const links = make('div','','chat-answer-links');
      links.append(link('Open curriculum vitae ↗', portfolio.common.socials[0].link));
      answer.append(links);
    }
  }
  function search(text) {
    const q = text.toLocaleLowerCase().normalize('NFKC');
    if (/^(hi|hello|hey|안녕)[!.\s]*$/.test(q)) {
      openAnswer(text); answer.append(make('h2','Hello, nice to meet you!'),make('p','I’m Yeo-Gyeong, an HCI researcher at GIST. Explore my projects, read my papers, or get to know a little of life outside the lab using the questions below.')); return;
    }
    if (/연락|이메일|메일|contact|email|reach/.test(q)) return topic('contact',text);
    if (/이력|학력|resume|\bcv\b|education/.test(q)) return topic('cv',text);
    if (/여행|게임|취미|personal|travel|game|hobb/.test(q)) return topic('personal',text);
    if (/누구|자기소개|소개해|yourself|who are|about you|skills/.test(q)) return topic('me',text);
    const tokens = q.split(/[^\p{L}\p{N}]+/u).filter(w=>w.length > 1 && !['what','your','about','the','are','you','tell','show','please','me','can','work','research','papers','projects','있어','알려줘','논문','연구'].includes(w));
    const aliases = [['시선','gaze'],['인증','authentication'],['뉴스','news'],['편향','bias'],['회상','reminiscence'],['치매','dementia'],['접근성','accessibility'],['노인','senior']];
    for (const [ko,en] of aliases) if (q.includes(ko)) tokens.push(en);
    const entries = [...portfolio.projects.map(p=>({title:p.title,description:p.description,meta:p.year,tags:p.tags,url:p.paper||p.github||p.demo,kind:'Project'})),...portfolio.publications.map(p=>({title:p.title,description:p.authors,meta:p.conference,tags:p.keywords||[],url:p.doi||p.link||p.paper,kind:'Publication'}))];
    const matches = tokens.length ? entries.map(item=>({item,score:tokens.reduce((n,token)=>n+(`${item.title} ${item.description} ${item.tags.join(' ')}`.toLowerCase().includes(token)?1:0),0)})).filter(m=>m.score).sort((a,b)=>b.score-a.score).slice(0,5) : [];
    if (!matches.length && /논문|paper|publication/.test(q)) return topic('publications',text);
    if (!matches.length && /프로젝트|project/.test(q)) return topic('projects',text);
    openAnswer(text);
    if (!matches.length) {
      answer.append(make('h2','Let’s find the right page.'),make('p','I couldn’t find a matching entry in my portfolio. Try a topic like “news bias”, “VR”, or “reminiscence”, or choose a quick question below.'));
      return;
    }
    answer.append(make('p','Here are the closest matches from my published portfolio.'));
    const list = make('div','','chat-matches');
    for (const {item} of matches) {
      const card=make('article','','chat-match');
      card.append(make('small',`${item.kind} · ${item.meta}`),make('h2',item.title.trim()),make('p',item.description));
      if (item.url && /^https?:/.test(item.url)) card.append(link('Read more ↗',item.url));
      list.append(card);
    }
    answer.append(list);
  }
  root.querySelectorAll('[data-chat-topic]').forEach(button=>button.addEventListener('click',()=>topic(button.dataset.chatTopic)));
  root.querySelector('[data-chat-reset]').addEventListener('click',()=> {
    if (page !== 'about') { window.location.href = `${basePath}about/`; return; }
    conversation.hidden=true;welcome.hidden=false;answer.replaceChildren();input.value='';form.querySelector('button').disabled=true;root.classList.remove('has-conversation');history.replaceState(null,'',location.pathname);window.scrollTo({top:0,behavior:'smooth'});
  });
  input.addEventListener('input',()=>{form.querySelector('button').disabled=!input.value.trim();});
  form.addEventListener('submit',event=>{event.preventDefault();const text=input.value.trim();if(!text)return;search(text);input.value='';form.querySelector('button').disabled=true;});
  const quickToggle=root.querySelector('.chat-quick-toggle');
  quickToggle.addEventListener('click',()=>{const expanded=quickToggle.getAttribute('aria-expanded')==='true';quickToggle.setAttribute('aria-expanded',String(!expanded));root.querySelector('#chat-quick').hidden=expanded;quickToggle.querySelector('span').textContent=expanded?'Show quick questions':'Hide quick questions';});
  if (new URLSearchParams(location.search).get('topic')==='me' && page==='about') topic('me');
  if (page!=='about') root.classList.add('has-conversation');
})();
