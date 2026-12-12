import {MAX_BYTES, MAX_FILES, renamePlan, makeZip} from './core.mjs';
const $ = id => document.getElementById(id);
let files = [], plan = [], busy = false;
function tell(el, value, error = false) { el.textContent = value; el.classList.toggle('error', error); }
function render() {
  $('empty').hidden = !!files.length;
  $('table').hidden = !files.length;
  $('clear').disabled = busy || !files.length;
  $('download').disabled = true;
  plan = [];
  $('rows').replaceChildren();
  if (!files.length) { $('summary').textContent = 'No files selected.'; return; }
  try {
    plan = renamePlan(files, {pattern:$('pattern').value,start:$('start').valueAsNumber,digits:Number($('digits').value),order:$('order').value});
  } catch (error) { $('summary').textContent = error.message; return; }
  const bad = plan.filter(entry => entry.issue).length;
  $('summary').textContent = `${plan.length} ${plan.length === 1 ? 'file' : 'files'} · ${bad ? `${bad} with naming problems` : 'Ready to download'}`;
  $('download').disabled = busy || !!bad;
  const rows = document.createDocumentFragment();
  for (const {file,filename,issue} of plan) {
    const tr = document.createElement('tr');
    for (const value of [file.name,filename]) {
      const td = document.createElement('td');
      td.textContent = value;
      tr.append(td);
    }
    const status = document.createElement('td');
    const label = document.createElement('span');
    label.textContent = issue || (filename === file.name ? 'Same name' : 'Ready');
    if (issue) label.className = 'tag warn';
    status.append(label);
    tr.append(status);
    rows.append(tr);
  }
  $('rows').append(rows);
}
function pick(source) {
  if (busy) return;
  const selection = Array.from(source);
  tell($('export-status'), '');
  if (selection.length > MAX_FILES || selection.reduce((sum, file) => sum + file.size, 0) > MAX_BYTES) {
    files = [];
    tell($('selection'),'Select up to 500 files, totaling 100 MiB or less.',true);
  } else {
    files = selection;
    const bytes=files.reduce((sum,file) => sum + file.size, 0);
    const size = bytes < 1024 ? `${bytes} B` : bytes < 1048576
      ? `${new Intl.NumberFormat('en',{maximumFractionDigits:1}).format(bytes / 1024)} KiB`
      : `${new Intl.NumberFormat('en',{maximumFractionDigits:1}).format(bytes / 1048576)} MiB`;
    tell($('selection'), files.length ? `${files.length} selected · ${size}` : '');
  }
  render();
}
$('files').addEventListener('change', event => { pick(event.target.files); event.target.value = ''; });
for (const name of ['dragenter','dragover']) $('drop').addEventListener(name, event => {
  if (!event.dataTransfer.types.includes('Files')) return;
  event.preventDefault();
  $('drop').classList.add('drag');
});
$('drop').addEventListener('dragleave',event => { if (!$('drop').contains(event.relatedTarget)) $('drop').classList.remove('drag'); });
$('drop').addEventListener('drop',event => {
  event.preventDefault();
  $('drop').classList.remove('drag');
  if (event.dataTransfer.files.length) pick(event.dataTransfer.files);
});
$('sample').addEventListener('click',() => {
  if (busy) return;
  $('pattern').value='fair_{n}'; $('start').value='1'; $('digits').value='3'; $('order').value='selection';
  pick(['Check-in notes.txt','Volunteer brief.txt','Room inventory.txt'].map(name => new File([`Fictional example: ${name}\n`],name)));
});
$('clear').addEventListener('click',() => pick([]));
for (const id of ['pattern','start','digits','order']) $(id).addEventListener('input', () => { if (!busy) { tell($('export-status'),''); render(); } });
$('download').addEventListener('click',async () => {
  if ($('download').disabled) return;
  const current = plan.slice();
  busy = true;
  for (const id of ['files','sample','pattern','start','digits','order']) $(id).disabled = true;
  render();
  tell($('export-status'),'Preparing your ZIP…');
  try {
    await new Promise(resolve => setTimeout(resolve,30));
    const zip = await makeZip(current);
    const url = URL.createObjectURL(zip);
    const link = document.createElement('a');
    link.href=url; link.download='renamed-files.zip'; document.body.append(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
    tell($('export-status'),'ZIP download started. Your originals are unchanged.');
  } catch (error) { tell($('export-status'), `Could not create ZIP: ${error.message}`, true); }
  finally {
    busy = false;
    for (const id of ['files','sample','pattern','start','digits','order']) $(id).disabled = false;
    render();
  }
});
