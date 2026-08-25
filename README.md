# Flash — AI Flashcard Generator

Upload a text-based PDF and receive an AI-generated flashcard deck. Built with Next.js 14 (App Router), Clerk, Supabase Storage, Firebase Firestore, OpenRouter, and Stripe.

## How it works

1. **Authenticate** — Clerk protects dashboard routes.
2. **Upload** — the browser uploads a PDF to Supabase Storage under `users/{clerkUserId}/files/{fileId}`.
3. **Save metadata** — `actions/saveFileMetadata.ts` uses Firebase Admin after Clerk verifies the requesting user.
4. **Generate** — `actions/generateFlashcards.ts` downloads the PDF, extracts selectable text with LangChain's `PDFLoader`, and sends a bounded excerpt to OpenRouter. Generated cards are saved to Firestore.
5. **Read and delete** — authenticated server actions load a user's decks and flashcards. Deleting a deck removes its Firestore records and the matching Supabase PDF.

## Why Firestore and Supabase?

Firebase Storage was replaced with Supabase Storage to avoid requiring a Firebase Blaze billing account for a demo project. Firestore remains the structured-data store for file metadata and flashcards. This keeps the migration focused while retaining a clear security boundary: browser clients do not access Firestore directly.

## Setup

```bash
npm install
Copy-Item .env.example .env.local
npm run dev
```

Fill `.env.local` with the Clerk, Firebase, Supabase, OpenRouter, and Stripe values documented in `.env.example`.

## Deploy to Vercel from GitHub

1. Create a new GitHub repository and upload this project. Do not upload `.env.local`, `node_modules`, or `.next`.
2. In Vercel, select **Add New... → Project**, import the GitHub repository, and keep the detected Next.js settings.
3. Add every variable from `.env.example` under **Project Settings → Environment Variables**. Use the production values for the selected environment.
4. In Clerk, add the Vercel production URL to the allowed origins and redirect URLs. Use the generated URL first, then repeat this for the final custom domain if you add one.
5. Confirm the Supabase `pdfs` bucket, upload policy, Firestore rules, Stripe keys, and OpenRouter key are configured as described below.
6. Deploy. Vercel runs `npm run build` automatically; future pushes to the connected GitHub branch trigger new deployments.

Before pushing, verify the production build locally:

```bash
npm run build
```

Never commit `.env.local`, Firebase private keys, Stripe secret keys, Supabase secret keys, or OpenRouter API keys.

## Supabase Storage setup

Install the browser/server SDK:

```bash
npm install @supabase/supabase-js
```

In Supabase, open **Project Settings → API** and copy the project URL, publishable/anon key, and secret key. Add them to `.env.local`:

```env
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your_publishable_or_anon_key
NEXT_PUBLIC_SUPABASE_BUCKET=pdfs
SUPABASE_SECRET_KEY=your_server_only_secret_key
```

`SUPABASE_SECRET_KEY` must never be prefixed with `NEXT_PUBLIC_`, committed to Git, or used in browser code. It is only used by the server-side delete action.

Create the bucket from **Storage → New bucket**, with these settings:

- Name: `pdfs`
- Public bucket: enabled
- Maximum file size: 20 MB
- Allowed MIME type: `application/pdf`

Alternatively, run this in the Supabase SQL Editor:

```sql
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'pdfs',
  'pdfs',
  true,
  20971520,
  array['application/pdf']::text[]
)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;
```

Add an insert-only policy for the browser upload client:

```sql
drop policy if exists "Allow PDF uploads only" on storage.objects;

create policy "Allow PDF uploads only"
on storage.objects
for insert
to anon
with check (bucket_id = 'pdfs');
```

Do not add broad `SELECT`, update, or delete policies. Downloads use the public object URL, while deletion uses the server-only Supabase secret key.

Optional: install the Supabase CLI for future local migrations and project linking:

```bash
npx supabase --help
npx supabase login
npx supabase link --project-ref your-project-ref
```

Firestore can deny all browser access because reads and writes are made through server actions:

```txt
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /{document=**} {
      allow read, write: if false;
    }
  }
}
```

## Demo flow

1. Sign in and upload a text-based PDF.
2. Wait for the deck to generate.
3. Open a deck from the dashboard and navigate between cards.
4. Delete a deck with the trash button.

## Known limitations

- Scanned/image-only PDFs need OCR and are not supported.
- Free OpenRouter models may be rate-limited or temporarily unavailable. The app defaults to `openrouter/free`; set `OPENROUTER_MODEL` to pin a supported model.
- A public storage bucket makes PDFs accessible to anyone who has the exact object URL. For production, use private storage with short-lived signed URLs and a Clerk-to-Supabase JWT integration.

## Interview talking points

- **Why Supabase Storage?** It provides a practical no-card storage option for a portfolio project while Firestore continues to serve existing structured data.
- **How is data scoped to a user?** Server actions call Clerk `auth()` and use its verified user ID when addressing `users/{userId}/...` in Firestore.
- **What would change in production?** Private object storage with signed URLs, an identity bridge for storage policies, OCR for scanned PDFs, and a background job for long-running generation.
