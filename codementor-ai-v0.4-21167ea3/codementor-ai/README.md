# CodeMentor AI · Personal Programming Academy

## Release 0.4: exam-prep MVP

This is a runnable Next.js application, not a static prototype. Open it without credentials and you will see a setup page. After connecting Supabase, the application supports private student accounts, dashboard, courses, uploads, chapter and topic organization, notes, lecture completion, source downloads, library filters, and full-text search. Gemini is optional for English or Arabic lecture guides, the AI Tutor and quiz generation. Existing quizzes do not need Gemini to take or grade.

### 1. Run the application locally

Requires **Node.js 22+** and npm. From the extracted folder:

```sh
npm ci
npm run dev
```

Open `http://localhost:3000`. If Windows PowerShell blocks `npm.ps1`, use `npm.cmd ci` and `npm.cmd run dev` in that same folder, without changing your execution policy. To run a production build locally, use `npm run build` and `npm start` instead. Deploy to a **Node.js** host, not GitHub Pages or another static site host. No hosting, Supabase project, or Gemini account is included. Never upload `.env.local` to a repository.

### 2. Enable accounts, courses, and uploads

1. In your Supabase project, use **SQL Editor → New query**. Paste and run each file once, in this order, one query at a time:
   - `supabase/migrations/001_academy.sql` (courses, lecture storage, search, progress)
   - `supabase/migrations/002_ai_tutor.sql` (tutor retrieval and AI limits)
   - `supabase/migrations/003_quizzes.sql` (quizzes, timed attempts, answer saving and grading)
   If 001 or 002 already ran successfully in this project, skip the completed scripts and run only the remaining ones. Replacing the local app folder does not erase your existing Supabase data. When upgrading, copy `.env.local` privately into the new version’s folder rather than overwriting it with the example.
2. Copy `.env.local.example` to `.env.local`. Open your Supabase project. In the **Connect** dialog, copy the **Project URL** to `NEXT_PUBLIC_SUPABASE_URL`. In the same dialog, or **Project Settings → API Keys**, find **Publishable key** and copy it to `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. If you specifically use the legacy `anon` key under **Legacy API Keys**, paste that value into the same variable instead. These are the only Supabase values needed. Never use a `service_role`, `sb_secret_`, or database password here.
3. In Supabase **Authentication**, set the Site URL to the exact origin (for local development, `http://localhost:3000`). If email confirmation is enabled, edit **Emails > Confirm signup** so its link points to the app's confirmation endpoint:

```html
<a href="{{ .SiteURL }}/account/callback?token_hash={{ .TokenHash }}&amp;type=email">Confirm your CodeMentor AI account</a>
```

   Supabase's default email sender may restrict who it sends to. For a personal test, use an eligible email on the Supabase project. If your setup uses custom SMTP, configure that in Supabase, not in this app. For a private personal deployment, disable public sign-ups in Supabase after establishing your own account if you don't want other users to register.
4. Restart the app and create your student account. Add a course, then upload a lecture in **My Lectures**.

### 3. Optional: enable lecture guides, tutor and quiz generation

Set `GEMINI_API_KEY` and `GEMINI_MODEL` in `.env.local` or the host's server-only environment settings, then restart. Use a model ID supported by your Gemini project that accepts structured JSON output. The example uses `gemini-3.5-flash-lite`. Google lists free-tier standard input and output for this model, subject to project eligibility and quotas. If you want to avoid charges, use a project with billing off. The [pricing page](https://ai.google.dev/gemini-api/docs/pricing?hl=en&v=20261011) says free-tier data may be used to improve Google products; do not send sensitive or restricted course material. Do not prefix either setting with `NEXT_PUBLIC_`. The Settings page reports whether these values are present, not whether Google has accepted them. Select **Generate study guide** from a lecture when you want to send excerpts to Gemini. The app sends selected text excerpts, not the original file or your private notes. Review course permissions and Google's terms before sharing university materials. No automatic Gemini requests run on upload. The app limits guide and tutor requests together to 12 calls per rolling hour and 35 per rolling day per user across guides, tutor and quiz generation, in addition to any provider limits. Your project quotas and any billing conditions apply.

See [Supabase key documentation](https://supabase.com/docs/guides/getting-started/api-keys), [Supabase Next.js auth setup](https://supabase.com/docs/guides/getting-started/tutorials/with-nextjs), and [Gemini API key documentation](https://ai.google.dev/gemini-api/docs/api-key/).

### What is implemented

- Responsive academy layout, all nine navigation sections, global search, recent activity, profile settings, loading/error states, sign-up and sign-in via Supabase SSR.
- Create/edit courses and move lectures between owned courses. Add or change chapter/topic labels. Download originals privately. Save private notes and toggle completion.
- Text extraction for PDF (page labels), PPTX (slide labels), DOCX (text section labels), UTF-8 TXT and common source files (line ranges). No code from an upload is executed. Global search indexes only text, notes and titles belonging to the signed-in account.
- Dashboard completion, study minutes and streak from actual use. A minute is saved after 60 seconds of foreground lecture time; it pauses on an unfocused tab or five minutes without input. The dashboard uses Cairo dates. Average quiz score comes from your own submitted quizzes.
- Optional English/Arabic AI lecture guide: summary, concepts, definitions, examples, takeaways and potential exam questions. Each item must cite an actual supplied excerpt and guide output is stored only after validation. Citation IDs are validated, but this does not prove the model's claims are accurate. The app shows excerpt coverage and keeps source text available for comparison.

- **AI Tutor:** search lecture excerpts in the selected course/lecture, ask in Arabic or English, switch explanation level, and open cited source sections. The app verifies that displayed source quotes exist verbatim. Session history is scoped to the account, mode and selected material in the current browser tab, with a Clear chat button. General knowledge is labeled and does not use course materials.

- **Timed practice quizzes:** choose a course, optionally a chapter or lecture, difficulty, Arabic or English, 3–12 questions, and a duration of 1–60 minutes. Single-choice multiple choice, true/false, fill-in choices and predict-the-output are supported. A separately uploaded instructor sample can guide style only. Gemini output must pass exact source quote and format checks before saving. The server owns the timer and grading; answers are saved as you select them. There is a question navigator, answer review, score and topics to revisit.

### Limits and what's next

- 4 MiB per file, up to 200 PDF pages, 300 extracted sections and 700,000 characters. Scanned/image-only PDFs require OCR before upload. Legacy `.doc`/`.ppt` need to be saved as `.docx`/`.pptx`; password-protected documents, embedded media, handwriting, and slide speaker notes are not supported. DOCX section labels are sequential, not printed page numbers.
- No course or original-file deletion UI in this release. Supabase owners can manage storage and rows. Upload failures attempt to remove an orphaned original; check the private bucket if the app reports cleanup failed.
- Full-text search plus literal matching, no embeddings, no index of AI-generated guides. Search returns up to 40 material matches. Tutor retrieval is lexical, not semantic; ask with terms from the original material or select one lecture. Only a bounded set of excerpts goes to Gemini. The tutor may miss material elsewhere in a lecture. Not a substitute for checking your actual exam syllabus or the instructor's materials.
- **Not in this MVP:** narrated slides, C++/Python/JavaScript execution, video studio, short/open-response grading, hidden programming test cases, adaptive planning and flashcards. A timed attempt can be opened again but cannot be paused; after expiry the app grades saved responses when that quiz is open or reopened. Quiz answer keys are AI-generated, not independently compiled or checked by your instructor. None of those features are simulated. There's no public deployment or ready-to-sign-in URL in this delivery.

### Verification

```sh
npm run typecheck
npm test
npm run build
CHROME_BIN=/path/to/chromium npm run test:browser
```

The tests cover real PDF/PPTX/DOCX/UTF-8 extracts, invalid uploads, PostgreSQL migration, atomic index writes, search and cross-account privacy through the schema. Browser tests exercise the production build with no configuration and separate test-only Supabase/Gemini doubles. They test the app’s course/upload/download/notes/completion/search flows. Those tests do not replace a production smoke test on your hosted Supabase project, confirmation emails, Storage, and a real Gemini request. A browser run uses Chrome at `/usr/bin/google-chrome` unless `CHROME_BIN` is set.
