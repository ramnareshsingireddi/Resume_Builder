import os
import io
import json
import uuid
import re
import base64
import requests
from flask import (
    Flask, render_template, request, redirect,
    url_for, session, jsonify, send_file, flash,
)
from werkzeug.utils import secure_filename
import pdfplumber

# ── Groq API ────────────────────────────────────────────────────────────────
GROQ_API_KEY = os.environ.get("GROQ_API_KEY", "")
MODEL = "meta-llama/llama-4-scout-17b-16e-instruct"
BASE_URL = "https://api.groq.com/openai/v1/chat/completions"


def call_groq(prompt: str, max_tokens: int = 4000) -> str:
    headers = {
        "Authorization": f"Bearer {GROQ_API_KEY}",
        "Content-Type": "application/json",
    }
    payload = {
        "model": MODEL,
        "messages": [{"role": "user", "content": prompt}],
        "max_tokens": max_tokens,
        "temperature": 0.7,
    }
    response = requests.post(BASE_URL, headers=headers, json=payload, timeout=60)
    response.raise_for_status()
    return response.json()["choices"][0]["message"]["content"]


def extract_resume_data(resume_text: str) -> dict:
    prompt = f"""You are an expert resume parser. Extract structured data from the resume text below.
Return ONLY a valid JSON object with no extra text, markdown, or explanation.
The JSON must have these exact keys: name, email, phone, linkedin, website, summary, skills, education, work_experience, projects, certifications, languages, interests, extra_sections.
- skills: list of strings
- education: list of objects with: degree, institution, year, gpa
- work_experience: list of objects with: title, company, duration, responsibilities (list of strings)
- projects: list of objects with: name, description, technologies (list of strings)
- certifications: list of strings
- languages: list of objects with: language, proficiency (e.g. Native, Fluent, Intermediate, Basic)
- interests: list of strings (hobbies, interests, activities)
- extra_sections: list of objects with: title (section name), items (list of strings). Use this for ANY section not covered above — examples: Awards, Volunteer Work, Publications, References, Achievements, Activities, etc.
If a field has no data, use empty list [] or empty string.
IMPORTANT: Return only pure JSON. No markdown. No code fences. No extra text. No trailing commas.

Resume text:
{resume_text}"""

    raw = call_groq(prompt, max_tokens=3000).strip()

    if "```json" in raw:
        raw = raw.split("```json")[1].split("```")[0].strip()
    elif "```" in raw:
        raw = raw.split("```")[1].split("```")[0].strip()

    start = raw.find("{")
    end = raw.rfind("}") + 1
    if start != -1 and end > start:
        raw = raw[start:end]

    raw = re.sub(r",\s*}", "}", raw)
    raw = re.sub(r",\s*]", "]", raw)

    try:
        return json.loads(raw)
    except json.JSONDecodeError as e:
        print(f"JSON parse error: {e}\nRaw: {raw[:500]}")
        return {
            "name": "", "email": "", "phone": "", "linkedin": "", "website": "", "summary": "",
            "skills": [], "education": [], "work_experience": [],
            "projects": [], "certifications": [], "languages": [], "interests": [], "extra_sections": [],
        }


def generate_resume_template(
    resume_data: dict, style_preference: str = "modern", photo_base64: str = None
) -> str:
    data_str = json.dumps(resume_data, indent=2)
    photo_instruction = ""
    photo_html = ""
    if photo_base64:
        photo_instruction = "8. Include the user photo in the top section using: <img src='PHOTO_PLACEHOLDER' class='resume-photo' />"
        photo_html = f"data:image/jpeg;base64,{photo_base64}"

    prompt = f"""You are an expert UI/UX designer and HTML/CSS developer specializing in beautiful, professional resume templates.
Generate a complete, self-contained HTML resume with embedded CSS.

━━━ LAYOUT RULES ━━━
1. Return ONLY the full HTML document starting with <!DOCTYPE html> — NO markdown, NO explanation, NO extra text.
2. Use a TWO-COLUMN layout: narrow left sidebar (30%) + wide right main content (70%).
   - LEFT SIDEBAR contains: photo, name, contact info, skills, languages, interests
   - RIGHT MAIN contains: summary, work experience, education, projects, certifications, extra_sections
3. Use Google Fonts via a <link> tag (e.g. Inter, Poppins, or Roboto).
4. Embed ALL CSS inside a <style> tag in <head>. Zero external CSS files.
5. Use a clean accent color (your choice: blue, teal, purple, green — NOT just black/white).
6. The sidebar should have a solid accent-colored or dark background with light text.

━━━ CONTENT RULES ━━━
7. Use the EXACT data provided — do NOT invent or add any information not in the data.
8. If a section has NO data, hide it with display:none — do NOT show empty sections or blank headings.
9. ALWAYS render these if data exists: languages (show proficiency), interests, extra_sections (use title as heading).
{photo_instruction}
11. Photo must be circular: width:110px; height:110px; border-radius:50%; object-fit:cover;
12. Do NOT use any <img> tags except for the profile photo. Use Unicode/emoji for any icons.
13. Do NOT use any external image URLs (no unsplash, picsum, placeholder.com, lorempixel, etc).

━━━ SPACING & SIZE RULES ━━━
14. EVERY section must be tight and compact — no large gaps, no empty space between items.
15. Font size: body 13px, section headings 14px bold, name 22-26px bold.
16. Line height: 1.4 maximum.
17. Section padding: 10px maximum top/bottom.
18. Gap between sections: 12px maximum.
19. Project/experience items: use a simple list or card style with 8px gap between items.
20. The entire resume MUST fit on exactly 1 page (A4: 210mm × 297mm) when printed.
    - Use @media print {{ body {{ margin:0; }} }} to ensure clean printing.
    - If content is long, reduce font to 12px and padding to 6px to fit.
    - NEVER overflow to a second page — scale content to fit.

━━━ PRINT / PDF RULES ━━━
21. Add this exact CSS: @page {{ size: A4; margin: 0; }}
22. Add: html, body {{ width: 210mm; min-height: 297mm; max-height: 297mm; overflow: hidden; }}
23. The layout must render correctly when Chromium exports it as PDF with --print-to-pdf.

Style direction: {style_preference}

Resume data (JSON):
{data_str}

Return ONLY the complete HTML document. Start with <!DOCTYPE html>."""

    html = call_groq(prompt, max_tokens=4000).strip()

    if "```html" in html:
        html = html.split("```html")[1].split("```")[0].strip()
    elif "```" in html:
        for part in html.split("```"):
            p = part.strip()
            if p.startswith("<!DOCTYPE") or p.startswith("<html"):
                html = p
                break
            elif part.startswith("html"):
                html = part[4:].strip()
                break

    # Replace photo placeholder — handle all quote variations AI might use
    if photo_base64:
        html = html.replace("PHOTO_PLACEHOLDER", photo_html)
        html = html.replace("'PHOTO_PLACEHOLDER'", photo_html)
        html = html.replace('"PHOTO_PLACEHOLDER"', photo_html)
        # If AI ignored instruction and left src empty, inject base64
        if "PHOTO_PLACEHOLDER" in html:
            html = html.replace("PHOTO_PLACEHOLDER", photo_html)

    return html


def improve_resume_section(section_name: str, current_content: str) -> str:
    prompt = f"""You are a professional resume writer. Improve the given resume section to be more impactful, concise, and ATS-friendly.
Return ONLY the improved text, no explanation.

Section: {section_name}
Content: {current_content}"""
    return call_groq(prompt, max_tokens=800)


def html_to_pdf_bytes(html_content: str) -> bytes:
    """
    Convert HTML to PDF using subprocess chromium (works on Render).
    Finds chromium from Playwright cache and calls it directly.
    """
    import glob, shutil, subprocess, tempfile

    # Find chromium executable in Playwright cache
    patterns = [
        "/opt/render/.cache/ms-playwright/chromium_headless_shell-*/chrome-headless-shell-linux64/chrome-headless-shell",
        "/opt/render/.cache/ms-playwright/chromium-*/chrome-linux64/chrome",
        "/opt/render/.cache/ms-playwright/chromium-*/chrome-linux/chrome",
        os.path.expanduser("~/.cache/ms-playwright/chromium_headless_shell-*/chrome-headless-shell-linux64/chrome-headless-shell"),
        os.path.expanduser("~/.cache/ms-playwright/chromium-*/chrome-linux64/chrome"),
        os.path.expanduser("~/.cache/ms-playwright/chromium-*/chrome-linux/chrome"),
    ]

    executable = None
    for pattern in patterns:
        matches = glob.glob(pattern)
        if matches:
            executable = matches[0]
            break

    if not executable:
        executable = (
            shutil.which("google-chrome-stable") or
            shutil.which("google-chrome") or
            shutil.which("chromium-browser") or
            shutil.which("chromium")
        )

    if not executable:
        raise RuntimeError(f"No chromium executable found. Searched: {patterns}")

    # Write HTML to temp file
    with tempfile.NamedTemporaryFile(suffix=".html", delete=False, mode="w", encoding="utf-8") as f:
        f.write(html_content)
        html_path = f.name

    pdf_path = html_path.replace(".html", ".pdf")

    try:
        cmd = [
            executable,
            "--headless=new",
            "--no-sandbox",
            "--disable-setuid-sandbox",
            "--disable-dev-shm-usage",
            "--disable-gpu",
            "--no-zygote",
            "--single-process",
            "--run-all-compositor-stages-before-draw",
            f"--print-to-pdf={pdf_path}",
            f"file://{html_path}",
        ]
        result = subprocess.run(cmd, capture_output=True, timeout=60)

        if os.path.exists(pdf_path) and os.path.getsize(pdf_path) > 0:
            with open(pdf_path, "rb") as f:
                return f.read()
        else:
            stderr = result.stderr.decode("utf-8", errors="ignore")
            raise RuntimeError(f"Chrome PDF failed: {stderr[:500]}")
    finally:
        for p in [html_path, pdf_path]:
            try:
                os.remove(p)
            except OSError:
                pass


# ── Install Playwright Chromium at startup if not found ─────────────────────
import subprocess as _sp
import glob as _glob

def _ensure_chromium():
    patterns = [
        "/opt/render/.cache/ms-playwright/chromium_headless_shell-*/chrome-headless-shell-linux64/chrome-headless-shell",
        "/opt/render/.cache/ms-playwright/chromium-*/chrome-linux64/chrome",
        os.path.expanduser("~/.cache/ms-playwright/chromium_headless_shell-*/chrome-headless-shell-linux64/chrome-headless-shell"),
        os.path.expanduser("~/.cache/ms-playwright/chromium-*/chrome-linux64/chrome"),
    ]
    for pattern in patterns:
        if _glob.glob(pattern):
            print("✅ Chromium already installed")
            return
    print("⬇️ Installing Playwright Chromium...")
    try:
        _sp.run(["playwright", "install", "chromium"], check=True, timeout=300)
        print("✅ Playwright Chromium installed successfully")
    except Exception as e:
        print(f"⚠️ Playwright install failed: {e}")

_ensure_chromium()

# ── Flask App ────────────────────────────────────────────────────────────────
app = Flask(__name__)
# Signed cookie session — no filesystem dependency, Render-safe
app.secret_key = os.environ.get("SECRET_KEY", "resumeai-fresh-key-v3-2026")

# Override session interface to silently drop bad/oversized cookies
from flask.sessions import SecureCookieSessionInterface
class SafeSessionInterface(SecureCookieSessionInterface):
    def open_session(self, app, request):
        try:
            return super().open_session(app, request)
        except Exception:
            return self.session_class()
app.session_interface = SafeSessionInterface()
app.config["MAX_CONTENT_LENGTH"] = 16 * 1024 * 1024

# Limit session cookie size — never store large data in session
# Only store small IDs: resume_data (JSON ~2KB max), photo_id, preview_id
app.config["SESSION_COOKIE_SAMESITE"] = "Lax"
app.config["SESSION_COOKIE_HTTPONLY"] = True

# Server-side in-memory store for generated HTML (avoids 4KB cookie limit)
# Key: preview_id (short uuid), Value: html string
_preview_store = {}

# Server-side store for uploaded photos (base64 too large for cookies)
# Key: photo_id (short uuid), Value: base64 string
_photo_store = {}

# Server-side store for resume data (JSON can exceed 4KB cookie limit)
# Key: session_id (uuid), Value: resume dict
_resume_store = {}

UPLOAD_FOLDER = os.path.join(os.path.dirname(__file__), "uploads")
ALLOWED_EXTENSIONS = {"pdf"}
ALLOWED_IMAGE_EXTENSIONS = {"png", "jpg", "jpeg", "webp", "heic", "heif", "bmp", "gif", "tiff", "tif"}

app.config["UPLOAD_FOLDER"] = UPLOAD_FOLDER
os.makedirs(UPLOAD_FOLDER, exist_ok=True)


def allowed_file(filename: str) -> bool:
    return "." in filename and filename.rsplit(".", 1)[1].lower() in ALLOWED_EXTENSIONS


def allowed_image(filename: str) -> bool:
    return "." in filename and filename.rsplit(".", 1)[1].lower() in ALLOWED_IMAGE_EXTENSIONS


def extract_text_from_pdf(filepath: str) -> str:
    text_parts = []
    with pdfplumber.open(filepath) as pdf:
        for page in pdf.pages:
            page_text = page.extract_text()
            if page_text:
                text_parts.append(page_text)
    return "\n\n".join(text_parts)


# ── Session guard: strip large keys before every response ───────────────────
@app.before_request
def purge_large_session_keys():
    """Remove any large data from session cookie on every request."""
    try:
        for key in ("photo_base64", "generated_html", "resume_data", "uploaded_filename"):
            session.pop(key, None)

        # Check cookie size — keep only tiny keys if too large
        import json as _json
        try:
            size = len(_json.dumps(dict(session)))
        except Exception:
            size = 9999

        if size > 3000:
            sid        = session.get("sid", "")
            photo_id   = session.get("photo_id", "")
            preview_id = session.get("preview_id", "")
            session.clear()
            if sid:        session["sid"]        = sid
            if photo_id:   session["photo_id"]   = photo_id
            if preview_id: session["preview_id"] = preview_id

        session.modified = True
    except Exception as e:
        print(f"before_request session error: {e}")
        try:
            session.clear()
            session.modified = True
        except Exception:
            pass

# ── Routes ───────────────────────────────────────────────────────────────────

@app.route("/")
def index():
    return render_template("index.html")


@app.route("/debug-playwright")
def debug_playwright():
    import glob, shutil, subprocess
    results = {}

    # Walk entire playwright cache
    all_files = []
    for base in ["/opt/render/.cache/ms-playwright", os.path.expanduser("~/.cache/ms-playwright")]:
        if os.path.exists(base):
            for root, dirs, files in os.walk(base):
                for f in files:
                    all_files.append(os.path.join(root, f))

    results["all_files"] = all_files
    results["which_chrome"] = shutil.which("google-chrome")
    results["which_chromium"] = shutil.which("chromium")
    results["which_headless"] = shutil.which("chrome-headless-shell")

    # Try find command
    try:
        r = subprocess.run(["find", "/opt/render/.cache/ms-playwright", "-type", "f"],
            capture_output=True, text=True, timeout=10)
        results["find_output"] = r.stdout[:3000]
    except Exception as e:
        results["find_error"] = str(e)

    return jsonify(results)


@app.route("/upload", methods=["POST"])
def upload_resume():
    if "resume" not in request.files:
        flash("No file selected.", "danger")
        return redirect(url_for("index"))

    file = request.files["resume"]
    if file.filename == "":
        flash("No file selected.", "danger")
        return redirect(url_for("index"))

    if not allowed_file(file.filename):
        flash("Only PDF files are allowed.", "danger")
        return redirect(url_for("index"))

    filename = secure_filename(f"{uuid.uuid4()}_{file.filename}")
    filepath = os.path.join(app.config["UPLOAD_FOLDER"], filename)
    file.save(filepath)

    try:
        resume_text = extract_text_from_pdf(filepath)
        if not resume_text.strip():
            flash("Could not extract text from PDF. The file may be scanned/image-based.", "warning")
            return redirect(url_for("index"))

        structured_data = extract_resume_data(resume_text)
        sid = session.get("sid") or str(uuid.uuid4())[:16]
        session["sid"] = sid
        _resume_store[sid] = structured_data
        flash("Resume uploaded and parsed successfully!", "success")
        return redirect(url_for("editor"))

    except Exception as e:
        flash(f"Error processing resume: {str(e)}", "danger")
        return redirect(url_for("index"))
    finally:
        try:
            os.remove(filepath)
        except OSError:
            pass


@app.route("/upload-photo", methods=["POST"])
def upload_photo():
    try:
        if "photo" not in request.files:
            return jsonify({"error": "No photo in request"}), 400

        photo = request.files["photo"]
        if not photo or photo.filename == "":
            return jsonify({"error": "No photo selected"}), 400

        # Accept any image/* MIME type OR known extensions
        mime = photo.content_type or ""
        ext  = photo.filename.rsplit(".", 1)[-1].lower() if "." in photo.filename else ""
        if not (mime.startswith("image/") or ext in ALLOWED_IMAGE_EXTENSIONS):
            return jsonify({"error": f"Unsupported file type: {ext or mime}. Use JPG, PNG, WEBP, etc."}), 400

        photo_bytes = photo.read()
        if len(photo_bytes) == 0:
            return jsonify({"error": "File is empty"}), 400
        if len(photo_bytes) > 10 * 1024 * 1024:
            return jsonify({"error": "Photo too large. Max 10MB."}), 400

        # Resize to max 400x400 JPEG to keep base64 small
        try:
            from PIL import Image
            import io as _io
            img = Image.open(_io.BytesIO(photo_bytes))
            img = img.convert("RGB")
            img.thumbnail((400, 400), Image.LANCZOS)
            buf = _io.BytesIO()
            img.save(buf, format="JPEG", quality=85)
            photo_bytes = buf.getvalue()
        except Exception as pil_err:
            print(f"PIL resize failed (using original): {pil_err}")

        photo_base64 = base64.b64encode(photo_bytes).decode("utf-8")

        # Store in server memory (not session cookie — too large)
        photo_id = str(uuid.uuid4())[:12]
        _photo_store[photo_id] = photo_base64
        if len(_photo_store) > 50:
            oldest = next(iter(_photo_store))
            del _photo_store[oldest]

        # Store only the small ID in session cookie
        session["photo_id"] = photo_id
        session.modified = True

        return jsonify({"success": True, "message": "Photo uploaded successfully!"})

    except Exception as e:
        print(f"upload_photo error: {e}")
        import traceback; traceback.print_exc()
        return jsonify({"error": str(e)}), 500


@app.route("/editor")
def editor():
    sid = session.get("sid", "")
    resume_data = _resume_store.get(sid)
    if not resume_data:
        flash("Please upload a resume first.", "warning")
        return redirect(url_for("index"))
    has_photo = "photo_id" in session
    return render_template("editor.html", resume_data=resume_data, has_photo=has_photo)


@app.route("/save", methods=["POST"])
def save_resume():
    try:
        data = request.get_json()
        if not data:
            return jsonify({"error": "No data received"}), 400
        sid = session.get("sid") or str(uuid.uuid4())[:16]
        session["sid"] = sid
        _resume_store[sid] = data
        session.modified = True
        return jsonify({"success": True, "message": "Resume data saved."})
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@app.route("/generate-template", methods=["POST"])
def generate_template():
    sid = session.get("sid", "")
    resume_data = _resume_store.get(sid)
    if not resume_data:
        return jsonify({"error": "No resume data found. Please upload first."}), 400

    try:
        body = request.get_json() or {}
        style = body.get("style", "modern")
        photo_id = session.get("photo_id", None)
        photo_base64 = _photo_store.get(photo_id) if photo_id else None
        html_template = generate_resume_template(
            resume_data, style_preference=style, photo_base64=photo_base64
        )
        # Store in server memory with a short ID (avoids 4KB session cookie limit)
        preview_id = str(uuid.uuid4())[:12]
        _preview_store[preview_id] = html_template
        # Keep only last 20 previews to avoid memory bloat
        if len(_preview_store) > 20:
            oldest = next(iter(_preview_store))
            del _preview_store[oldest]
        session["preview_id"] = preview_id
        session.modified = True
        return jsonify({"success": True, "html": html_template, "preview_id": preview_id})
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@app.route("/preview")
def preview():
    preview_id = session.get("preview_id", "")
    generated_html = _preview_store.get(preview_id, "")
    return render_template("preview.html", generated_html=generated_html)


@app.route("/preview-client")
def preview_client():
    return redirect(url_for("preview"))

@app.route("/debug-preview")
def debug_preview():
    preview_id = session.get("preview_id", "MISSING")
    html = _preview_store.get(preview_id, "")
    return jsonify({
        "preview_id": preview_id,
        "store_keys": list(_preview_store.keys()),
        "html_length": len(html),
        "session_keys": list(session.keys()),
    })


@app.route("/download-pdf", methods=["POST"])
def download_pdf():
    """
    POST { "html": "...", "name": "..." }
    Generates PDF with Playwright and streams it back.
    Zero session or disk storage required — fully Render-safe.
    """
    try:
        body = request.get_json(silent=True) or {}
        generated_html = body.get("html", "")
        candidate_name = (body.get("name", "resume") or "resume").strip()

        if not generated_html:
            return jsonify({"error": "No HTML provided"}), 400

        pdf_bytes = html_to_pdf_bytes(generated_html)
        buf = io.BytesIO(pdf_bytes)
        buf.seek(0)

        return send_file(
            buf,
            as_attachment=True,
            download_name=f"{candidate_name.replace(' ', '_')}_resume.pdf",
            mimetype="application/pdf",
        )
    except Exception as e:
        return jsonify({"error": f"PDF generation failed: {str(e)}"}), 500


@app.route("/improve-section", methods=["POST"])
def improve_section():
    try:
        body = request.get_json()
        section = body.get("section", "")
        content = body.get("content", "")
        if not section or not content:
            return jsonify({"error": "section and content are required"}), 400
        improved = improve_resume_section(section, content)
        return jsonify({"success": True, "improved": improved})
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@app.route("/clear-photo-session", methods=["POST"])
def clear_photo_session():
    """Clear session keeping only tiny ID keys — removes any old bloated data."""
    sid        = session.get("sid", "")
    photo_id   = session.get("photo_id", "")
    preview_id = session.get("preview_id", "")
    session.clear()
    if sid:        session["sid"]        = sid
    if photo_id:   session["photo_id"]   = photo_id
    if preview_id: session["preview_id"] = preview_id
    session.modified = True
    return jsonify({"success": True})


@app.route("/debug-chrome")
def debug_chrome():
    """Debug route to find Chrome/Playwright executables on Render."""
    import glob
    import shutil
    import subprocess

    results = {}

    # Search all possible playwright cache locations
    search_patterns = [
        "/opt/render/.cache/ms-playwright/**/*chrome*",
        "/opt/render/.cache/ms-playwright/**/*chromium*",
        os.path.expanduser("~/.cache/ms-playwright/**/*chrome*"),
        "/usr/bin/chrom*",
        "/usr/local/bin/chrom*",
    ]

    found_files = []
    for pattern in search_patterns:
        matches = glob.glob(pattern, recursive=True)
        found_files.extend(matches)

    results["glob_matches"] = found_files[:50]

    # Check which commands exist
    for cmd in ["google-chrome", "google-chrome-stable", "chromium", "chromium-browser"]:
        results[cmd] = shutil.which(cmd)

    # List the playwright cache dir
    try:
        out = subprocess.check_output(["find", "/opt/render/.cache/ms-playwright", "-type", "f", "-name", "*chrome*"], text=True, timeout=10)
        results["find_output"] = out.strip().split("\n")[:30]
    except Exception as e:
        results["find_error"] = str(e)

    return jsonify(results)

@app.route("/reset")
def reset():
    session.clear()
    flash("Session cleared. Start fresh!", "info")
    return redirect(url_for("index"))


if __name__ == "__main__":
    print("✅ Starting Flask server at http://localhost:5000")
    app.run(debug=True, port=5000, host="0.0.0.0", use_reloader=False)
