import type { Metadata } from "next";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { FullPageLink } from "@/components/ui/full-page-link";
import { WrenMark } from "@/components/ui/wren-mark";
import { formatDate } from "@/lib/format/dates";
import { CHECKS, RESULTS } from "@/lib/landing/checks";

export const metadata: Metadata = {
  title: { absolute: "Countwren: invoices in, checked numbers out" },
  alternates: { canonical: "/" },
};

const OpenDemo = ({ onBlue }: { onBlue?: boolean }) => (
  <form action="/demo" method="post">
    <Button type="submit" size="lg" variant={onBlue ? "white" : "primary"}>
      Open the demo workspace
    </Button>
  </form>
);

const link = "font-bold underline underline-offset-4 inline-flex min-h-11 items-center";

export default function Home() {
  return (
    <>
      <main>
        <Hero />
        <WhatItChecks />
        <Tested />
        <HowItWorks />
      </main>
      <Footer />
    </>
  );
}

function Hero() {
  return (
    <section className="overflow-hidden bg-primary px-4 pt-6 text-on-primary sm:px-8 lg:px-16 lg:pt-8">
      <div className="mx-auto max-w-328">
        <p className="flex items-center gap-3 text-lg font-extrabold tracking-[-0.3px]">
          <WrenMark size={40} />
          Countwren
        </p>
        <div className="mt-8 grid gap-x-16 gap-y-6 lg:mt-12 lg:grid-cols-[auto_minmax(0,1fr)] lg:items-end">
          <h1 className="text-[clamp(1.5rem,8.2vw,2.375rem)] leading-[1.08] tracking-[-1px] sm:text-3xl sm:tracking-[-2px]">
            Invoices&nbsp;in. <br />
            Checked&nbsp;numbers&nbsp;out.
          </h1>
          <div className="max-w-lg">
            <p className="text-md font-medium">
              Countwren reads invoices and receipts, PDF or phone photo, and checks every sum, tax
              and date. A bookkeeper sees what is wrong, puts it right, and exports to Excel.
            </p>
            <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-2">
              <OpenDemo onBlue />
              <a href="#checks" className={`${link} focus-on-primary`}>
                What it checks
              </a>
            </div>
          </div>
        </div>
        <picture>
          <source
            media="(max-width: 639px)"
            srcSet="/landing/screen-phone.webp"
            width={780}
            height={1500}
          />
          {/* Already in the right sizes and formats, so there is nothing for the server to do. */}
          <img
            src="/landing/screen.webp"
            srcSet="/landing/screen.webp 1440w, /landing/screen-large.webp 2880w"
            sizes="(min-width: 1440px) 1312px, 94vw"
            width={1440}
            height={900}
            fetchPriority="high"
            alt="The main screen: a courier's invoice beside its values, and the sentence “The subtotal is $63.00 too high” with a button that puts it right."
            className="mt-8 h-auto w-full rounded-t-card shadow-doc sm:mt-12 sm:mb-12 sm:rounded-card"
          />
        </picture>
      </div>
    </section>
  );
}

function WhatItChecks() {
  return (
    <section
      id="checks"
      className="mx-auto grid max-w-328 gap-x-16 gap-y-6 px-4 py-14 sm:px-8 lg:grid-cols-[19rem_minmax(0,1fr)] lg:py-20 xl:px-0"
    >
      <div className="lg:sticky lg:top-10 lg:self-start">
        <h2 className="text-2xl tracking-[-1px]">What it checks</h2>
        <p className="mt-3 text-md">
          19 checks run on every document, in plain code with exact decimals. AI reads the page. It
          never does the sums.
        </p>
        <dl className="mt-5 space-y-2">
          <div className="flex items-center gap-3">
            <dt className="w-18">
              <Badge tone="error">Error</Badge>
            </dt>
            <dd>Fix it, or approve it with a note.</dd>
          </div>
          <div className="flex items-center gap-3">
            <dt className="w-18">
              <Badge tone="warning">Warning</Badge>
            </dt>
            <dd>Worth a look before you approve.</dd>
          </div>
        </dl>
      </div>
      <div className="rounded-card bg-surface px-4 pb-2 sm:px-6">
        <table className="block w-full text-left sm:table">
          <caption className="sr-only">The 19 checks, with an example for each</caption>
          <thead className="sr-only">
            <tr>
              <th scope="col">Check</th>
              <th scope="col">Example of what it finds</th>
              <th scope="col">How serious</th>
            </tr>
          </thead>
          {CHECKS.map(({ title, checks }) => (
            <tbody key={title} className="block sm:table-row-group">
              <tr className="block sm:table-row">
                <th
                  scope="rowgroup"
                  colSpan={3}
                  className="block pt-5 pb-2 text-md font-extrabold sm:table-cell"
                >
                  {title}
                </th>
              </tr>
              {checks.map(([code, severity, check, example]) => (
                <tr
                  key={code}
                  className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 border-t border-divider py-2.5 sm:table-row"
                >
                  <th scope="row" className="font-semibold sm:py-2.5 sm:pr-6">
                    {check}
                  </th>
                  <td className="text-ink-muted max-sm:order-last max-sm:col-span-2 sm:pr-6">
                    {example}
                  </td>
                  <td className="sm:text-right">
                    <Badge tone={severity}>{severity === "error" ? "Error" : "Warning"}</Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          ))}
        </table>
      </div>
    </section>
  );
}

const SAMPLES = Array.from(
  { length: RESULTS.documents },
  (_, i) => `S${String(i + 1).padStart(2, "0")}`,
);

function Tested() {
  const day = formatDate(RESULTS.measured);
  const rows = [
    {
      what: "Documents with a problem, and caught",
      result: `${RESULTS.problemsCaught} of ${RESULTS.withProblem}`,
      day,
    },
    {
      what: "Clean documents flagged by mistake",
      result: `${RESULTS.cleanFlagged} of ${RESULTS.clean}`,
      day,
    },
    {
      what: "Values read correctly by AI",
      result: "Not measured yet: needs API credit",
      day: null,
    },
  ];
  return (
    <section className="bg-surface">
      <div className="mx-auto grid max-w-328 gap-x-16 gap-y-8 px-4 py-14 sm:px-8 lg:grid-cols-2 lg:py-20 xl:px-0">
        <div>
          <h2 className="text-2xl tracking-[-1px]">Tested on {RESULTS.documents} documents</h2>
          <p className="mt-3 max-w-xl text-md">
            {RESULTS.pdfs} PDFs and {RESULTS.photos} photos from the US, the UK and India, made for
            this demo. One is written by hand, one is a crumpled receipt.
          </p>
          <dl className="mt-6">
            {rows.map((row) => (
              <div
                key={row.what}
                className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 border-t border-divider py-3.5"
              >
                <dt className="font-semibold">{row.what}</dt>
                <dd className={row.day ? "text-right" : "font-semibold text-ink-muted"}>
                  {row.day ? (
                    <>
                      <span className="num text-total font-bold">{row.result}</span>
                      <span className="block text-label text-ink-muted">{row.day}</span>
                    </>
                  ) : (
                    row.result
                  )}
                </dd>
              </div>
            ))}
          </dl>
          <p className="mt-3 max-w-xl text-label text-ink-muted">
            The first two rows are about the checks, given the right values. They say nothing about
            how well a document is read.
          </p>
        </div>
        <ul className="grid grid-cols-5 gap-2 self-center sm:gap-3" aria-hidden="true">
          {SAMPLES.map((id) => (
            <li key={id} className="h-20 overflow-hidden rounded-mark bg-canvas sm:h-28">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={`/landing/samples/${id}.webp`}
                alt=""
                width={200}
                height={267}
                loading="lazy"
                className="mx-auto h-auto w-4/5 translate-y-2.5"
              />
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

const STEPS = [
  ["Add documents", "Drop in up to 20 PDFs or photos. A file that is already there is noticed."],
  [
    "They are read",
    "Claude, an AI model, copies what is printed: supplier, dates, lines, tax, total.",
  ],
  ["The numbers are checked", "Whatever doesn't add up comes first, with the amount it is off by."],
  ["A person decides", "Fix it, approve it or reject it. Every change is written down."],
  ["Export", "Approved documents go to Excel or CSV, with a row for each document and line."],
] as const;

function HowItWorks() {
  return (
    <section className="mx-auto max-w-2xl px-4 py-14 sm:px-8 lg:py-20">
      <h2 className="text-2xl tracking-[-1px]">How it works</h2>
      <ol className="mt-6 space-y-5">
        {STEPS.map(([title, text], i) => (
          <li key={title} className="grid grid-cols-[2.25rem_minmax(0,1fr)] gap-x-3">
            <span aria-hidden="true" className="num text-lg font-bold text-primary">
              {i + 1}
            </span>
            <div>
              <h3 className="text-md">{title}</h3>
              <p className="mt-0.5 text-md text-ink-muted">{text}</p>
            </div>
          </li>
        ))}
      </ol>
      <div className="mt-10 rounded-card bg-primary-wash p-5 sm:p-6">
        <h3 className="text-md">Runs for $0 as a demo</h3>
        <p className="mt-1">
          The demo shows saved readings of the 19 sample documents. The checks, the review and the
          export are the real thing. Reading your own files needs your own Anthropic key, and costs
          about $0.05 to $0.11 a document (estimate).
        </p>
        <div className="mt-5">
          <OpenDemo />
        </div>
      </div>
    </section>
  );
}

function Footer() {
  return (
    <footer className="border-t border-divider bg-surface">
      <div className="mx-auto flex max-w-328 flex-wrap items-start justify-between gap-x-16 gap-y-5 px-4 py-8 text-label text-ink-muted sm:px-8 xl:px-0">
        <div className="max-w-xl space-y-1">
          <p className="font-bold text-ink">Demo: fictional data</p>
          <p>Every business, person, invoice and tax number here is made up.</p>
          <p>
            Fonts: Figtree and JetBrains Mono (SIL Open Font Licence). Icons: Tabler Icons (MIT).
          </p>
        </div>
        <ul className="flex flex-wrap gap-x-6 text-primary">
          <li>
            <a href="/styleguide" className={link}>
              Styleguide
            </a>
          </li>
          <li>
            <FullPageLink href="/login" className={link}>
              Sign in
            </FullPageLink>
          </li>
        </ul>
      </div>
    </footer>
  );
}
