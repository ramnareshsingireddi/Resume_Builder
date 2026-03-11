/* ResumeAI - Main Script */

/* INDEX PAGE */
(function indexPage() {
  var dropZone   = document.getElementById('dropZone');
  var fileInput  = document.getElementById('resumeFile');
  var fileName   = document.getElementById('fileName');
  var uploadBtn  = document.getElementById('uploadBtn');
  var uploadForm = document.getElementById('uploadForm');
  if (!dropZone) return;

  fileInput.addEventListener('change', function() {
    if (fileInput.files.length > 0) fileName.textContent = fileInput.files[0].name;
  });
  dropZone.addEventListener('click', function() { fileInput.click(); });
  dropZone.addEventListener('dragover', function(e) { e.preventDefault(); dropZone.classList.add('drag-over'); });
  dropZone.addEventListener('dragleave', function() { dropZone.classList.remove('drag-over'); });
  dropZone.addEventListener('drop', function(e) {
    e.preventDefault();
    dropZone.classList.remove('drag-over');
    var files = e.dataTransfer.files;
    if (files.length > 0 && files[0].type === 'application/pdf') {
      var dt = new DataTransfer();
      dt.items.add(files[0]);
      fileInput.files = dt.files;
      fileName.textContent = files[0].name;
    } else {
      alert('Please drop a PDF file.');
    }
  });
  uploadForm.addEventListener('submit', function() {
    var btnText    = uploadBtn.querySelector('.btn-text');
    var btnSpinner = uploadBtn.querySelector('.btn-spinner');
    if (btnText)    btnText.classList.add('d-none');
    if (btnSpinner) btnSpinner.classList.remove('d-none');
    uploadBtn.disabled = true;
  });
})();


/* EDITOR PAGE */
(function editorPage() {
  if (!document.getElementById('saveBtn')) return;

  function val(id) {
    var el = document.getElementById(id);
    return el ? el.value.trim() : '';
  }

  function collectResumeData() {
    var skills = [];
    document.querySelectorAll('.skill-input').forEach(function(i) {
      if (i.value.trim()) skills.push(i.value.trim());
    });

    var work_experience = [];
    document.querySelectorAll('.experience-item').forEach(function(item) {
      var resps = [];
      var ta = item.querySelector('[data-field="responsibilities"]');
      if (ta) {
        ta.value.split('\n').forEach(function(l) {
          var clean = l.replace(/^[*-]\s*/, '').trim();
          if (clean) resps.push(clean);
        });
      }
      work_experience.push({
        title:    item.querySelector('[data-field="title"]') ? item.querySelector('[data-field="title"]').value.trim() : '',
        company:  item.querySelector('[data-field="company"]') ? item.querySelector('[data-field="company"]').value.trim() : '',
        duration: item.querySelector('[data-field="duration"]') ? item.querySelector('[data-field="duration"]').value.trim() : '',
        responsibilities: resps
      });
    });

    var education = [];
    document.querySelectorAll('.education-item').forEach(function(item) {
      education.push({
        degree:      item.querySelector('[data-field="degree"]') ? item.querySelector('[data-field="degree"]').value.trim() : '',
        institution: item.querySelector('[data-field="institution"]') ? item.querySelector('[data-field="institution"]').value.trim() : '',
        year:        item.querySelector('[data-field="year"]') ? item.querySelector('[data-field="year"]').value.trim() : '',
        gpa:         item.querySelector('[data-field="gpa"]') ? item.querySelector('[data-field="gpa"]').value.trim() : ''
      });
    });

    var projects = [];
    document.querySelectorAll('.project-item').forEach(function(item) {
      var techs = [];
      var techEl = item.querySelector('[data-field="technologies"]');
      if (techEl) {
        techEl.value.split(',').forEach(function(t) { if (t.trim()) techs.push(t.trim()); });
      }
      projects.push({
        name:         item.querySelector('[data-field="name"]') ? item.querySelector('[data-field="name"]').value.trim() : '',
        description:  item.querySelector('[data-field="description"]') ? item.querySelector('[data-field="description"]').value.trim() : '',
        technologies: techs
      });
    });

    var certifications = [];
    document.querySelectorAll('#certifications-container input').forEach(function(i) {
      if (i.value.trim()) certifications.push(i.value.trim());
    });

    return {
      name: val('f-name'), email: val('f-email'), phone: val('f-phone'),
      linkedin: val('f-linkedin'), summary: val('f-summary'),
      skills: skills, work_experience: work_experience,
      education: education, projects: projects, certifications: certifications
    };
  }

  function showStatus(msg, type) {
    var bar = document.getElementById('statusBar');
    if (!bar) return;
    bar.textContent = msg;
    bar.className = 'status-bar ' + (type || 'info') + ' mb-3';
    bar.classList.remove('d-none');
    setTimeout(function() { bar.classList.add('d-none'); }, 4000);
  }

  /* Save */
  document.getElementById('saveBtn').addEventListener('click', async function() {
    var btn = document.getElementById('saveBtn');
    btn.disabled = true; btn.textContent = 'Saving...';
    try {
      var res  = await fetch('/save', { method: 'POST', headers: {'Content-Type':'application/json'}, body: JSON.stringify(collectResumeData()) });
      var json = await res.json();
      showStatus(json.success ? 'Changes saved!' : 'Error: ' + json.error, json.success ? 'success' : 'error');
    } catch(e) { showStatus('Network error: ' + e.message, 'error'); }
    finally { btn.disabled = false; btn.textContent = 'Save Changes'; }
  });

  /* Generate */
  async function doGenerate(style) {
    var resumeData = collectResumeData();
    await fetch('/save', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify(resumeData) });
    showStatus('AI is generating your resume... (20-40s)', 'info');
    var res  = await fetch('/generate-template', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({style: style}) });
    var json = await res.json();
    if (!json.success) { showStatus('Error: ' + (json.error || 'Generation failed'), 'error'); return false; }
    sessionStorage.setItem('generated_html', json.html);
    sessionStorage.setItem('candidate_name', resumeData.name || 'resume');
    showStatus('Template generated! Opening preview...', 'success');
    window.location.href = '/preview';
    return true;
  }

  var panelBtn = document.getElementById('generateBtnPanel');
  if (panelBtn) {
    panelBtn.addEventListener('click', async function() {
      var style = document.getElementById('styleSelect').value;
      panelBtn.querySelector('.btn-text').classList.add('d-none');
      panelBtn.querySelector('.spinner-text').classList.remove('d-none');
      panelBtn.disabled = true;
      try { await doGenerate(style); } catch(e) { showStatus('Error: ' + e.message, 'error'); }
      panelBtn.querySelector('.btn-text').classList.remove('d-none');
      panelBtn.querySelector('.spinner-text').classList.add('d-none');
      panelBtn.disabled = false;
    });
  }

  var modalGenBtn = document.getElementById('generateModalBtn');
  if (modalGenBtn) {
    modalGenBtn.addEventListener('click', async function() {
      var style = document.getElementById('styleSelectModal').value;
      var modal = bootstrap.Modal.getInstance(document.getElementById('styleModal'));
      if (modal) modal.hide();
      document.getElementById('loadingOverlay').classList.remove('d-none');
      try { await doGenerate(style); } catch(e) { showStatus('Error: ' + e.message, 'error'); }
      document.getElementById('loadingOverlay').classList.add('d-none');
    });
  }

  /* AI Improve */
  document.querySelectorAll('.btn-ai-improve').forEach(function(btn) {
    btn.addEventListener('click', async function() {
      var section  = btn.dataset.section;
      var targetId = btn.dataset.target;
      var expIdx   = btn.dataset.targetExp;
      var content  = '';
      if (targetId && document.getElementById(targetId)) {
        content = document.getElementById(targetId).value;
      } else if (expIdx !== undefined) {
        var items = document.querySelectorAll('.experience-item');
        var item  = items[parseInt(expIdx)];
        if (item) { var ta = item.querySelector('[data-field="responsibilities"]'); if (ta) content = ta.value; }
      }
      if (!content.trim()) { showStatus('Nothing to improve - add content first.', 'info'); return; }
      btn.disabled = true; btn.textContent = 'Improving...';
      try {
        var res  = await fetch('/improve-section', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({section: section, content: content}) });
        var json = await res.json();
        if (json.success) {
          if (targetId && document.getElementById(targetId)) { document.getElementById(targetId).value = json.improved; }
          else if (expIdx !== undefined) {
            var items2 = document.querySelectorAll('.experience-item');
            var item2  = items2[parseInt(expIdx)];
            if (item2) { var ta2 = item2.querySelector('[data-field="responsibilities"]'); if (ta2) ta2.value = json.improved; }
          }
          showStatus('Section improved!', 'success');
        } else { showStatus('Error: ' + json.error, 'error'); }
      } catch(e) { showStatus('Error: ' + e.message, 'error'); }
      finally { btn.disabled = false; btn.textContent = 'AI Improve'; }
    });
  });

  /* Completeness */
  function updateCompleteness() {
    var d = collectResumeData();
    var checks = [
      d.name, d.email, d.phone, d.summary,
      d.skills.length > 0 ? 'ok' : '',
      d.work_experience.length > 0 ? 'ok' : '',
      d.education.length > 0 ? 'ok' : '',
      (d.projects.length > 0 || d.certifications.length > 0) ? 'ok' : ''
    ];
    var score = 0;
    checks.forEach(function(c) { if (c) score++; });
    var pct   = Math.round((score / checks.length) * 100);
    var fill  = document.getElementById('progressFill');
    var label = document.getElementById('progressLabel');
    if (fill)  fill.style.width = pct + '%';
    if (label) label.textContent = pct + '% complete (' + score + '/' + checks.length + ' sections)';
  }
  updateCompleteness();
  document.addEventListener('input', updateCompleteness);

  /* Photo Upload */
  var photoInput   = document.getElementById('photoInput');
  var photoPreview = document.getElementById('photoPreview');
  var photoHolder  = document.getElementById('photoPlaceholder');
  var photoStatus  = document.getElementById('photoStatus');

  if (photoInput) {
    photoInput.addEventListener('change', async function() {
      var file = photoInput.files[0];
      if (!file) return;

      var reader = new FileReader();
      reader.onload = function(ev) {
        if (photoPreview) { photoPreview.src = ev.target.result; photoPreview.style.display = 'block'; }
        if (photoHolder)  photoHolder.style.display = 'none';
      };
      reader.readAsDataURL(file);

      if (photoStatus) { photoStatus.textContent = 'Uploading...'; photoStatus.style.color = '#6c63ff'; }

      var formData = new FormData();
      formData.append('photo', file);

      try {
        await fetch('/clear-photo-session', { method: 'POST' }).catch(function() {});
        var res = await fetch('/upload-photo', { method: 'POST', body: formData });
        if (res.status === 413) {
          if (photoStatus) { photoStatus.textContent = 'File too large. Max 10MB.'; photoStatus.style.color = '#f87171'; }
          return;
        }
        var json = await res.json();
        if (json.success) {
          if (photoStatus) { photoStatus.textContent = 'Photo uploaded!'; photoStatus.style.color = '#34d399'; }
        } else {
          if (photoStatus) { photoStatus.textContent = 'Error: ' + json.error; photoStatus.style.color = '#f87171'; }
        }
      } catch(e) {
        if (photoStatus) { photoStatus.textContent = 'Upload failed: ' + e.message; photoStatus.style.color = '#f87171'; }
      }
    });
  }

  /* Section Toggles */
  document.querySelectorAll('.section-toggle').forEach(function(toggle) {
    toggle.addEventListener('change', function() {
      var target = document.getElementById(this.dataset.target);
      if (target) target.style.display = this.checked ? '' : 'none';
    });
  });
})();


/* ADD DYNAMIC ROWS */
function addSkill() {
  var c = document.getElementById('skills-container');
  var d = document.createElement('div');
  d.className = 'skill-tag';
  var inp = document.createElement('input');
  inp.type = 'text'; inp.className = 'skill-input'; inp.placeholder = 'Skill';
  var btn = document.createElement('button');
  btn.className = 'tag-remove'; btn.textContent = 'x';
  btn.onclick = function() { d.remove(); };
  d.appendChild(inp); d.appendChild(btn);
  c.appendChild(d); inp.focus();
}

function addExperience() {
  var c = document.getElementById('experience-container');
  var d = document.createElement('div');
  d.className = 'experience-item mb-3';

  var row = document.createElement('div'); row.className = 'row g-2';

  function makeCol(colClass, type, placeholder, field) {
    var col = document.createElement('div'); col.className = colClass;
    var el  = document.createElement(type === 'textarea' ? 'textarea' : 'input');
    el.className = 'form-control editor-input';
    el.setAttribute('data-field', field);
    el.placeholder = placeholder;
    if (type === 'textarea') { el.rows = 3; }
    col.appendChild(el);
    return col;
  }

  row.appendChild(makeCol('col-md-6', 'input', 'Job Title', 'title'));
  row.appendChild(makeCol('col-md-6', 'input', 'Company', 'company'));
  row.appendChild(makeCol('col-md-6', 'input', 'Duration (e.g. 2020-2023)', 'duration'));

  var col12 = document.createElement('div'); col12.className = 'col-12';
  var hdr   = document.createElement('div'); hdr.className = 'd-flex justify-content-between align-items-center mb-1';
  var lbl   = document.createElement('label'); lbl.className = 'form-label mb-0 small'; lbl.textContent = 'Responsibilities';
  var rmBtn = document.createElement('button'); rmBtn.className = 'btn btn-xs btn-danger-soft'; rmBtn.textContent = 'Remove';
  rmBtn.onclick = function() { d.remove(); };
  hdr.appendChild(lbl); hdr.appendChild(rmBtn);
  var ta = document.createElement('textarea'); ta.className = 'form-control editor-input'; ta.setAttribute('data-field','responsibilities'); ta.rows = 3; ta.placeholder = 'Led team...';
  col12.appendChild(hdr); col12.appendChild(ta);
  row.appendChild(col12);

  d.appendChild(row); c.appendChild(d);
}

function addEducation() {
  var c = document.getElementById('education-container');
  var d = document.createElement('div'); d.className = 'education-item mb-3';
  var row = document.createElement('div'); row.className = 'row g-2';

  function makeInput(colClass, placeholder, field) {
    var col = document.createElement('div'); col.className = colClass;
    var inp = document.createElement('input'); inp.type = 'text'; inp.className = 'form-control editor-input';
    inp.placeholder = placeholder; inp.setAttribute('data-field', field);
    col.appendChild(inp); return col;
  }

  row.appendChild(makeInput('col-md-6', 'Degree', 'degree'));
  row.appendChild(makeInput('col-md-6', 'Institution', 'institution'));
  row.appendChild(makeInput('col-md-4', 'Year', 'year'));
  row.appendChild(makeInput('col-md-4', 'GPA (optional)', 'gpa'));

  var col = document.createElement('div'); col.className = 'col-md-4 d-flex align-items-end';
  var btn = document.createElement('button'); btn.className = 'btn btn-xs btn-danger-soft w-100'; btn.textContent = 'Remove';
  btn.onclick = function() { d.remove(); };
  col.appendChild(btn); row.appendChild(col);
  d.appendChild(row); c.appendChild(d);
}

function addProject() {
  var c = document.getElementById('projects-container');
  var d = document.createElement('div'); d.className = 'project-item mb-3';
  var row = document.createElement('div'); row.className = 'row g-2';

  function makeInput(colClass, placeholder, field) {
    var col = document.createElement('div'); col.className = colClass;
    var inp = document.createElement('input'); inp.type = 'text'; inp.className = 'form-control editor-input';
    inp.placeholder = placeholder; inp.setAttribute('data-field', field);
    col.appendChild(inp); return col;
  }

  row.appendChild(makeInput('col-md-6', 'Project Name', 'name'));
  row.appendChild(makeInput('col-md-6', 'Technologies (comma-separated)', 'technologies'));

  var col12 = document.createElement('div'); col12.className = 'col-12';
  var hdr   = document.createElement('div'); hdr.className = 'd-flex justify-content-between align-items-center mb-1';
  var lbl   = document.createElement('label'); lbl.className = 'form-label mb-0 small'; lbl.textContent = 'Description';
  var btn   = document.createElement('button'); btn.className = 'btn btn-xs btn-danger-soft'; btn.textContent = 'Remove';
  btn.onclick = function() { d.remove(); };
  hdr.appendChild(lbl); hdr.appendChild(btn);
  var ta = document.createElement('textarea'); ta.className = 'form-control editor-input'; ta.setAttribute('data-field','description'); ta.rows = 2; ta.placeholder = 'Project description';
  col12.appendChild(hdr); col12.appendChild(ta);
  row.appendChild(col12);

  d.appendChild(row); c.appendChild(d);
}

function addCertification() {
  var c = document.getElementById('certifications-container');
  var d = document.createElement('div'); d.className = 'cert-item mb-2 d-flex gap-2';
  var inp = document.createElement('input'); inp.type = 'text'; inp.className = 'form-control editor-input'; inp.placeholder = 'Certification name';
  var btn = document.createElement('button'); btn.className = 'btn btn-xs btn-danger-soft'; btn.textContent = 'x';
  btn.onclick = function() { d.remove(); };
  d.appendChild(inp); d.appendChild(btn);
  c.appendChild(d); inp.focus();
}

function addLanguage() {
  var c = document.getElementById('languages-container');
  var d = document.createElement('div');
  d.className = 'language-item mb-2';
  var row = document.createElement('div'); row.className = 'row g-2 align-items-center';
  var col1 = document.createElement('div'); col1.className = 'col-md-5';
  var inp1 = document.createElement('input'); inp1.type = 'text'; inp1.className = 'form-control editor-input';
  inp1.placeholder = 'Language (e.g. Spanish)'; inp1.setAttribute('data-field', 'language');
  col1.appendChild(inp1);
  var col2 = document.createElement('div'); col2.className = 'col-md-5';
  var sel = document.createElement('select'); sel.className = 'form-control editor-input'; sel.setAttribute('data-field', 'proficiency');
  ['Native', 'Fluent', 'Advanced', 'Intermediate', 'Basic'].forEach(function(opt) {
    var o = document.createElement('option'); o.value = opt; o.textContent = opt; sel.appendChild(o);
  });
  col2.appendChild(sel);
  var col3 = document.createElement('div'); col3.className = 'col-md-2';
  var btn = document.createElement('button'); btn.className = 'btn btn-xs btn-danger-soft w-100'; btn.textContent = 'Remove';
  btn.onclick = function() { d.remove(); };
  col3.appendChild(btn);
  row.appendChild(col1); row.appendChild(col2); row.appendChild(col3);
  d.appendChild(row); c.appendChild(d); inp1.focus();
}

function addInterest() {
  var c = document.getElementById('interests-container');
  var d = document.createElement('div');
  d.className = 'interest-item mb-2 d-flex gap-2';
  var inp = document.createElement('input'); inp.type = 'text'; inp.className = 'form-control editor-input';
  inp.placeholder = 'e.g. Photography, Chess, Hiking';
  var btn = document.createElement('button'); btn.className = 'btn btn-xs btn-danger-soft'; btn.textContent = 'x';
  btn.onclick = function() { d.remove(); };
  d.appendChild(inp); d.appendChild(btn);
  c.appendChild(d); inp.focus();
}

function addExtraSection() {
  var nameInput = document.getElementById('extraSectionName');
  var name = nameInput ? nameInput.value.trim() : '';
  if (!name) { alert('Please enter a section name.'); return; }
  var c = document.getElementById('extra-sections-container');
  var secId = 'extra-sec-' + Date.now();
  var d = document.createElement('div');
  d.className = 'extra-section-item editor-card mb-3';
  var hdr = document.createElement('div'); hdr.className = 'editor-card-header d-flex justify-content-between align-items-center';
  var h6 = document.createElement('h6'); h6.className = 'mb-0'; h6.textContent = name;
  var titleInp = document.createElement('input'); titleInp.type = 'hidden'; titleInp.setAttribute('data-field', 'section-title'); titleInp.value = name;
  var rmBtn = document.createElement('button'); rmBtn.className = 'btn btn-xs btn-danger-soft'; rmBtn.textContent = 'Remove Section';
  rmBtn.onclick = function() { d.remove(); };
  hdr.appendChild(h6); hdr.appendChild(titleInp); hdr.appendChild(rmBtn);
  var body = document.createElement('div'); body.className = 'editor-card-body'; body.id = secId + '-body';
  var firstItem = document.createElement('div'); firstItem.className = 'extra-item mb-2 d-flex gap-2';
  var firstInp = document.createElement('input'); firstInp.type = 'text'; firstInp.className = 'form-control editor-input';
  firstInp.placeholder = 'Add item...'; firstInp.setAttribute('data-field', 'section-item');
  var firstBtn = document.createElement('button'); firstBtn.className = 'btn btn-xs btn-danger-soft'; firstBtn.textContent = 'x';
  firstBtn.onclick = function() { firstItem.remove(); };
  firstItem.appendChild(firstInp); firstItem.appendChild(firstBtn);
  var addBtn = document.createElement('button'); addBtn.className = 'btn btn-xs btn-add mt-2'; addBtn.textContent = '+ Add Item';
  addBtn.onclick = function() { addExtraSectionItem(secId + '-body'); };
  body.appendChild(firstItem); body.appendChild(addBtn);
  d.appendChild(hdr); d.appendChild(body);
  c.appendChild(d);
  if (nameInput) nameInput.value = '';
  firstInp.focus();
}

function addExtraSectionItem(bodyId) {
  var body = document.getElementById(bodyId);
  var item = document.createElement('div'); item.className = 'extra-item mb-2 d-flex gap-2';
  var inp = document.createElement('input'); inp.type = 'text'; inp.className = 'form-control editor-input';
  inp.placeholder = 'Add item...'; inp.setAttribute('data-field', 'section-item');
  var btn = document.createElement('button'); btn.className = 'btn btn-xs btn-danger-soft'; btn.textContent = 'x';
  btn.onclick = function() { item.remove(); };
  item.appendChild(inp); item.appendChild(btn);
  body.insertBefore(item, body.lastElementChild);
  inp.focus();
}

function addCustomSection() {
  var nameInput = document.getElementById('customSectionName');
  var name = nameInput.value.trim();
  if (!name) { alert('Please enter a section name.'); return; }
  var sectionId = 'section-custom-' + name.toLowerCase().replace(/\s+/g, '-');
  if (document.getElementById(sectionId)) { alert('Section already exists!'); return; }

  var section = document.createElement('div');
  section.className = 'editor-card mb-3'; section.id = sectionId;

  var hdr = document.createElement('div'); hdr.className = 'editor-card-header d-flex justify-content-between align-items-center';
  var h6  = document.createElement('h6'); h6.className = 'mb-0'; h6.textContent = name;
  var rmBtn = document.createElement('button'); rmBtn.className = 'btn btn-xs btn-danger-soft'; rmBtn.textContent = 'Remove Section';
  rmBtn.onclick = function() {
    document.getElementById(sectionId).remove();
    var tog = document.getElementById('toggle-' + sectionId); if (tog) tog.remove();
  };
  hdr.appendChild(h6); hdr.appendChild(rmBtn);

  var body = document.createElement('div'); body.className = 'editor-card-body'; body.id = sectionId + '-container';

  var item = document.createElement('div'); item.className = 'custom-item mb-2 d-flex gap-2';
  var ta   = document.createElement('textarea'); ta.className = 'form-control editor-input'; ta.rows = 2; ta.placeholder = 'Enter content for ' + name;
  var xBtn = document.createElement('button'); xBtn.className = 'btn btn-xs btn-danger-soft align-self-start mt-1'; xBtn.textContent = 'x';
  xBtn.onclick = function() { item.remove(); };
  item.appendChild(ta); item.appendChild(xBtn);

  var addBtn = document.createElement('button'); addBtn.className = 'btn btn-xs btn-add mt-2'; addBtn.textContent = '+ Add Item';
  addBtn.onclick = function() { addCustomItem(sectionId + '-container', name); };

  body.appendChild(item); body.appendChild(addBtn);
  section.appendChild(hdr); section.appendChild(body);
  document.getElementById('custom-sections-container').appendChild(section);

  var toggleItem = document.createElement('div'); toggleItem.className = 'section-toggle-item'; toggleItem.id = 'toggle-' + sectionId;
  var span = document.createElement('span'); span.textContent = name;
  var cb   = document.createElement('input'); cb.type = 'checkbox'; cb.className = 'section-toggle'; cb.setAttribute('data-target', sectionId); cb.checked = true;
  cb.addEventListener('change', function() {
    var t = document.getElementById(sectionId); if (t) t.style.display = this.checked ? '' : 'none';
  });
  toggleItem.appendChild(span); toggleItem.appendChild(cb);
  document.getElementById('sectionToggles').appendChild(toggleItem);
  nameInput.value = '';
}

function addCustomItem(containerId, sectionName) {
  var container = document.getElementById(containerId);
  var item = document.createElement('div'); item.className = 'custom-item mb-2 d-flex gap-2';
  var ta   = document.createElement('textarea'); ta.className = 'form-control editor-input'; ta.rows = 2; ta.placeholder = 'Enter content for ' + sectionName;
  var btn  = document.createElement('button'); btn.className = 'btn btn-xs btn-danger-soft align-self-start mt-1'; btn.textContent = 'x';
  btn.onclick = function() { item.remove(); };
  item.appendChild(ta); item.appendChild(btn);
  container.insertBefore(item, container.lastElementChild);
}


/* PREVIEW PAGE */
(function previewPage() {
  var resumeFrame = document.getElementById('resumeFrame');
  if (!resumeFrame) return;

  var html = sessionStorage.getItem('generated_html') || '';
  if (html && html.trim().length > 100) {
    resumeFrame.srcdoc = html;
  } else {
    resumeFrame.srcdoc = '<html><body style="font-family:sans-serif;padding:40px;color:#666"><h3>No resume found</h3><p>Please go back to the editor and click Generate AI Template.</p><a href="/editor">Back to Editor</a></body></html>';
  }

  var zoomRange = document.getElementById('zoomRange');
  var zoomLabel = document.getElementById('zoomLabel');
  if (zoomRange) {
    zoomRange.addEventListener('input', function() {
      zoomLabel.textContent = zoomRange.value + '%';
      resumeFrame.style.transform       = 'scale(' + (zoomRange.value / 100) + ')';
      resumeFrame.style.transformOrigin = 'top left';
      resumeFrame.style.width           = (10000 / zoomRange.value) + '%';
    });
  }
})();

function setPreviewMode(mode, btn) {
  var frame = document.getElementById('previewFrame');
  if (!frame) return;
  document.querySelectorAll('.preview-controls .btn').forEach(function(b) { b.classList.remove('active'); });
  btn.classList.add('active');
  frame.style.maxWidth = mode === 'desktop' ? '' : mode === 'tablet' ? '768px' : '794px';
  frame.style.margin   = mode === 'desktop' ? '' : '0 auto';
}

function regenerate() {
  new bootstrap.Modal(document.getElementById('regenModal')).show();
}

(function setupRegenModal() {
  var btn = document.getElementById('regenConfirmBtn');
  if (!btn) return;
  btn.addEventListener('click', async function() {
    var style   = document.getElementById('regenStyle').value;
    var overlay = document.getElementById('loadingOverlay');
    overlay.classList.remove('d-none');
    btn.disabled = true;
    try {
      var res  = await fetch('/generate-template', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({style: style}) });
      var json = await res.json();
      if (json.success) {
        sessionStorage.setItem('generated_html', json.html);
        document.getElementById('resumeFrame').srcdoc = json.html;
        bootstrap.Modal.getInstance(document.getElementById('regenModal')).hide();
      } else { alert('Error: ' + json.error); }
    } catch(e) { alert('Error: ' + e.message); }
    finally { overlay.classList.add('d-none'); btn.disabled = false; }
  });
})();

async function downloadPDF() {
  var html = sessionStorage.getItem('generated_html') || '';
  if (!html || html.length < 100) { alert('No resume found. Please generate a template first.'); return; }

  var btn = document.getElementById('downloadBtn');
  if (btn) { btn.disabled = true; btn.textContent = 'Generating...'; }

  try {
    var candidateName = sessionStorage.getItem('candidate_name') || 'resume';
    var res = await fetch('/download-pdf', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({html: html, name: candidateName}) });
    if (!res.ok) {
      var err = await res.json().catch(function() { return {error: res.statusText}; });
      alert('PDF generation failed: ' + (err.error || res.statusText));
      return;
    }
    var blob = await res.blob();
    var url  = URL.createObjectURL(blob);
    var a    = document.createElement('a');
    a.href = url; a.download = candidateName.replace(/\s+/g, '_') + '_resume.pdf';
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    URL.revokeObjectURL(url);
  } catch(e) { alert('Download failed: ' + e.message); }
  finally { if (btn) { btn.disabled = false; btn.innerHTML = 'Download PDF'; } }
}
