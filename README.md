# AI Resume & JD Match Analyzer

A mobile-first web app built from the Bytecode Trainings project brief that accepts a PDF resume (up to 4 MB, up to 5 pages), extracts its text with `pdfplumber`, evaluates it against two reference 3-month internship Job Descriptions using the Google Gemini API, emails the report via Gmail SMTP, saves each entry to a Google Sheet, and offers an admin-only Excel export (`applicants.xlsx`) with a formula-driven `Summary` sheet.

> **Learning & screening tool:** This app does not promise a job or an internship. On Gemini's free tier, Google may use submitted text to improve its products — test only with made-up sample resumes.

## Folder Structure

```text
├── app.py              # FastAPI server, PDF parsing, Gemini call, /analyze & /export-excel
├── mailer.py           # Gmail SMTP SSL email sender
├── storage.py          # Google Sheet webhook + admin-only openpyxl Excel export
├── requirements.txt
├── .env.example        # Placeholder variable names only
├── .gitignore          # Blocks .env, .venv, *.xlsx, __pycache__, .vercel
└── public/
    ├── index.html      # Mobile-first applicant form & results dashboard
    ├── style.css
    └── app.js          # Calls relative /analyze and /export-excel
```

## 1. Environment Variables (`.env`)

Copy `.env.example` to `.env` and fill in your real values (never commit `.env` to GitHub):

```env
GEMINI_API_KEY=your_gemini_key
GEMINI_MODEL=gemini-3.5-flash-lite
GMAIL_USER=yourproject@gmail.com
GMAIL_APP_PASSWORD=your_16_character_app_password
SHEET_WEBHOOK_URL=your_apps_script_web_app_url
SHEET_SECRET=a_long_random_text
ADMIN_KEY=another_long_random_text
```

### Gmail App Password
1. Turn on **2-Step Verification** on a separate project Gmail account.
2. Open `https://myaccount.google.com/apppasswords` and create an App Password (e.g. `resume-analyzer`).
3. Paste the 16-character password into `GMAIL_APP_PASSWORD`. Never use your normal Gmail password.

### Google Sheet Setup
Create a Google Sheet with a tab named **`Submissions`** and these headings in Row 1 (exact order):

`timestamp`, `full_name`, `email`, `phone`, `passout_year`, `target_track`, `wants_internship`, `consent_given`, `match_score`, `verdict`, `matched_skills`, `missing_skills`, `ai_summary`, `resume_file`, `email_sent`

Then open **Extensions → Apps Script**, paste the code below, save, add `SHEET_SECRET` under **Project Settings → Script Properties**, and deploy as **Web app** (*Execute as: Me*, *Who has access: Anyone*):

```javascript
function doPost(e) {
  const body = JSON.parse(e.postData.contents);
  const secret = PropertiesService.getScriptProperties()
    .getProperty('SHEET_SECRET');
  if (!secret || body.secret !== secret) return reply({ok: false});
  const sheet = SpreadsheetApp.getActive().getSheetByName('Submissions');
  if (body.action === 'list')
    return reply({ok: true, rows: sheet.getDataRange().getValues()});
  // Leading ' keeps text as text and blocks formula injection
  sheet.appendRow(body.row.map(v => typeof v === 'string' ? "'" + v : v));
  return reply({ok: true});
}
function reply(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
```

Copy the Web App URL into `SHEET_WEBHOOK_URL`.

## 2. Run Locally

```powershell
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
uvicorn app:app --reload
```

Open `http://127.0.0.1:8000` in your browser. Check `http://127.0.0.1:8000/health` to see which integrations (`gemini_configured`, `email_configured`, `sheet_configured`) are active.

## 3. Deploy to GitHub & Vercel

1. Run `git init`, `git add .`, and `git status` — confirm `.env` and `*.xlsx` are **not** listed.
2. Push to a new GitHub repository.
3. Import the repository at `https://vercel.com/new`.
4. Add all 7 variables from `.env.example` under **Environment Variables** in Vercel.
5. Click **Deploy** and test the live `.vercel.app` link on desktop and mobile.
