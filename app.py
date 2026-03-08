

import os
import sys
import json
import uuid
import tempfile
import requests
import re
import base64
from flask_session import Session
from flask import (
    Flask,
    render_template,
    request,
    redirect,
    url_for,
    session,
    jsonify,
    send_file,
    flash,
)
from werkzeug.utils import secure_filename
import pdfplumber

# ── Groq API ────────────────────────────────────────────────────────────────
GROQ_API_KEY =  os.environ.get("GROQ_API_KEY", "")
MODEL = "meta-llama/llama-4-scout-17b-16e-instruct"
BASE_URL = "https://api.groq.com/openai/v1/chat/completions"


def call_groq(prompt: str, max_tokens: int = 4000) -> str:
    headers = {
        "Authorization": f"Bearer {GROQ_API_KEY}",
        "Content-Type": "application/json"
    }
    payload = {
        "model": MODEL,
        "messages": [{"role": "user", "content": prompt}],
        "max_tokens": max_tokens,
        "temperature": 0.7
    }
    response = requests.post(BASE_URL, headers=headers, json=payload, timeout=60)
    response.raise_for_status()
    data = response.json()
    return data["choices"][0]["message"]["content"]


def extract_resume_data(resume_text: str) -> dict:
    prompt = f"""You are an expert resume parser. Extract structured data from the resume text below.
Return ONLY a valid JSON object with no extra text, markdown, or explanation.
The JSON must have these exact keys: name, email, phone, summary, skills, education, work_experience, projects, certifications.
- skills: list of strings
- education: list of objects with: degree, institution, year, gpa
- work_experience: list of objects with: title, company, duration, responsibilities (list of strings)
- projects: list of objects with: name, description, technologies (list of strings)
- certifications: list of strings
If a field has no data, use empty list [] or empty string.
IMPORTANT: Return only pure JSON. No markdown. No code fences. No extra text. No trailing commas.

Resume text:
{resume_text}"""

    raw = call_groq(prompt, max_tokens=3000)
    raw = raw.strip()

    if "```json" in raw:
        raw = raw.split("```json")[1].split("```")[0].strip()
    elif "```" in raw:
        raw = raw.split("```")[1].split("```")[0].strip()

    start = raw.find("{")
    end = raw.rfind("}") + 1
    if start != -1 and end > start:
        raw = raw[start:end]

    raw = re.sub(r',\s*}', '}', raw)
    raw = re.sub(r',\s*]', ']', raw)

    try:
        return json.loads(raw)
    except json.JSONDecodeError as e:
        print(f"JSON parse error: {e}")
        print(f"Raw response: {raw[:500]}")
        return {
            "name": "",
            "email": "",
            "phone": "",
            "summary": "",
            "skills": [],
            "education": [],
            "work_experience": [],
            "projects": [],
            "certifications": []
        }


def generate_resume_template(resume_data: dict, style_preference: str = "modern", photo_base64: str = None) -> str:
    data_str = json.dumps(resume_data, indent=2)

    photo_instruction = ""
    photo_html = ""
    if photo_base64:
        photo_instruction = "8. Include the user photo in the top section of the resume using this exact img tag: <img src='PHOTO_PLACEHOLDER' class='resume-photo' />"
        photo_html = f"data:image/jpeg;base64,{photo_base64}"

    prompt = f"""You are an expert UI/UX designer and HTML/CSS developer specializing in beautiful resume templates.
Generate a complete, self-contained HTML resume with embedded CSS.
RULES:
1. Return ONLY the full HTML document starting with <!DOCTYPE html> — no markdown, no explanation.
2. The design must be UNIQUE, MODERN, and PROFESSIONAL.
3. Use Google Fonts via a <link> tag.
4. Embed ALL CSS in a <style> tag inside <head>.
5. Use creative layouts: sidebar, timeline, cards, accent colors — NOT a generic single-column.
6. Make it print-friendly with @media print CSS.
7. Use the EXACT data provided — do not invent information.
{photo_instruction}
9. If a section has no data, hide it completely using display:none — do NOT leave empty space.
10. Use creative accent colors, not just black and white.
11. Style the photo as a circular profile image if included: .resume-photo {{ width:120px; height:120px; border-radius:50%; object-fit:cover; border: 3px solid accent-color; }}
12. CRITICAL: Do NOT add unnecessary blank spaces, empty divs, or extra padding between sections.
13. CRITICAL: Every section must be compact and tight — no wasted whitespace anywhere.
14. CRITICAL: If a list or section is empty, completely hide it using display:none — do not render it at all.
15. CRITICAL: Use consistent spacing — maximum 16px gap between sections.
16. CRITICAL: All project cards must be compact — no extra margins or padding inside project items.
17. CRITICAL: The final resume must fit cleanly on 1-2 pages with zero blank areas.
18. CRITICAL: Never leave empty space between project items or any other repeated elements.

Style direction: {style_preference}

Resume data:
{data_str}

Return only the complete HTML document."""

    html = call_groq(prompt, max_tokens=4000)
    html = html.strip()

    if "```html" in html:
        html = html.split("```html")[1].split("```")[0].strip()
    elif "```" in html:
        parts = html.split("```")
        for part in parts:
            if part.strip().startswith("<!DOCTYPE") or part.strip().startswith("<html"):
                html = part.strip()
                break
            elif part.startswith("html"):
                html = part[4:].strip()
                break

    # Replace photo placeholder with actual base64 image
    if photo_base64:
        html = html.replace("PHOTO_PLACEHOLDER", photo_html)

    return html


def improve_resume_section(section_name: str, current_content: str) -> str:
    prompt = f"""You are a professional resume writer. Improve the given resume section to be more impactful, concise, and ATS-friendly.
Return ONLY the improved text, no explanation.

Section: {section_name}
Content: {current_content}"""
    return call_groq(prompt, max_tokens=800)


# ── Flask App ────────────────────────────────────────────────────────────────
app = Flask(__name__)
app.secret_key = "my-super-secret-key-12345"
app.config["SESSION_TYPE"] = "filesystem"
app.config["SESSION_FILE_DIR"] = os.path.join(os.path.dirname(__file__), "flask_session")
app.config["SESSION_PERMANENT"] = False
app.config["MAX_CONTENT_LENGTH"] = 16 * 1024 * 1024
Session(app)
UPLOAD_FOLDER = os.path.join(os.path.dirname(__file__), "uploads")
ALLOWED_EXTENSIONS = {"pdf"}
ALLOWED_IMAGE_EXTENSIONS = {"png", "jpg", "jpeg", "webp"}

app.config["UPLOAD_FOLDER"] = UPLOAD_FOLDER
app.config["MAX_CONTENT_LENGTH"] = 16 * 1024 * 1024

os.makedirs(UPLOAD_FOLDER, exist_ok=True)


def allowed_file(filename: str) -> bool:
    return "." in filename and filename.rsplit(".", 1)[1].lower() in ALLOWED_EXTENSIONS


def allowed_image(filename: str) -> bool:
    return "." in filename and filename.rsplit(".", 1)[1].lower() in ALLOWED_IMAGE_EXTENSIONS

ALLOWED_EXTENSIONS = {"pdf"}
ALLOWED_IMAGE_EXTENSIONS = {"png", "jpg", "jpeg", "webp"}
def extract_text_from_pdf(filepath: str) -> str:
    text_parts = []
    with pdfplumber.open(filepath) as pdf:
        for page in pdf.pages:
            page_text = page.extract_text()
            if page_text:
                text_parts.append(page_text)
    return "\n\n".join(text_parts)


def html_to_pdf_bytes(html_content: str) -> bytes:
    try:
        from weasyprint import HTML
        pdf_bytes = HTML(string=html_content).write_pdf()
        return pdf_bytes
    except Exception as e:
        raise RuntimeError(f"PDF generation failed: {e}")


@app.route("/")
def index():
    return render_template("index.html")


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
        session["resume_data"] = structured_data
        session["uploaded_filename"] = filename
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
    if "photo" not in request.files:
        return jsonify({"error": "No photo uploaded"}), 400

    photo = request.files["photo"]
    if photo.filename == "":
        return jsonify({"error": "No photo selected"}), 400

    if not allowed_image(photo.filename):
        return jsonify({"error": "Only PNG, JPG, JPEG, WEBP allowed"}), 400

    try:
        photo_bytes = photo.read()
        photo_base64 = base64.b64encode(photo_bytes).decode("utf-8")
        session["photo_base64"] = photo_base64
        session.modified = True
        return jsonify({"success": True, "message": "Photo uploaded successfully!"})
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@app.route("/editor")
def editor():
    resume_data = session.get("resume_data")
    if not resume_data:
        flash("Please upload a resume first.", "warning")
        return redirect(url_for("index"))
    has_photo = "photo_base64" in session
    return render_template("editor.html", resume_data=resume_data, has_photo=has_photo)


@app.route("/save", methods=["POST"])
def save_resume():
    try:
        data = request.get_json()
        if not data:
            return jsonify({"error": "No data received"}), 400
        session["resume_data"] = data
        session.modified = True
        return jsonify({"success": True, "message": "Resume data saved."})
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@app.route("/generate-template", methods=["POST"])
def generate_template():
    resume_data = session.get("resume_data")
    if not resume_data:
        return jsonify({"error": "No resume data found. Please upload first."}), 400

    try:
        body = request.get_json() or {}
        style = body.get("style", "modern")
        photo_base64 = session.get("photo_base64", None)
        html_template = generate_resume_template(resume_data, style_preference=style, photo_base64=photo_base64)
        session["generated_html"] = html_template
        session.modified = True
        return jsonify({"success": True, "html": html_template})
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@app.route("/preview")
def preview():
    generated_html = session.get("generated_html")
    if not generated_html:
        flash("Please generate a template first.", "warning")
        return redirect(url_for("editor"))
    return render_template("preview.html", generated_html=generated_html)


@app.route("/download-pdf")
def download_pdf():
    generated_html = session.get("generated_html")
    if not generated_html:
        flash("No generated resume found. Please generate a template first.", "warning")
        return redirect(url_for("editor"))

    try:
        pdf_bytes = html_to_pdf_bytes(generated_html)
        tmp = tempfile.NamedTemporaryFile(delete=False, suffix=".pdf")
        tmp.write(pdf_bytes)
        tmp.close()

        resume_data = session.get("resume_data", {})
        candidate_name = resume_data.get("name", "resume").replace(" ", "_")

        return send_file(
            tmp.name,
            as_attachment=True,
            download_name=f"{candidate_name}_resume.pdf",
            mimetype="application/pdf",
        )
    except Exception as e:
        flash(f"PDF generation failed: {str(e)}", "danger")
        return redirect(url_for("preview"))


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


@app.route("/reset")
def reset():
    session.clear()
    flash("Session cleared. Start fresh!", "info")
    return redirect(url_for("index"))


if __name__ == "__main__":
    print("✅ Starting Flask server at http://localhost:5000")
    app.run(debug=True, port=5000, host="0.0.0.0", use_reloader=False)