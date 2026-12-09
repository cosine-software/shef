// Lightweight, local UI icons. The surrounding control supplies the accessible name.
const paths = {
  folder: 'M3 18V5h6l2 3h10v3 M3 19l3-8h16l-3 8z',
  download: 'M12 3v12m-5-5 5 5 5-5 M4 16v4h16v-4',
  code: 'm8 7-5 5 5 5m8-10 5 5-5 5m-3-14-3 18',
  fileText: 'M5 3h9l5 5v13H5z M14 3v5h5 M8 12h8 M8 16h6',
  chart: 'M3 3v17h18 M6 15l4-5 4 2 6-7',
  pin: 'M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0z M14.5 10a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0z',
  globe: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z M3 12h18 M12 3c-5 5-5 13 0 18 5-5 5-13 0-18z',
  fit: 'M3 9V4h5m8 0h5v5m0 6v5h-5m-8 0H3v-5 M14 12a2 2 0 1 1-4 0 2 2 0 0 1 4 0z',
  plus: 'M5 12h14m-7-7v14', minus: 'M5 12h14',
  list: 'M8 6h13M8 12h13M8 18h13M3 6h1M3 12h1M3 18h1',
  warning: 'm12 3 10 17H2z M12 9v4m0 3v.5',
  previous: 'm14 6-6 6 6 6', next: 'm10 6 6 6-6 6',
} as const;
export function Icon({ name }: { name: keyof typeof paths }) {
  return <svg className="ui-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false"><path d={paths[name]}/></svg>;
}
