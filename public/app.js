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
  '#resume { font-family: Arial, Helvetica, sans-serif; font-size: 10.5pt; line-height: 1.18; color: #000; }',
  '#resume h1 { font-weight: normal; font-size: 16pt; margin: 0 0 2pt; text-align: center; }',
  '#resume .headline { text-align: center; font-size: 11pt; font-weight: normal; margin: 0 0 2pt; }',
  '#resume .contact { text-align: center; margin: 0 0 6pt; }',
  '#resume h2 { font-weight: normal; font-size: 11pt; text-transform: uppercase; border-bottom: 1px solid #000; margin: 6pt 0 3pt; padding-bottom: 1pt; }',
  '#resume p { margin: 0 0 3pt; }',
  '#resume .role { font-weight: normal; margin-top: 6pt; }',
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
      if (b.label) node.append(el(b.cls==='role'?'strong':'span','', b.label));
      node.append(b.text);
    }
    root.append(node);
  }
}

function scoreResume() {
  const a = current.analysis;
  if (!a) return { missing: [] };
  const text = norm($('resume').innerText.split(String.fromCharCode(10))
    .filter(line=>!line.trim().toLowerCase().startsWith('currently learning (basic)')).join(' '));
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
  notes.push(words + ' words excluding learning skills. Check your final page count before sending.');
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
    const bold = false;
    const runs = [];
    const prefix = node.firstChild?.nodeName === 'STRONG' ? node.firstChild.textContent : '';
    if (prefix && text.startsWith(prefix)) runs.push(new TextRun({text:prefix, bold:true, font:'Arial', size:21}));
    const body = prefix && text.startsWith(prefix) ? text.slice(prefix.length) : text;
    body.split('\n').forEach((line, index) => runs.push(new TextRun({
      text:heading ? line.toUpperCase() : line, font:'Arial', bold, size:name ? 32 : heading || headline ? 22 : 21,
      break:index ? 1 : 0
    })));
    children.push(new Paragraph({
      children:runs, alignment:centered ? 'center' : 'left',
      spacing:{before:heading ? 120 : role ? 80 : 0, after:40, line:240},
      keepNext:Boolean(heading || role),
      bullet:node.nodeName === 'LI' ? {level:0} : undefined,
      border:heading ? {bottom:{style:BorderStyle.SINGLE, size:6, color:'000000',space:1}} : undefined
    }));
  }
  $('resume').childNodes.forEach(paragraph);
  return new Document({creator:'ATS Resume Tailor',sections:[{
    properties:{page:{size:{width:11906,height:16838},margin:{top:1008,bottom:1008,left:1008,right:1008}}},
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
    invalidate();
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

/* Two explicit requests allow time to review the match, with no server session. */
function showPanel(mode) {
  $('preview').classList.toggle('empty',mode==='blank');
  for (const id of ['review','blank','result']) $(id).hidden = id!==mode;
  $('scoreCard').hidden = mode!=='result';
  $('returnDraft').hidden = !current.resume;
  $('preview').querySelector('.actions').hidden = mode==='review';
  $('preview').querySelector('h2').lastChild.textContent = mode==='review'?'Job match':'Resume preview';
  document.querySelectorAll('.actions button').forEach(b=>b.disabled=mode!=='result');
  if (mode!=='blank') {
    $('preview').focus({preventScroll:true});
    $('preview').scrollIntoView({block:'start'});
  }
}
function invalidate() {
  if (!current.analysis) return;
  current = {analysis:null,resume:null,unsupported:[]};
  document.title='ATS Resume Tailor';
  for (const id of ['analysis','questions','learning','resume','prep']) $(id).replaceChildren();
  $('extra').value='';
  $('go').querySelector('span').textContent='Analyze job match';
  setStatus('');
  showPanel('blank');
}
for (const id of ['master','jd']) $(id).addEventListener('input',invalidate);
function list(container, title, items, numbered=false) {
  if (!items.length) return;
  const ul=el(numbered?'ol':'ul');
  items.forEach(item=>ul.append(el('li','',item)));
  container.append(el('h3','',title),ul);
}
function showAnalysis(a) {
  const box=$('analysis');
  box.replaceChildren(el('h2','',[a.job_title,a.company].filter(Boolean).join(' · ')||'Job analysis'),
    el('h3','','Hiring need'),el('p','',a.problem));
  list(box,'Must-have skills',a.must);
  list(box,'Good-to-have skills',a.preferred);
  list(box,'Key responsibilities',a.responsibilities);
  box.append(el('h3','','Important keywords'),el('p','',a.keywords.map(k=>k.term).join(' · ')));
  const table=el('table');
  const header=table.createTHead().insertRow();
  const labels=['JD requirement','Your proof','Match'];
  labels.forEach(t=>header.append(el('th','',t)));
  const tbody=table.createTBody();
  for (const m of a.matches) {
    const row=tbody.insertRow();
    [m.requirement,m.proof||'No evidence provided',m.rating].forEach((v,i)=>{
      const cell=row.insertCell();
      cell.dataset.label=labels[i];
      if (i===2) cell.append(el('span','chip '+({Strong:'ok',Partial:'gap',Missing:'miss'}[v]),v));
      else cell.textContent=v;
    });
  }
  box.append(el('h3','','How your background matches'),table);
  $('questions').replaceChildren();
  a.questions.forEach((q,i)=>{
    const field=el('textarea');
    field.id='question'+i;
    field.maxLength=2000;
    const label=el('label','',(i+1)+'. '+q);
    label.htmlFor=field.id;
    $('questions').append(label,field);
  });
  const learn=$('learning');
  learn.replaceChildren();
  if (a.learning.length) {
    learn.append(el('h3','','Skills you’re learning'),el('p','','Select only skills you have already started studying. These appear separately as basic skills.'));
    a.learning.forEach(skill=>{
      const label=el('label','learnChoice'), input=el('input');
      input.type='checkbox';input.value=skill;
      label.append(input,skill);learn.append(label);
    });
  }
  $('extra').value='';
  $('writeStatus').textContent='';
  showPanel('review');
}
function showPrep(data) {
  const prep=$('prep');
  prep.replaceChildren(el('h2','','Interview prep'));
  list(prep,'Questions about your resume',data.interview,true);
  for (const g of data.gaps) prep.append(el('h3','',g.requirement),el('p','',g.advice));
  for (const s of data.study) {
    const d=el('details');
    d.append(el('summary','',s.skill+' · Basic'),el('p','',s.basics));
    list(d,'3-day study plan',s.days,true);
    d.append(el('h3','','Mini project'),el('p','',s.project));
    for (const q of s.qa) d.append(el('h3','',q.question),el('p','',q.answer));
    d.append(el('h3','','How well do you know this?'),el('p','',s.reply));
    prep.append(d);
  }
}
function checkFit() {
  // Measure A4 at print size, independently of the mobile preview width.
  if (!current.resume || $('result').hidden) return;
  const sample=$('resume').cloneNode(true);
  sample.removeAttribute('contenteditable');
  sample.setAttribute('aria-hidden','true');
  sample.id='printMeasure';
  const css=el('style','',RESUME_CSS.replaceAll('#resume','#printMeasure'));
  document.body.append(css,sample);
  const max=current.resume.eight_plus===true?2:1;
  const tooLong=sample.offsetHeight > (297/25.4-1.4)*96*max;
  sample.remove();css.remove();
  $('fit').className=tooLong?'err':'';
  $('fit').textContent=(tooLong?'Shorten the draft. It may exceed ':'Page target · ')+max+
    (max===1?' page.':' pages.')+' Verify the final layout in Word or print preview.';
}
$('resume').addEventListener('input',checkFit);
$('revisit').onclick=()=>showPanel('review');
$('returnDraft').onclick=()=>showPanel('result');
async function request(stage,fields={}) {
  const response=await fetch('/api/tailor',{
    method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({stage,master:$('master').value.trim(),jd:$('jd').value.trim(),model,...fields})
  });
  const data=await response.json().catch(()=>null);
  if (!response.ok || !data || data.error) throw new Error(data?.error||'Service unavailable. Retry this step.');
  return data;
}
function busy(stage,on) {
  lockInputs(on);
  $('settingsBtn').disabled=on;
  $('returnDraft').disabled=on;
  for (const x of $('follow').elements) x.disabled=on;
  const button=stage==='write'?$('write'):$('go');
  button.setAttribute('aria-busy',String(on));
  $('go').querySelector('span').textContent=on&&stage==='analyze'?'Analyzing…':current.analysis?'Review job match':'Analyze job match';
  $('write').textContent=on&&stage==='write'?'Writing your resume…':'Generate tailored resume';
}
$('go').onclick=async()=>{
  if (current.analysis) return showPanel('review');
  if ($('master').value.trim().length<200) return setStatus('Add at least 200 characters of resume text.',true);
  if ($('jd').value.trim().length<100) return setStatus('Add at least 100 characters of the job description.',true);
  if (location.protocol==='file:') return setStatus('Open the deployed Vercel link to analyze your resume.',true);
  busy('analyze',true);
  setStatus('Comparing your experience with the job requirements…');
  try {
    const {analysis}=await request('analyze');
    if (!analysis?.matches?.length) throw new Error('Check that the updated API is deployed.');
    showAnalysis(analysis);
    current.analysis=analysis;
    setStatus('');
  } catch (e) {setStatus(e.message,true);}
  finally {busy('analyze',false);}
};
$('follow').onsubmit=async e=>{
  e.preventDefault();
  const analysis=current.analysis;
  if (!analysis || $('write').disabled) return;
  const answers=analysis.questions.map((question,i)=>({question,answer:$('question'+i).value.trim()}));
  const learning=Array.from($('learning').querySelectorAll('input:checked'),c=>c.value);
  busy('write',true);
  $('writeStatus').className='';
  $('writeStatus').textContent='Preparing your resume and interview notes…';
  try {
    const data=await request('write',{answers,learning,extra:$('extra').value.trim()});
    const resume=data.resume;
    if (!resume || !data.interview) throw new Error('No draft returned. Retry this step.');
    current={analysis,resume,unsupported:arr(resume.unsupported_keywords).map(str)};
    renderResume(resume);
    showPrep(data);
    $('scoreMsg').textContent='';
    $('editNote').textContent='Tap the resume to edit. Check every claim before sending.';
    $('writeStatus').textContent='';
    document.title=[resume.name,analysis.job_title,analysis.company].map(str).filter(Boolean).join(' - ').replace(/[\\/:*?"<>|]/g,'').trim().slice(0,120)||'Resume';
    showPanel('result');
    refreshScore();
    checkFit();
  } catch (e) {
    $('writeStatus').className='err';
    $('writeStatus').textContent=e.message;
  } finally {busy('write',false);}
};
