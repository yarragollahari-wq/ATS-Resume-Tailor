/* ---------- helpers ---------- */
const $ = id => document.getElementById(id);
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v === null ? (d || '') : v; } catch (e) { return d || ''; } },
  set(k, v) { try { if (v) localStorage.setItem(k, v); else localStorage.removeItem(k); return true; } catch { return false; } }
};
let current = { analysis: null, resume: null, unsupported: [] };

function setStatus(msg, isErr) { $('status').textContent = msg; $('status').className = isErr ? 'err' : ''; }

/* ---------- resume styling (shared by preview and print) ---------- */
const RESUME_CSS = [
  '#resume { font-family: Arial, Helvetica, sans-serif; font-size: 10.5pt; line-height: 1.35; color: #000; }',
  '#resume h1 { font-size: 18pt; margin: 0 0 2pt; text-align: center; }',
  '#resume .headline { text-align: center; font-size: 11pt; font-weight: bold; margin: 0 0 2pt; }',
  '#resume .contact { text-align: center; margin: 0 0 6pt; }',
  '#resume h2 { font-size: 11pt; text-transform: uppercase; border-bottom: 1px solid #000; margin: 10pt 0 4pt; padding-bottom: 1pt; }',
  '#resume p { margin: 0 0 3pt; }',
  '#resume .role { font-weight: bold; margin-top: 6pt; }',
  '#resume ul { margin: 2pt 0 4pt; padding-left: 16pt; }',
  '#resume li { margin-bottom: 2pt; }'
].join('\n');
$('resumeCss').textContent = RESUME_CSS;

function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text !== undefined) n.textContent = text;
  return n;
}

function renderResume(resume) {
  const root = $('resume');
  root.replaceChildren();
  for (const b of resumeBlocks(resume)) {
    const node = el(b.tag, b.cls);
    if (b.items) b.items.forEach(item => node.append(el('li','', item)));
    else {
      if (b.label) node.append(el('strong','', b.label));
      node.append(b.text);
    }
    root.append(node);
  }
}

function scoreResume() {
  const a = current.analysis;
  if (!a) return { missing: [] };
  const text = norm($('resume').innerText);
  const unsupported = arr(current.unsupported).map(u => norm(u).trim());
  let total = 0, got = 0;
  const found = [], missing = [], gaps = [];
  arr(a.keywords).forEach(k => {
    if (!k || !str(k.term)) return;
    const w = k.priority === 'must' ? 3 : 1;
    total += w;
    if (keywordHit(text, k)) { got += w; found.push(k); }
    else if (unsupported.indexOf(norm(k.term).trim()) !== -1) gaps.push(k);
    else missing.push(k);
  });
  const pct = total ? Math.round(100 * got / total) : 0;
  $('scoreNum').textContent = pct + '%';
  const fill = (id, list, cls) => {
    const box = $(id); box.innerHTML = '';
    if (!list.length) box.appendChild(el('span', 'hint', 'None'));
    list.forEach(k => box.appendChild(el('span', 'chip ' + cls, k.term + (k.priority === 'must' ? ' *' : ''))));
  };
  fill('found', found, 'ok'); fill('missing', missing, 'miss'); fill('gaps', gaps, 'gap');

  const knock = $('knock'); knock.innerHTML = '';
  const ko = arr(a.knockouts).map(str).filter(Boolean);
  (ko.length ? ko : ['None listed in the posting']).forEach(k => knock.appendChild(el('li', '', k)));

  const lint = $('lint'); lint.innerHTML = '';
  const words = text.split(/\s+/).filter(Boolean).length;
  const lis = Array.from($('resume').querySelectorAll('li'));
  const withNum = lis.filter(li => /\d/.test(li.textContent)).length;
  const long = lis.filter(li => li.textContent.split(/\s+/).length > 32).length;
  const notes = [];
  notes.push(words + ' words: ' + (words < 350 ? 'thin, add detail to your master resume.' : words > 950 ? 'long, likely over two pages; trim older roles.' : 'good length.'));
  if (lis.length) notes.push(withNum + ' of ' + lis.length + ' bullets contain a number' + (withNum / lis.length < 0.4 ? '. Add real figures to your master resume where you have them.' : '.'));
  if (long) notes.push(long + ' bullet(s) run past about 30 words; shorten them.');
  if (!/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/.test(text)) notes.push('No email address found in the resume.');
  if (!/\d[\d\s().+-]{7,}\d/.test(text)) notes.push('No phone number found in the resume.');
  notes.forEach(n => lint.appendChild(el('li', '', n)));
  $('scoreCard').hidden = false;
  return { pct: pct, missing: missing };
}


/* ---------- export ---------- */
$('btnPdf').onclick = () => window.print();
$('btnTxt').onclick = async () => {
  const text = $('resume').innerText;
  try { await navigator.clipboard.writeText(text); $('editNote').textContent = 'Plain text copied.'; }
  catch (e) { $('editNote').textContent = 'Select the resume text and copy it manually.'; }
};
async function loadLibrary(src) {
  await new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'vendor/' + src;
    script.onload = resolve;
    script.onerror = () => reject(new Error('Word tools unavailable.'));
    document.head.append(script);
  });
}

function wordDocument() {
  const { Document, Paragraph, TextRun, BorderStyle } = window.docx;
  const children = [];
  function paragraph(node) {
    if (['UL','OL'].includes(node.nodeName)) {
      Array.from(node.children).forEach(paragraph);
      return;
    }
    const text = (node.innerText || node.textContent || '').trim();
    if (!text) return;
    const name = node.nodeName === 'H1';
    const heading = node.nodeName === 'H2';
    const role = node.classList?.contains('role');
    const headline = node.classList?.contains('headline');
    const centered = name || headline || node.classList?.contains('contact');
    const bold = Boolean(name || heading || role || headline);
    const runs = [];
    const prefix = node.firstChild?.nodeName === 'STRONG' ? node.firstChild.textContent : '';
    if (prefix && text.startsWith(prefix)) runs.push(new TextRun({text:prefix, bold:true, font:'Arial', size:21}));
    const body = prefix && text.startsWith(prefix) ? text.slice(prefix.length) : text;
    body.split('\n').forEach((line, index) => runs.push(new TextRun({
      text:heading ? line.toUpperCase() : line, font:'Arial', bold, size:name ? 36 : heading || headline ? 22 : 21,
      break:index ? 1 : 0
    })));
    children.push(new Paragraph({
      children:runs, alignment:centered ? 'center' : 'left',
      spacing:{before:heading ? 200 : role ? 120 : 0, after:60, line:270},
      keepNext:Boolean(heading || role),
      bullet:node.nodeName === 'LI' ? {level:0} : undefined,
      border:heading ? {bottom:{style:BorderStyle.SINGLE, size:6, color:'000000',space:1}} : undefined
    }));
  }
  $('resume').childNodes.forEach(paragraph);
  return new Document({creator:'ATS Resume Tailor',sections:[{
    properties:{page:{size:{width:11906,height:16838},margin:{top:864,bottom:864,left:864,right:864}}},
    children
  }]});
}
$('btnDoc').onclick = async () => {
  $('btnDoc').disabled = true;
  try {
    if (!window.docx) await loadLibrary('docx.js');
    const blob = await window.docx.Packer.toBlob(wordDocument());
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = (document.title || 'Resume').replace(/\s+/g, '_') + '.docx';
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    $('editNote').textContent = 'Word file created.';
  } catch {
    $('editNote').textContent = 'Could not create a Word file. Try again or save a PDF.';
  } finally { $('btnDoc').disabled = false; }
};

/* Settings stay on the user's device. The service key stays in Vercel. */
const settings = $('settingsBox');
let remember = store.get('ats_remember', 'yes') === 'yes';
let model = store.get('ats_model');
if (![...$('model').options].some(o => o.value === model)) model = $('model').value;
if (remember) $('master').value = store.get('ats_master');

function count(id) {
  const text = $(id).value.trim();
  const words = text ? text.split(/\s+/).length : 0;
  $(id + 'Count').textContent = words.toLocaleString() + (words === 1 ? ' word' : ' words');
}
function saveMaster() {
  count('master');
  const text = $('master').value;
  const saved = store.set('ats_master', remember ? text : '');
  $('masterMsg').className = '';
  $('masterMsg').textContent = !saved ? 'Browser storage unavailable.' :
    !remember ? 'Saving is off' : text ? 'Saved on this device' : 'Saves on this device';
}
count('jd');
saveMaster();
$('master').oninput = saveMaster;
$('jd').oninput = () => count('jd');
$('settingsBtn').onclick = () => {
  $('model').value = model;
  $('remember').checked = remember;
  settings.showModal();
};
$('closeSettings').onclick = () => settings.close();
settings.onclick = e => {
  if (e.target === settings) {
    const r = settings.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) settings.close();
  }
};
$('settingsForm').onsubmit = e => {
  e.preventDefault();
  model = $('model').value;
  remember = $('remember').checked;
  store.set('ats_model', model);
  store.set('ats_remember', remember ? 'yes' : 'no');
  saveMaster();
  settings.close();
};

/* Local document extraction. Only the resulting text is submitted. */
async function readPdf(file) {
  const reader = await import('./vendor/pdf.min.mjs');
  reader.GlobalWorkerOptions.workerSrc = new URL('./vendor/pdf.worker.min.mjs', document.baseURI).href;
  const pdf = await reader.getDocument({data: await file.arrayBuffer(), isEvalSupported:false}).promise;
  try {
    let text = '';
    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i);
      const content = await page.getTextContent();
      for (const item of content.items) if (item.str) text += item.str + (item.hasEOL ? '\n' : ' ');
      text += '\n';
      page.cleanup();
      if (text.length > 50000) break;
    }
    return text;
  } finally { await pdf.destroy(); }
}
async function readDocx(file) {
  if (!window.mammoth) await loadLibrary('mammoth.browser.min.js');
  return (await mammoth.extractRawText({arrayBuffer: await file.arrayBuffer()})).value;
}
function lockInputs(busy) {
  for (const id of ['go','file','master','jd']) $(id).disabled = busy;
}
async function readFile(file) {
  if (!file || $('file').disabled) return;
  lockInputs(true);
  $('masterMsg').textContent = 'Reading ' + file.name + '…';
  try {
    if (file.size > 10485760) throw new Error('Choose a file smaller than 10 MB.');
    const ext = file.name.split('.').pop().toLowerCase();
    let text;
    if (ext === 'pdf') text = await readPdf(file);
    else if (ext === 'docx') text = await readDocx(file);
    else if (['txt','md'].includes(ext)) text = await file.text();
    else throw new Error('Choose a PDF, DOCX, TXT or MD file.');
    text = text.replace(/[ \t]+/g,' ').replace(/\n{3,}/g,'\n\n').trim();
    if (text.length < 200) throw new Error('Found less than 200 characters. Paste the full text instead.');
    if (text.length > 40000) throw new Error('Shorten the resume to 40,000 characters or fewer.');
    $('master').value = text;
    saveMaster();
    setStatus('');
  } catch (error) {
    $('masterMsg').className = 'err';
    $('masterMsg').textContent = (error.message || 'File unreadable.').slice(0,130) + ' You can also paste text.';
  } finally {
    $('file').value = '';
    lockInputs(false);
  }
}
$('file').onchange = e => readFile(e.target.files[0]);
$('drop').ondragover = e => { e.preventDefault(); $('drop').classList.add('over'); };
$('drop').ondragleave = () => $('drop').classList.remove('over');
$('drop').ondrop = e => {
  e.preventDefault();
  $('drop').classList.remove('over');
  readFile(e.dataTransfer.files[0]);
};

function refreshScore() {
  const {pct} = scoreResume();
  $('reportLink').textContent = pct + '% coverage ↓';
}
$('rescore').onclick = () => {
  refreshScore();
  $('scoreMsg').textContent = 'Updated coverage ' + $('scoreNum').textContent;
};
$('resume').oninput = () => {
  $('scoreMsg').textContent = '';
  $('editNote').textContent = 'Recheck keyword coverage below after editing.';
};
$('resume').onpaste = e => {
  e.preventDefault();
  document.execCommand('insertText', false, e.clipboardData.getData('text/plain'));
};
$('resume').ondrop = e => e.preventDefault();

$('go').onclick = async () => {
  const master = $('master').value.trim(), jd = $('jd').value.trim();
  if (master.length < 200) return setStatus('Add at least 200 characters of resume text.', true);
  if (jd.length < 100) return setStatus('Add at least 100 characters of the job description.', true);
  if (master.length > 40000 || jd.length > 20000) return setStatus('Limit the resume to 40,000 characters and job description to 20,000.', true);
  if (location.protocol === 'file:') return setStatus('Open the deployed Vercel link to generate with the shared key.', true);
  lockInputs(true);
  $('resume').contentEditable = 'false';
  $('go').setAttribute('aria-busy','true');
  $('go').querySelector('span').textContent = 'Tailoring your resume…';
  setStatus('Analyzing the job and checking keywords. Keep this page open.');
  try {
    const response = await fetch('/api/tailor', {
      method: 'POST', headers: {'Content-Type':'application/json'},
      body: JSON.stringify({master, jd, model})
    });
    const data = await response.json().catch(() => null);
    if (!response.ok || !data?.resume || !data.analysis)
      throw new Error(data?.error || 'The resume service is unavailable. Please try again.');
    const {analysis, resume} = data;
    current = {analysis, resume, unsupported: arr(resume.unsupported_keywords).map(str)};
    renderResume(resume);
    $('preview').classList.remove('empty');
    $('blank').hidden = true;
    $('result').hidden = false;
    $('scoreMsg').textContent = '';
    $('editNote').textContent = 'Tap the resume to edit. Check dates, titles and numbers before sending.';
    refreshScore();
    for (const b of document.querySelectorAll('.actions button')) b.disabled = false;
    const title = [resume.name,analysis.job_title,analysis.company].map(str).filter(Boolean).join(' - ');
    document.title = title.replace(/[\\/:*?"<>|]/g, '').trim().slice(0,120) || 'Resume';
    setStatus('');
    $('preview').focus({preventScroll:true});
    $('preview').scrollIntoView({block:'start'});
  } catch (err) {
    setStatus(err instanceof TypeError ? 'Connection failed. Check your network and try again.' : err.message, true);
  } finally {
    lockInputs(false);
    $('resume').contentEditable = 'true';
    $('go').removeAttribute('aria-busy');
    $('go').querySelector('span').textContent = 'Generate tailored resume';
  }
};
