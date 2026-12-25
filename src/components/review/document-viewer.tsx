"use client";

import {
  IconArrowsMaximize,
  IconChevronLeft,
  IconChevronRight,
  IconMinus,
  IconPlus,
  IconRotateClockwise,
} from "@tabler/icons-react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type PointerEvent,
  type ReactNode,
} from "react";
import { Button, IconButton } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { PageFrame, type Mark } from "./document-page";
import { drawPage, openPdf } from "./pdf";

const ZOOMS = [50, 75, 100, 125, 150, 200, 300];

export type DocumentSource =
  /** Pictures of the pages: the samples, and photos. */
  | { kind: "pictures"; pages: string[]; marks?: Mark[] }
  | { kind: "pdf"; url: string; pageCount: number };

/** One page of the document at a time, with zoom and rotation. */
export function DocumentViewer({
  source,
  filename,
  problems = [],
  focus,
}: {
  source: DocumentSource;
  filename: string;
  /** Fields with a failing check. */
  problems?: readonly string[];
  /** The field that somebody is working on. Its page is shown. */
  focus?: string | null;
}) {
  const [page, setPage] = useState(1);
  const [zoom, setZoom] = useState(100);
  const [turns, setTurns] = useState(0);
  const pageCount = source.kind === "pdf" ? source.pageCount : source.pages.length;
  const marks = source.kind === "pictures" ? (source.marks ?? []) : [];
  const step = ZOOMS.indexOf(zoom);
  const scroller = useRef<HTMLDivElement>(null);

  const focusPage = focus ? marks.find((mark) => mark.field === focus)?.page : undefined;
  const [followed, setFollowed] = useState(focus);
  if (focus !== followed) {
    setFollowed(focus);
    if (focusPage && focusPage !== page) setPage(focusPage);
  }

  function open(next: number) {
    setPage(next);
    scroller.current?.scrollTo({ top: 0 });
  }

  const pdf = usePdf(source.kind === "pdf" ? source.url : null);
  const alt = `Uploaded document: ${filename}, page ${page}`;

  return (
    <>
      <div className="flex items-center justify-between gap-3 px-4 pt-3 pb-4 md:px-5 xl:px-6 xl:pt-6">
        <span className="min-w-0 truncate font-semibold text-ink-muted max-md:hidden">
          {filename}
        </span>
        <div className="flex items-center gap-1.5 max-md:w-full max-md:flex-wrap max-md:gap-1 max-md:gap-y-2">
          <IconButton
            label="Zoom out"
            disabled={step === 0}
            onClick={() => setZoom(ZOOMS[step - 1]!)}
          >
            <IconMinus size={18} stroke={2} />
          </IconButton>
          <IconButton
            label="Zoom in"
            disabled={step === ZOOMS.length - 1}
            onClick={() => setZoom(ZOOMS[step + 1]!)}
          >
            <IconPlus size={18} stroke={2} />
          </IconButton>
          <IconButton label="Fit to width" disabled={zoom === 100} onClick={() => setZoom(100)}>
            <IconArrowsMaximize size={17} stroke={2} />
          </IconButton>
          <IconButton label="Turn the page" onClick={() => setTurns((turns + 1) % 4)}>
            <IconRotateClockwise size={17} stroke={2} />
          </IconButton>
          <span className="ml-1 inline-flex min-h-9 items-center rounded-full bg-surface font-semibold whitespace-nowrap max-md:ml-auto">
            {pageCount > 1 && (
              <IconButton
                label="Previous page"
                disabled={page === 1}
                onClick={() => open(page - 1)}
              >
                <IconChevronLeft size={18} stroke={2} />
              </IconButton>
            )}
            <span className={pageCount > 1 ? "px-1" : "px-4"}>
              Page {page} of {pageCount}
            </span>
            {pageCount > 1 && (
              <IconButton
                label="Next page"
                disabled={page === pageCount}
                onClick={() => open(page + 1)}
              >
                <IconChevronRight size={18} stroke={2} />
              </IconButton>
            )}
          </span>
        </div>
      </div>
      {pageCount > 1 && (
        <ul
          aria-label="Pages"
          className="flex gap-2.5 overflow-x-auto px-4 pt-1 pb-4 md:px-5 xl:px-6"
        >
          {Array.from({ length: pageCount }, (_, i) => i + 1).map((number) => (
            <li key={number} className="shrink-0">
              <button
                type="button"
                aria-label={`Page ${number}`}
                aria-current={number === page ? "true" : undefined}
                onClick={() => open(number)}
                className={cn(
                  "block h-18 w-14 overflow-hidden rounded-mark bg-surface",
                  number === page
                    ? "ring-[2.5px] ring-primary"
                    : "ring-1 ring-divider hover:ring-[2.5px] hover:ring-primary/35",
                )}
              >
                {source.kind === "pictures" ? (
                  // eslint-disable-next-line @next/next/no-img-element -- already the right size, and private files can't go through the image service
                  <img src={source.pages[number - 1]} alt="" className="w-full" />
                ) : (
                  pdf.document && <PdfPage pdf={pdf.document} page={number} width={56} />
                )}
              </button>
            </li>
          ))}
        </ul>
      )}
      <Panned ref={scroller}>
        <div className="mx-auto max-w-160">
          <div style={{ width: `${zoom}%` }}>
            {source.kind === "pictures" ? (
              <Turned turns={turns}>
                <PageFrame
                  marks={marks.filter(
                    (mark) =>
                      mark.page === page &&
                      // Every line marked would be a wall of blue: only the ones that matter now.
                      (!mark.field.startsWith("line_items") ||
                        mark.field === focus ||
                        problems.includes(mark.field)),
                  )}
                  problems={problems}
                >
                  <Picture key={page} src={source.pages[page - 1]!} alt={alt} />
                </PageFrame>
              </Turned>
            ) : pdf.failed ? (
              <CannotShow onRetry={pdf.retry} />
            ) : (
              <Turned turns={turns}>
                <PageFrame>
                  {pdf.document ? (
                    <PdfPage pdf={pdf.document} page={page} label={alt} />
                  ) : (
                    <Blank />
                  )}
                </PageFrame>
              </Turned>
            )}
          </div>
        </div>
      </Panned>
    </>
  );
}

const Blank = () => (
  <div role="status" className="grid aspect-[1/1.41] place-items-center text-ink-muted">
    Opening the page…
  </div>
);

const CannotShow = ({ onRetry }: { onRetry: () => void }) => (
  <div role="alert" className="grid gap-4 rounded-doc bg-surface px-6 py-12 text-center shadow-doc">
    <p>
      <strong className="block text-md">This page can&apos;t be shown</strong>
      The file may have been deleted after its 24&nbsp;hours, or the connection was lost.
    </p>
    <Button variant="quiet" className="justify-self-center" onClick={onRetry}>
      Try again
    </Button>
  </div>
);

function Picture({ src, alt }: { src: string; alt: string }) {
  const [state, setState] = useState<"loading" | "shown" | "failed">("loading");
  const image = useRef<HTMLImageElement>(null);
  // It can have arrived before the page's code did.
  useLayoutEffect(() => {
    const { complete, naturalWidth } = image.current!;
    if (complete) setState(naturalWidth > 0 ? "shown" : "failed");
  }, []);
  if (state === "failed") return <CannotShow onRetry={() => setState("loading")} />;
  return (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element -- see above */}
      <img
        ref={image}
        src={src}
        alt={alt}
        draggable={false}
        onLoad={() => setState("shown")}
        onError={() => setState("failed")}
        className={cn("block h-auto w-full", state === "loading" && "aspect-[1/1.41]")}
      />
    </>
  );
}

function usePdf(url: string | null) {
  const [state, setState] = useState<{ document?: PDFDocumentProxy; failed?: boolean }>({});
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!url) return;
    let left = false;
    const opening = openPdf(url);
    opening
      .then((task) => task.promise)
      .then(
        (document) => !left && setState({ document }),
        () => !left && setState({ failed: true }),
      );
    return () => {
      left = true;
      opening.then((task) => task.destroy()).catch(() => {});
    };
  }, [url, attempt]);
  return {
    ...state,
    retry: () => {
      setState({});
      setAttempt(attempt + 1);
    },
  };
}

/** A page of a PDF, drawn at the width it has on the screen. */
function PdfPage({
  pdf,
  page,
  label,
  width: fixed,
}: {
  pdf: PDFDocumentProxy;
  page: number;
  label?: string;
  width?: number;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [measured, setMeasured] = useState(0);
  const [failed, setFailed] = useState(false);
  const width = fixed ?? measured;
  useEffect(() => {
    if (fixed) return;
    let timer: ReturnType<typeof setTimeout>;
    const observer = new ResizeObserver(([entry]) => {
      clearTimeout(timer);
      const next = Math.round(entry!.contentRect.width);
      timer = setTimeout(() => setMeasured(next), 80);
    });
    observer.observe(canvas.current!);
    return () => {
      clearTimeout(timer);
      observer.disconnect();
    };
  }, [fixed]);
  useEffect(() => {
    if (!width) return;
    const drawing = drawPage(pdf, page, canvas.current!, width);
    drawing.done.then(
      () => canvas.current?.setAttribute("data-drawn", String(page)),
      () => setFailed(true),
    );
    return drawing.stop;
  }, [pdf, page, width]);
  return (
    <>
      <canvas
        ref={canvas}
        {...(label ? { role: "img", "aria-label": label } : { "aria-hidden": true })}
        className="block aspect-auto h-auto w-full"
      />
      {failed && label && (
        <p role="alert" className="p-6 font-semibold text-error-text">
          This page is damaged and can&apos;t be drawn.
        </p>
      )}
    </>
  );
}

/** Quarter turns that also change the space the page takes. */
function Turned({ turns, children }: { turns: number; children: ReactNode }) {
  const inner = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry!.contentRect;
      setSize({ width, height });
    });
    observer.observe(inner.current!);
    return () => observer.disconnect();
  }, []);
  const sideways = turns % 2 === 1;
  // Turned sideways, the page is made smaller so that its long edge fits the width.
  const scale = sideways && size ? size.width / size.height : 1;
  return (
    <div style={sideways && size ? { height: size.width * scale } : undefined}>
      <div
        ref={inner}
        style={
          turns === 0
            ? undefined
            : {
                transform: `translateY(${sideways && size ? (size.width * scale - size.height) / 2 : 0}px) rotate(${turns * 90}deg) scale(${scale})`,
              }
        }
      >
        {children}
      </div>
    </div>
  );
}

/** Scrolls, and can be dragged with a mouse. Touch and the keyboard scroll by themselves. */
function Panned({
  ref,
  children,
}: {
  ref: React.RefObject<HTMLDivElement | null>;
  children: ReactNode;
}) {
  const from = useRef<{ x: number; y: number; left: number; top: number } | null>(null);
  function start(event: PointerEvent<HTMLDivElement>) {
    if (event.pointerType !== "mouse" || event.button !== 0) return;
    if ((event.target as Element).closest("button")) return;
    const { scrollLeft: left, scrollTop: top } = event.currentTarget;
    from.current = { x: event.clientX, y: event.clientY, left, top };
    event.currentTarget.setPointerCapture(event.pointerId);
  }
  function move(event: PointerEvent<HTMLDivElement>) {
    if (!from.current) return;
    const { x, y, left, top } = from.current;
    event.currentTarget.scrollTo(left - event.clientX + x, top - event.clientY + y);
  }
  const stop = () => (from.current = null);
  return (
    <div
      ref={ref}
      onPointerDown={start}
      onPointerMove={move}
      onPointerUp={stop}
      onPointerCancel={stop}
      className="cursor-grab overflow-auto px-4 pt-1 pb-10 active:cursor-grabbing md:px-5 xl:min-h-0 xl:flex-1 xl:px-6"
      tabIndex={0}
      role="region"
      aria-label="Document page"
    >
      {children}
    </div>
  );
}
