/* ─────────────────────────────────────────────────
   ResumeAI · Main Script
   ───────────────────────────────────────────────── */

/* ══════════════════════════════════════════════════
   INDEX PAGE
   ══════════════════════════════════════════════════ */

(function indexPage() {
  const dropZone  = document.getElementById('dropZone');
  const fileInput = document.getElementById('resumeFile');
  const fileName  = document.getElementById('fileName');
  const uploadBtn = document.getElementById('uploadBtn');
  const uploadForm = document.getElementById('uploadForm');

  if (!dropZone) return; // Not on index page

  // File input change
  fileInput.addEventListener('change', () => {
    if (fileInput.files.length > 0) {
      fileName.textContent = fileInput.files[0].name;
    }
  });

  // Drag & drop
  dropZone.addEventListener('click', () => fileInput.click());

  dropZone.addEventListener('dragover', (e) => {
    e.preventDefault();
    dropZone.classList.add('drag-over');
  });

  dropZone.addEventListener('dragleave', () => {
    dropZone.classList.remove('drag-over');
  });

  dropZone.addEventListener('drop', (e) => {
    e.preventDefault();
    dropZone.classList.remove('drag-over');
    const files = e.dataTransfer.files;
    if (files.length > 0 && files[0].type === 'application/pdf') {
      const dt = new DataTransfer();
      dt.items.add(files[0]);
      fileInput.files = dt.files;
      fileName.textContent = files[0].name;
    } else {
      alert('Please drop a PDF file.');
    }
  });

  // Form submit — show loading state
  uploadForm.addEventListener('submit', () => {
    const btnText    = uploadBtn.querySelector('.btn-text');
    const btnSpinner = uploadBtn.querySelector('.btn-spinner');
    btnText.classList.add('d-none');
    btnSpinner.classList.remove('d-none');
    uploadBtn.disabled = true;
  });
})();


/* ══════════════════════════════════════════════════
   EDITOR PAGE
   ══════════════════════════════════════════════════ */

(function editorPage() {
  if (!document.getElementById('saveBtn')) return;

  // ── Collect all resume data from the DOM ────────
  function collectResumeData() {
    return {
      name:    val('f-name'),
      email:   val('f-email'),
      phone:   val('f-phone'),
      linkedin: val('f-linkedin'),
      summary: val('f-summary'),
      skills:  collectSkills(),
      work_experience: collectExperience(),
      education: collectEducation(),
      projects:  collectProjects(),
      certifications: collectCertifications(),
    };
  }

  function val(id) {
    const el = document.getElementById(id);
    return el ? el.value.trim() : '';
  }

  function collectSkills() {
    return [...document.querySelectorAll('.skill-input')]
      .map(i => i.value.trim())
      .filter(Boolean);
  }

  function collectExperience() {
    return [...document.querySelectorAll('.experience-item')].map(item => ({
      title:       item.querySelector('[data-field="title"]')?.value.trim() || '',
      company:     item.querySelector('[data-field="company"]')?.value.trim() || '',
      duration:    item.querySelector('[data-field="duration"]')?.value.trim() || '',
      responsibilities: item.querySelector('[data-field="responsibilities"]')?.value.trim()
        .split('\n').map(l => l.replace(/^[•\-]\s*/, '').trim()).filter(Boolean) || [],
    }));
  }

  function collectEducation() {
    return [...document.querySelectorAll('.education-item')].map(item => ({
      degree:      item.querySelector('[data-field="degree"]')?.value.trim() || '',
      institution: item.querySelector('[data-field="institution"]')?.value.trim() || '',
      year:        item.querySelector('[data-field="year"]')?.value.trim() || '',
      gpa:         item.querySelector('[data-field="gpa"]')?.value.trim() || '',
    }));
  }

  function collectProjects() {
    return [...document.querySelectorAll('.project-item')].map(item => ({
      name:         item.querySelector('[data-field="name"]')?.value.trim() || '',
      description:  item.querySelector('[data-field="description"]')?.value.trim() || '',
      technologies: item.querySelector('[data-field="technologies"]')?.value.trim()
        .split(',').map(t => t.trim()).filter(Boolean) || [],
    }));
  }

  function collectCertifications() {
    return [...document.querySelectorAll('#certifications-container input')]
      .map(i => i.value.trim()).filter(Boolean);
  }

  // ── Status bar ──────────────────────────────────
  function showStatus(msg, type = 'info') {
    const bar = document.getElementById('statusBar');
    bar.textContent = msg;
    bar.className = `status-bar ${type} mb-3`;
    bar.classList.remove('d-none');
    setTimeout(() => bar.classList.add('d-none'), 4000);
  }

  // ── Save ────────────────────────────────────────
  document.getElementById('saveBtn').addEventListener('click', async () => {
    const data = collectResumeData();
    const btn  = document.getElementById('saveBtn');
    btn.disabled = true;
    btn.textContent = 'Saving…';
    try {
      const res = await fetch('/save', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });
      const json = await res.json();
      if (json.success) showStatus('✅ Changes saved!', 'success');
      else showStatus('❌ ' + json.error, 'error');
    } catch (e) {
      showStatus('❌ Network error: ' + e.message, 'error');
    } finally {
      btn.disabled = false;
      btn.textContent = '💾 Save Changes';
    }
  });

  // ── Generate Template (panel button) ────────────
  async function doGenerate(style) {
    const data = collectResumeData();

    // First save
    await fetch('/save', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });

    showStatus('🤖 AI is generating your resume template… (may take 20–40 s)', 'info');

    try {
      const res = await fetch('/generate-template', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ style }),
      });
      const json = await res.json();
      if (json.success) {
        showStatus('✅ Template generated! Redirecting to preview…', 'success');
        setTimeout(() => { window.location.href = '/preview'; }, 1000);
      } else {
        showStatus('❌ ' + json.error, 'error');
      }
    } catch (e) {
      showStatus('❌ ' + e.message, 'error');
    }
  }

  const panelBtn = document.getElementById('generateBtnPanel');
  if (panelBtn) {
    panelBtn.addEventListener('click', async () => {
      const style = document.getElementById('styleSelect').value;
      panelBtn.querySelector('.btn-text').classList.add('d-none');
      panelBtn.querySelector('.spinner-text').classList.remove('d-none');
      panelBtn.disabled = true;
      await doGenerate(style);
      panelBtn.querySelector('.btn-text').classList.remove('d-none');
      panelBtn.querySelector('.spinner-text').classList.add('d-none');
      panelBtn.disabled = false;
    });
  }

  const modalGenBtn = document.getElementById('generateModalBtn');
  if (modalGenBtn) {
    modalGenBtn.addEventListener('click', async () => {
      const style = document.getElementById('styleSelectModal').value;
      modalGenBtn.textContent = '⏳ Generating…';
      modalGenBtn.disabled = true;
      await doGenerate(style);
      modalGenBtn.textContent = '⚡ Generate';
      modalGenBtn.disabled = false;
    });
  }

  // ── AI Improve Buttons ───────────────────────────
  document.querySelectorAll('.btn-ai-improve').forEach(btn => {
    btn.addEventListener('click', async () => {
      const section = btn.dataset.section;
      const targetId = btn.dataset.target;
      let currentContent = '';

      if (targetId) {
        currentContent = document.getElementById(targetId)?.value || '';
      } else if (btn.dataset.targetExp !== undefined) {
        const idx = parseInt(btn.dataset.targetExp);
        const items = document.querySelectorAll('.experience-item');
        if (items[idx]) {
          const textarea = items[idx].querySelector('[data-field="responsibilities"]');
          currentContent = textarea?.value || '';
        }
      }

      if (!currentContent.trim()) {
        showStatus('⚠️ Nothing to improve — add some content first.', 'info');
        return;
      }

      btn.textContent = '⏳ Improving…';
      btn.disabled = true;

      try {
        const res = await fetch('/improve-section', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ section, content: currentContent }),
        });
        const json = await res.json();
        if (json.success) {
          if (targetId) {
            document.getElementById(targetId).value = json.improved;
          } else if (btn.dataset.targetExp !== undefined) {
            const idx = parseInt(btn.dataset.targetExp);
            const items = document.querySelectorAll('.experience-item');
            if (items[idx]) {
              const textarea = items[idx].querySelector('[data-field="responsibilities"]');
              if (textarea) textarea.value = json.improved;
            }
          }
          showStatus('✨ Section improved by AI!', 'success');
        } else {
          showStatus('❌ ' + json.error, 'error');
        }
      } catch (e) {
        showStatus('❌ ' + e.message, 'error');
      } finally {
        btn.textContent = '✨ AI Improve';
        btn.disabled = false;
      }
    });
  });

  // ── Completeness meter ───────────────────────────
  function updateCompleteness() {
    const data = collectResumeData();
    let score = 0;
    const max = 8;
    if (data.name)        score++;
    if (data.email)       score++;
    if (data.phone)       score++;
    if (data.summary)     score++;
    if (data.skills.length > 0) score++;
    if (data.work_experience.length > 0) score++;
    if (data.education.length > 0) score++;
    if (data.projects.length > 0 || data.certifications.length > 0) score++;

    const pct = Math.round((score / max) * 100);
    const fill  = document.getElementById('progressFill');
    const label = document.getElementById('progressLabel');
    if (fill)  fill.style.width = pct + '%';
    if (label) label.textContent = `${pct}% complete (${score}/${max} sections)`;
  }

  updateCompleteness();
  document.querySelectorAll('.editor-input, .skill-input').forEach(el =>
    el.addEventListener('input', updateCompleteness)
  );
})();


/* ══════════════════════════════════════════════════
   ADD DYNAMIC ROWS
   ══════════════════════════════════════════════════ */

function addSkill() {
  const container = document.getElementById('skills-container');
  const div = document.createElement('div');
  div.className = 'skill-tag';
  div.innerHTML = `
    <input type="text" class="skill-input" placeholder="Skill…" />
    <button class="tag-remove" onclick="this.parentElement.remove()">×</button>
  `;
  container.appendChild(div);
  div.querySelector('input').focus();
}

function addExperience() {
  const container = document.getElementById('experience-container');
  const idx = container.querySelectorAll('.experience-item').length;
  const div = document.createElement('div');
  div.className = 'experience-item mb-3';
  div.innerHTML = `
    <div class="row g-2">
      <div class="col-md-6"><input type="text" class="form-control editor-input" placeholder="Job Title" data-field="title" /></div>
      <div class="col-md-6"><input type="text" class="form-control editor-input" placeholder="Company" data-field="company" /></div>
      <div class="col-md-6"><input type="text" class="form-control editor-input" placeholder="Duration (e.g. 2020 – 2023)" data-field="duration" /></div>
      <div class="col-12">
        <div class="d-flex justify-content-between align-items-center mb-1">
          <label class="form-label mb-0 small">Responsibilities</label>
          <button class="btn btn-xs btn-danger-soft" onclick="this.closest('.experience-item').remove()">Remove</button>
        </div>
        <textarea class="form-control editor-input" data-field="responsibilities" rows="3" placeholder="• Led team of 5..."></textarea>
      </div>
    </div>
  `;
  container.appendChild(div);
}

function addEducation() {
  const container = document.getElementById('education-container');
  const div = document.createElement('div');
  div.className = 'education-item mb-3';
  div.innerHTML = `
    <div class="row g-2">
      <div class="col-md-6"><input type="text" class="form-control editor-input" placeholder="Degree" data-field="degree" /></div>
      <div class="col-md-6"><input type="text" class="form-control editor-input" placeholder="Institution" data-field="institution" /></div>
      <div class="col-md-4"><input type="text" class="form-control editor-input" placeholder="Year" data-field="year" /></div>
      <div class="col-md-4"><input type="text" class="form-control editor-input" placeholder="GPA (optional)" data-field="gpa" /></div>
      <div class="col-md-4 d-flex align-items-end">
        <button class="btn btn-xs btn-danger-soft w-100" onclick="this.closest('.education-item').remove()">Remove</button>
      </div>
    </div>
  `;
  container.appendChild(div);
}

function addProject() {
  const container = document.getElementById('projects-container');
  const div = document.createElement('div');
  div.className = 'project-item mb-3';
  div.innerHTML = `
    <div class="row g-2">
      <div class="col-md-6"><input type="text" class="form-control editor-input" placeholder="Project Name" data-field="name" /></div>
      <div class="col-md-6"><input type="text" class="form-control editor-input" placeholder="Technologies (comma-separated)" data-field="technologies" /></div>
      <div class="col-12">
        <div class="d-flex justify-content-between align-items-center mb-1">
          <label class="form-label mb-0 small">Description</label>
          <button class="btn btn-xs btn-danger-soft" onclick="this.closest('.project-item').remove()">Remove</button>
        </div>
        <textarea class="form-control editor-input" data-field="description" rows="2" placeholder="Project description…"></textarea>
      </div>
    </div>
  `;
  container.appendChild(div);
}

function addCertification() {
  const container = document.getElementById('certifications-container');
  const div = document.createElement('div');
  div.className = 'cert-item mb-2 d-flex gap-2';
  div.innerHTML = `
    <input type="text" class="form-control editor-input" placeholder="Certification name…" />
    <button class="btn btn-xs btn-danger-soft" onclick="this.closest('.cert-item').remove()">×</button>
  `;
  container.appendChild(div);
  div.querySelector('input').focus();
}


/* ══════════════════════════════════════════════════
   PREVIEW PAGE
   ══════════════════════════════════════════════════ */

(function previewPage() {
  const previewFrame = document.getElementById('previewFrame');
  const resumeFrame  = document.getElementById('resumeFrame');
  if (!previewFrame) return;

  // Zoom control
  const zoomRange = document.getElementById('zoomRange');
  const zoomLabel = document.getElementById('zoomLabel');
  if (zoomRange) {
    zoomRange.addEventListener('input', () => {
      const z = zoomRange.value / 100;
      previewFrame.style.transform = `scale(${z})`;
      zoomLabel.textContent = zoomRange.value + '%';
    });
  }
})();

function setPreviewMode(mode, btn) {
  const frame = document.getElementById('previewFrame');
  if (!frame) return;
  document.querySelectorAll('.preview-controls .btn').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  frame.className = 'preview-frame';
  if (mode === 'tablet') frame.classList.add('tablet');
  else if (mode === 'print') frame.classList.add('print');
}

function regenerate() {
  const modal = new bootstrap.Modal(document.getElementById('regenModal'));
  modal.show();
}

(function setupRegenModal() {
  const btn = document.getElementById('regenConfirmBtn');
  if (!btn) return;
  btn.addEventListener('click', async () => {
    const style = document.getElementById('regenStyle').value;
    const overlay = document.getElementById('loadingOverlay');
    overlay.classList.remove('d-none');
    btn.disabled = true;

    try {
      const res = await fetch('/generate-template', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ style }),
      });
      const json = await res.json();
      if (json.success) {
        // Reload to show new template
        window.location.reload();
      } else {
        alert('Error: ' + json.error);
        overlay.classList.add('d-none');
        btn.disabled = false;
      }
    } catch (e) {
      alert('Error: ' + e.message);
      overlay.classList.add('d-none');
      btn.disabled = false;
    }
  });
})();
