# Countwren

Invoices in, checked numbers out. Countwren reads invoice and receipt PDFs and phone photos with the Claude API, checks every sum, tax and date in plain code, and gives a bookkeeper one screen to put things right, approve and export to Excel or CSV.

**Claude reads, code checks, a person approves.**

**Live demo: [countwren.vercel.app](https://countwren.vercel.app)**. Press "Open the demo workspace"; there is nothing to sign up for.

> **A demo with fictional data.** The bookkeeping practice, its clients and all suppliers are made up, and so are their tax numbers. Please don't upload real documents: uploaded files are deleted after 24 hours.
>
> **The public demo shows saved readings of 19 sample documents.** Everything after the reading (checks, review, history, export) is the real code. To read your own documents, use your own Anthropic key in the app.

![The main screen: an invoice beside its values, with the sentence "The subtotal is $63.00 too high"](public/landing/screen.webp)

## What it does

- **Takes in** PDF, JPEG, PNG and WebP, up to 20 at a time. The type is checked by content, not by name. A file that is already there is noticed.
- **Reads** supplier, buyer, number, dates, currency, lines, taxes, discounts and totals with structured outputs. The model copies what is printed and never corrects it.
- **Checks** each document in 19 ways with exact decimals: lines, subtotal, tax per rate, total, amount due, dates, duplicates, missing values, tax number formats, India's GST split and more.
- **Shows the problem first**, in one sentence with the amount it is off by, and one button that puts it right. Every change runs the checks again and is written down.
- **Approves** only when a person says so. With an error left, that takes a note.
- **Finds the client** a document belongs to, by tax number, then by name.
- **History** with search, filters that live in the address, and totals per currency.
- **Exports** to Excel (documents and line items, real dates and numbers) or CSV. No cell can run as a formula.
- **UK, US and India**: VAT, sales tax, GST, and each country's way of writing numbers and dates.

## Three ways of reading

| Mode     | When                               | What happens                                                                                                                                                 | Who pays    |
| -------- | ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------- |
| Demo     | No key on the server (the default) | The 19 samples are recognised by their SHA-256 and get a pre-written reading. Other files are refused before they are stored                                 | Nobody      |
| Your key | A visitor enters their own key     | The browser sends the document straight to Anthropic. The key stays in that tab's memory and never reaches this server; a browser test watches every request | The visitor |
| Live     | `ANTHROPIC_API_KEY` is set         | The server calls Claude, with limits per visitor and a daily spend cap                                                                                       | The owner   |

All three sit behind one adapter, and every reading goes through the same schema and the same checks. Live mode is complete and tested against a stand-in for the SDK, and switched off.

## What is measured, and what isn't

|                                                       | Result                                                            | Date             |
| ----------------------------------------------------- | ----------------------------------------------------------------- | ---------------- |
| Sample documents with a problem that the checks catch | 6 of 6                                                            | 25 December 2026 |
| Clean sample documents flagged by mistake             | 0 of 13                                                           | 25 December 2026 |
| Values read correctly by AI                           | **Not measured yet: needs API credit**                            |                  |
| Cost of a live reading                                | about $0.05 to $0.11 a document, **an estimate** from list prices |                  |

The first two rows are about the checks, given the right values; `pnpm test` works them out on every run. They say nothing about how well a document is read. `pnpm eval:extract` compares the pre-written readings with the ground truth, which tests the data, not a model. `pnpm eval:extract --live` measures real readings, and asks before it spends anything.

Lighthouse for phones on the front page, 25 December 2026, on the development machine (two times the middle of three runs): performance 94 and 97, accessibility 100, best practices 100, SEO 100. `pnpm lighthouse <address>` repeats it, and CI fails under 90 / 95 / 95 / 95.

## How it is built

Next.js (App Router), TypeScript, Tailwind CSS, Radix UI, Drizzle, Postgres, Better Auth, Upstash Redis, the Anthropic TypeScript SDK, sharp, pdf.js, decimal.js, ExcelJS, Zod, Vitest, Playwright, axe.

```text
upload -> type, size, pages, hash -> sample, or stored for 24 hours
       -> reading: saved result | the visitor's browser | the server
       -> schema -> 19 checks -> flags
       -> review: fix, approve or reject -> history -> Excel or CSV
```

Some decisions worth reading:

- **Money is never a float.** Amounts are decimal strings in the database, the API and the checks (`src/lib/validation`). They become numbers only in an Excel cell.
- **A document is data.** Reading uses no tools and a fixed output schema. One of the test files is an invoice with hidden instructions in it, and it must change nothing.
- **Visitors can't see each other.** Everybody opens the same demo account, so uploads and exports belong to one visit. Every query goes through `src/lib/people.ts`, and tests try to get around it.
- **Exports aren't stored.** A stored copy would outlive an upload that has to be deleted, so a file is made when it is downloaded.
- **Deleting on time doesn't depend on a schedule.** Uploads past 24 hours go when anybody opens a page or a file of the app. A daily job at the host cleans up when nobody does.
- **Every visitor finds a fresh demo.** Everybody shares one workspace, so whoever opens it after a quiet half hour gets the samples back in their first state, in one transaction. Reading counts as work, so nobody is reset while using it (`src/lib/demo/use.ts`).

## Run it

Node.js 24.7 or newer, pnpm and an empty Postgres database. No Anthropic key.

```bash
pnpm install
cp .env.example .env.local   # fill in DATABASE_URL and the secrets; the file explains each line
pnpm db:migrate
pnpm db:seed
pnpm dev                     # http://localhost:3200
```

| Command              |                                                                                              |
| -------------------- | -------------------------------------------------------------------------------------------- |
| `pnpm test`          | unit, golden and integration tests; needs `DATABASE_URL` for a test database                 |
| `pnpm e2e`           | browser tests of the built app (`pnpm build` first), with accessibility checks on every page |
| `pnpm eval:extract`  | the pre-written readings against the ground truth                                            |
| `pnpm samples:build` | makes the 19 sample documents again from `scripts/samples/data`                              |
| `pnpm db:reset-demo` | puts the demo workspace back to its first state                                              |
| `pnpm online:setup`  | prepares a hosted copy; keys go into hidden prompts                                          |

To turn on live mode, set `ANTHROPIC_API_KEY` on the server and a spend limit in the Anthropic Console. `DAILY_SPEND_CAP_USD` (1.00) stops the app for the day.

## Credits

- App fonts: Figtree and JetBrains Mono. Sample document fonts: Source Serif 4, Source Sans 3, Work Sans, Archivo Narrow, Libre Franklin, Barlow Condensed, Bitter, Lora, Oswald, Playfair Display, Rubik, Courier Prime, Noto Sans, Noto Sans Devanagari, Kalam. All under the SIL Open Font Licence.
- Icons: Tabler Icons (MIT).
- The sample documents, also the "photos", are made by the scripts in `scripts/samples`.

## Licence

All rights reserved. The code is here to be read; see [LICENSE](LICENSE).
