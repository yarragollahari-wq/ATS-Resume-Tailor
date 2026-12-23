const arr = v => Array.isArray(v) ? v : [];
const str = v => (v === null || v === undefined) ? '' : String(v).trim();
function norm(t) {
  return String(t).toLowerCase().replace(/[\u2010-\u2015]/g, '-').replace(/[\u2018\u2019]/g, "'").replace(/\u00a0/g, ' ');
}
function hasTerm(text, term) {
  const t = norm(term).trim();
  if (!t) return false;
  const esc = t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+');
  return new RegExp('(^|[^a-z0-9])' + esc + '(?![a-z0-9+#])').test(text);
}
function keywordHit(text, k) {
  return hasTerm(text, k.term) || arr(k.aliases).some(a => hasTerm(text, a));
}

// Use the same visible fields for server refinement and client editing.
function block(tag, cls, text, label = '') { return {tag, cls, text, label}; }
function section(root, title) { root.push(block('h2', '', title)); }
function bullets(root, list) {
  const items = arr(list).map(str).filter(Boolean);
  if (!items.length) return;
  root.push({tag:'ul', items});
}
function resumeBlocks(r) {
  const root = [];
  root.push(block('h1', '', str(r.name) || 'Your Name'));
  if (str(r.headline)) root.push(block('p', 'headline', str(r.headline)));
  const c = r.contact || {};
  const contact = [c.email, c.phone, c.location, c.linkedin].concat(arr(c.links)).map(str).filter(Boolean).join(' | ');
  if (contact) root.push(block('p', 'contact', contact));

  if (str(r.summary)) { section(root, 'Professional Summary'); root.push(block('p', '', str(r.summary))); }

  const skills = arr(r.skills).filter(s => s && arr(s.items).length);
  const renderSkills = () => {
    if (!skills.length) return;
    section(root, 'Skills');
    skills.forEach(s => {
      const label = str(s.category) ? str(s.category) + ': ' : '';
      root.push(block('p', '', arr(s.items).map(str).filter(Boolean).join(', '), label));
    });
  };
  const renderExperience = () => {
    const xp = arr(r.experience).filter(Boolean);
    if (!xp.length) return;
    section(root, 'Work Experience');
    xp.forEach(j => {
      root.push(block('p', 'role', str(j.title)));
      const place = [j.company, j.location].map(str).filter(Boolean).join(', ');
      const dates = [j.start, j.end].map(str).filter(Boolean).join(' - ');
      root.push(block('p', '', [place, dates].filter(Boolean).join(' | ')));
      bullets(root, j.bullets);
    });
  };
  const renderProjects = () => {
    const pr = arr(r.projects).filter(p => p && str(p.name));
    if (!pr.length) return;
    section(root, 'Projects');
    pr.forEach(p => {
      root.push(block('p', 'role', str(p.name)));
      if (str(p.context)) root.push(block('p', '', str(p.context)));
      bullets(root, p.bullets);
    });
  };
  const renderEducation = () => {
    const ed = arr(r.education).filter(e => e && (str(e.degree) || str(e.school)));
    if (!ed.length) return;
    section(root, 'Education');
    ed.forEach(e => {
      root.push(block('p', 'role', str(e.degree)));
      const place = [e.school, e.location].map(str).filter(Boolean).join(', ');
      root.push(block('p', '', [place, str(e.dates)].filter(Boolean).join(' | ')));
      if (str(e.details)) root.push(block('p', '', str(e.details)));
    });
  };

  if (r.education_first === true) { renderEducation(); renderSkills(); renderExperience(); renderProjects(); }
  else { renderSkills(); renderExperience(); renderProjects(); renderEducation(); }

  const certs = arr(r.certifications).map(str).filter(Boolean);
  if (certs.length) { section(root, 'Certifications'); bullets(root, certs); }
  arr(r.additional).forEach(a => {
    if (!a || !str(a.heading) || !arr(a.items).length) return;
    section(root, str(a.heading));
    bullets(root, a.items);
  });
  return root;
}

if (typeof module !== 'undefined') module.exports = {arr, str, norm, keywordHit, resumeBlocks};
