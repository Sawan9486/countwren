/** The mark: a wren with its tail cocked up. Ink on lime. */
export function WrenMark({ size = 42 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 42 42" aria-hidden="true" className="shrink-0">
      <rect width="42" height="42" rx="13" className="fill-lime" />
      <g className="fill-ink">
        <path d="M27.5 21.5 31.6 8.2l4.6 1.7-3.3 9.3-3.4 4z" />
        <path d="M5.6 16.9 10.9 13a6.3 6.3 0 0 1 10.8 1.6c1.6 2.7 4.6 4.3 8 4.3h3.2c.2 7.6-5 12.7-11.8 12.7-6.5 0-11.2-4.5-11.2-11 0-.9.1-1.8.3-2.6z" />
      </g>
      <path
        d="M17.2 31v4.6M23 31v4.6"
        className="stroke-ink"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <circle cx="14.6" cy="15.6" r="1.5" className="fill-lime" />
    </svg>
  );
}
