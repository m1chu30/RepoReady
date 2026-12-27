const paths = {
  settings:
    "M12 9a3 3 0 1 0 0 6 3 3 0 1 0 0-6ZM10 2h4l.6 2.5 2 .9L19 4.2l2 3.5-2 2 .2 2.3 2.8 1.6-1.6 4-2.8-.3-1.8 1.4-.3 3.1H9l-.6-2.9-2-1.6-2.8.3-1.6-4L4.8 12l.2-2.3-2-2 2-3.5 2.4 1.2 2-.9Z",
  dashboard: "M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z",
  scan: "M8 3H4a1 1 0 0 0-1 1v4m13-5h4a1 1 0 0 1 1 1v4M3 16v4a1 1 0 0 0 1 1h4m13-5v4a1 1 0 0 1-1 1h-4M2 12h20",
  history: "M3 4v6h6M3 10a9 9 0 1 1 1.8 7.5M12 7v5l3 2",
  search: "M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0Zm-2 5 6 6",
  sun: "M17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0ZM12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1",
  file: "M6 3h8l4 4v14H6zM14 3v4h4",
  folder: "M3 19V5h7l2 3h9v11z",
  down: "m6 9 6 6 6-6",
  right: "m9 6 6 6-6 6",
  close: "M6 6l12 12M6 18 18 6",
  download: "M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4",
  error: "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM9 9l6 6m-6 0 6-6",
  warning: "M12 3 2 20h20L12 3Zm0 6v4m0 3v.2",
  info: "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM12 11v5m0-9v.3",
  moon: "M21 14A9 9 0 0 1 10 3a9 9 0 1 0 11 11Z",
  trend: "m3 17 6-6 4 4 8-9m-6 0h6v6",
  filter: "M3 7h5m4 0h9M3 17h10m4 0h4M8 4v6m9 4v6",
};
export function Icon({ name, size = 18 }: { name: keyof typeof paths; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={paths[name]} />
    </svg>
  );
}
