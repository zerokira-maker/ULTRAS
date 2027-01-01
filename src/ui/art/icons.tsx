import { memo, type ReactElement } from 'react';

/*
 * Icons on a 24 x 24 grid: lines of 1.75 with round ends, corners of 2, and one soft fill that
 * gives the body of the thing. Add an icon here, then name it in iconMap.ts.
 */
const soft = { fill: 'currentColor', stroke: 'none', opacity: 0.22 } as const;

export const ICONS = {
  /* menu */
  home: <><path {...soft} d="M5 10.5 12 4l7 6.500V20H5Z" /><path d="m3 11.5 9-8 9 8M5.5 9.800V18a2 2 0 0 0 2 2h9a2 2 0 0 0 2-2V9.800M10 20v-5h4v5" /></>,
  inbox: <><path {...soft} d="M3 14h5l1.5 2.500h5L16 14h5v5H3Z" /><path d="M3 14h5l1.5 2.500h5L16 14h5M3 14l3-8.500A2 2 0 0 1 7.9 4h8.200A2 2 0 0 1 18 5.500L21 14v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z" /></>,
  calendar: <><path {...soft} d="M3.5 5h17v5h-17Z" /><path d="M5.5 5h13a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2ZM3.5 10h17M8 3v4M16 3v4M8 14.500h3M8 17h6" /></>,
  group: <><path {...soft} d="M7 20v-2a5 5 0 0 1 10 0v2Z" /><circle cx="12" cy="8.5" r="3.25" /><path d="M6.5 20v-1.500a5.5 5.5 0 0 1 11 0V20M5.5 11.500a2.5 2.5 0 1 1 1-4.800M2 18v-.5a4 4 0 0 1 3-3.900M18.5 11.500a2.5 2.5 0 1 0-1-4.800M22 18v-.5a4 4 0 0 0-3-3.9" /></>,
  /* offices */
  flag: <><path {...soft} d="M6 4.500c4-2 7 2 13 0v9c-6 2-9-2-13 0Z" /><path d="M6 21V3.500M6 4.500c4-2 7 2 13 0v9c-6 2-9-2-13 0" /></>,
  drum: <><path {...soft} d="M4 10v7c0 1.7 3.6 3 8 3s8-1.3 8-3v-7c0 1.7-3.6 3-8 3s-8-1.3-8-3Z" /><path d="M4 10v7c0 1.7 3.6 3 8 3s8-1.3 8-3v-7" /><ellipse cx="12" cy="10" rx="8" ry="3" /><path d="M8 12.600v7M16 12.600v7M3 3l7 5.500M21 3l-7 5.5" /></>,
  brush: <><path {...soft} d="M3.5 20.500c0-3 .5-6 3.5-6a3 3 0 0 1 3 3c0 3-3.5 3-6.5 3Z" /><path d="M3.5 20.500c0-3 .5-6 3.5-6a3 3 0 0 1 3 3c0 3-3.5 3-6.5 3ZM8.5 14.500l9-10.200a2 2 0 0 1 2.9 2.800L10 16" /></>,
  megaphone: <><path {...soft} d="M4 9.500h4l10-5v14l-10-5H4Z" /><path d="M8 9l10-5v15L8 14H5a2 2 0 0 1-2-2v-1a2 2 0 0 1 2-2ZM7 14l1.3 5a1.5 1.5 0 0 0 2.9-.8l-.8-3M21 9.500v4" /></>,
  coins: <><path {...soft} d="M3.5 8v8c0 1.4 2.5 2.5 5.5 2.500V10.500C6 10.5 3.5 9.4 3.5 8Z" /><ellipse cx="9" cy="7" rx="5.5" ry="2.5" /><path d="M3.5 7v9.500C3.5 17.9 5.5 19 8.5 19M3.5 11.800c0 1.3 2 2.3 4.7 2.400M14.5 7v1.5" /><circle cx="16" cy="15" r="5.2" /><path d="M18 13.300a2.3 2.3 0 1 0 0 3.400M13.3 15h3" /></>,
  shield: <><path {...soft} d="M12 3v18c5-2 7.5-5 7.5-10V5.500Z" /><path d="M12 3l7.5 2.500V11c0 5-2.5 8-7.5 10-5-2-7.5-5-7.5-10V5.500ZM9 11.800l2.2 2.200L15.2 10" /></>,
  bus: <><path {...soft} d="M3 11h18v6H3Z" /><path d="M5 5h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2ZM3 11h18M9 5v6M15 5v6" /><circle cx="7.5" cy="17.5" r="2" fill="var(--icon-hole, #1a1d24)" /><circle cx="16.5" cy="17.5" r="2" fill="var(--icon-hole, #1a1d24)" /></>,
  /* the curva */
  chant: <><path {...soft} d="M3 20v-1.500a5.5 5.5 0 0 1 11 0V20Z" /><circle cx="8.5" cy="8.5" r="3.5" /><path d="M3 20v-1.500a5.5 5.5 0 0 1 11 0V20M15.5 6.500a4 4 0 0 1 0 4M18.5 4.500a8 8 0 0 1 0 8" /></>,
  clap: <><path {...soft} d="m5 12.5 5-5 8 8-3 4.5-5 .5-5-4Z" /><path d="M13.2 11.3 8.8 6.900a1.4 1.4 0 0 0-2 2l4 4M9 11 6.3 8.300M8.5 13.300l-2.9-2.900a1.4 1.4 0 0 0-2 2l5.7 5.700a5.6 5.6 0 0 0 7.9 0l.9-.9a5 5 0 0 0 1.4-4.300l-.8-4.300a1.4 1.4 0 0 0-2.8.4l.3 2.900M13 3v2.500M17 4l-1.3 2M9.3 3.500l1 1.8" /></>,
  choreo: <><path {...soft} d="M4 4h5v5H4ZM15 4h5v5h-5ZM9.5 9.500h5v5h-5ZM4 15h5v5H4ZM15 15h5v5h-5Z" /><path d="M5 3.500h14A1.5 1.5 0 0 1 20.5 5v14a1.5 1.5 0 0 1-1.5 1.500H5A1.5 1.5 0 0 1 3.5 19V5A1.5 1.5 0 0 1 5 3.500ZM9.2 3.500v17M14.8 3.500v17M3.5 9.200h17M3.5 14.800h17" /></>,
  smoke: <><path {...soft} d="M13 9.500a3.2 3.2 0 0 1 1-5.8 3.6 3.6 0 0 1 6.5 2A3 3 0 0 1 19 11.300h-3.500Z" /><path d="m4 20.5 6.5-7.500M6.5 22 13 14.500M4 20.5 6.5 22M10.5 13l2.5 1.500M13 10.300a3.5 3.5 0 0 1 .5-6.3 3.8 3.8 0 0 1 7 1.7 3.2 3.2 0 0 1-1.3 6h-2.700M8.5 9.5 7 8M11 6.5 10.3 4.500M7.2 12.500l-2-.3" /></>,
  silence: <><path {...soft} d="M9 6a3 3 0 0 1 6 0v5a3 3 0 0 1-6 0Z" /><path d="M15 9.500V6a3 3 0 0 0-5.7-1.300M9 9v2a3 3 0 0 0 4.5 2.600M6 11a6 6 0 0 0 9.6 4.800M18 11a6 6 0 0 1-.5 2.400M12 17v4M8.5 21h7M4 4l16 16" /></>,
  scarf: <><path {...soft} d="M7 4h10v4l-3 3v9.500H9.500V11L7 8Z" /><path d="M7 4.500c3 1.7 7 1.7 10 0V8c0 1.3-1.5 2.5-3 3v9.500H9V11c-1.5-.6-2-1.7-2-3ZM9 14h5M9 17h5M14 11.300l3.5 6.2-2.3 1.3" /></>,
  /* states of the tree */
  check: <path d="m5 12.5 4.5 4.500L19 7.5" />,
  cross: <path d="m6 6 12 12M18 6 6 18" />,
  lock: <><path {...soft} d="M5 11h14v9H5Z" /><path d="M7 11h10a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2ZM8 11V8a4 4 0 0 1 8 0v3" /></>,
  skip: <path d="m5 6 6 6-6 6M13 6l6 6-6 6" />,
  arrow: <path d="M5 12h14M13 6l6 6-6 6" />,
  clock: <><circle cx="12" cy="12" r="8.5" /><path d="M12 7v5l3 2" /></>,
  ticket: <><path {...soft} d="M3.5 7h11v10h-11Z" /><path d="M5 6.500h14a1.5 1.5 0 0 1 1.5 1.500v2a2 2 0 0 0 0 4v2a1.5 1.5 0 0 1-1.5 1.500H5A1.5 1.5 0 0 1 3.5 16v-2a2 2 0 0 0 0-4V8A1.5 1.5 0 0 1 5 6.500ZM14.5 6.500v2M14.5 11v2M14.5 15.500v2" /></>,
  card: <><path {...soft} d="M3 9h18v3H3Z" /><path d="M5 5h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2ZM3 9h18M7 15h4" /></>,
  seat: <><path {...soft} d="M7 4h10v9H7Z" /><path d="M8.5 4h7A1.5 1.5 0 0 1 17 5.500V13H7V5.500A1.5 1.5 0 0 1 8.5 4ZM4.5 10v5.500A1.5 1.5 0 0 0 6 17h12a1.5 1.5 0 0 0 1.5-1.500V10M7 17v3.500M17 17v3.5" /></>,
  table: <><ellipse {...soft} cx="12" cy="13" rx="8.5" ry="4" /><ellipse cx="12" cy="13" rx="8.5" ry="4" /><circle cx="12" cy="5" r="1.8" /><circle cx="5" cy="7" r="1.8" /><circle cx="19" cy="7" r="1.8" /><path d="M9 20.500h6M12 17v3.5" /></>,
  podium: <><path {...soft} d="M5 4h14v13l-7 4-7-4Z" /><path d="M5 5.500A1.5 1.5 0 0 1 6.5 4h11A1.5 1.5 0 0 1 19 5.500V17l-7 4-7-4ZM8.5 9.5 12 7.500l3.5 2M8.5 14l3.5-2 3.5 2" /></>,
  crown: <><path {...soft} d="M4 17 3 7l5 4 4-6 4 6 5-4-1 10Z" /><path d="M4.5 16 3 7l5 4 4-6.5 4 6.5 5-4-1.5 9ZM5 20h14" /></>,
  banner: <><path {...soft} d="M3 6h18v8H3Z" /><path d="M3 5.500h18V14H3ZM3 3.500V21M21 3.500V21M7 9h10M7 11.500h6" /></>,
  /* more of the menu */
  person: <><path {...soft} d="M5 20v-1a7 7 0 0 1 14 0v1Z" /><circle cx="12" cy="8" r="3.75" /><path d="M5 20v-1a7 7 0 0 1 14 0v1" /></>,
  tree: <><path {...soft} d="M3 9.5h5v5H3ZM16 3.5h5v5h-5ZM16 15.5h5v5h-5Z" /><path d="M3 9.5h5v5H3ZM16 3.5h5v5h-5ZM16 15.5h5v5h-5ZM8 12h2a2 2 0 0 0 2-2V8a2 2 0 0 1 2-2h2M12 12v4a2 2 0 0 0 2 2h2" /></>,
  roster: <><path {...soft} d="M4 5h5v5H4ZM4 14h5v5H4Z" /><path d="M4 5h5v5H4ZM4 14h5v5H4ZM13 6h7M13 9.2h4M13 15h7M13 18.2h4" /></>,
  chart: <><path {...soft} d="M9 3.5h6v5H9ZM3 15.5h5v5H3ZM16 15.5h5v5h-5Z" /><path d="M9 3.5h6v5H9ZM3 15.5h5v5H3ZM16 15.5h5v5h-5ZM12 8.5V12M5.5 15.5V13a1 1 0 0 1 1-1h11a1 1 0 0 1 1 1v2.5M12 12v5" /></>,
  stand: <><path {...soft} d="M3 20V8l5 4v4l5 0v4Z" /><path d="M3 20V6l4.5 3.5v4L12 13.5V17h4.5v3H21M3 20h18M12 9.5V4l5 1.8L12 7.6" /></>,
  fanbases: <><path {...soft} d="M5 4h6v5H5ZM13 4h6v5h-6Z" /><path d="M11 20V4H4l1.5 2.5L4 9h7M13 20V4h7l-1.5 2.5L20 9h-7M8 20h8" /></>,
  building: <><path {...soft} d="M5 4h9v16H5Z" /><path d="M5 20V5a1 1 0 0 1 1-1h7a1 1 0 0 1 1 1v15M14 10h4a1 1 0 0 1 1 1v9M3 20h18M8 8h3M8 12h3M8 16h3" /></>,
  news: <><path {...soft} d="M7 8h5v4H7Z" /><path d="M4 5h13v13a2 2 0 0 0 2 2H6a2 2 0 0 1-2-2ZM17 9h3v9a1.5 1.5 0 0 1-3 0M7 8h7v4H7ZM7 15.5h7" /></>,
  ranking: <><path {...soft} d="M9 6h6v14H9Z" /><path d="M9 20V7a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v13M9 11H5a1 1 0 0 0-1 1v8M15 14h4a1 1 0 0 1 1 1v5M3 20h18" /></>,
  scoreboard: <><path {...soft} d="M3 6h9v11H3Z" /><path d="M5 5.5h14a2 2 0 0 1 2 2V15a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7.5a2 2 0 0 1 2-2ZM12 5.5V17M7.5 9v4.5M15 9h2.5v4.5H15ZM8 20.5h8" /></>,
  ball: <><path {...soft} d="m12 8 4 3-1.5 4.5h-5L8 11Z" /><circle cx="12" cy="12" r="8.75" /><path d="m12 8 4 3-1.5 4.5h-5L8 11ZM12 3.3V8M16 11l4.4-1.5M14.5 15.5l2.7 3.7M9.5 15.5l-2.7 3.7M8 11 3.6 9.5" /></>,
  plan: <><path {...soft} d="M5 6h14v14H5Z" /><path d="M9 5H7a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2M9 3.5h6v3H9ZM8.5 11l1.2 1.2L12 10M14.5 11.2H16M8.5 16l1.2 1.2L12 15M14.5 16.2H16" /></>,
  scales: <><path {...soft} d="M3 13h6a3 3 0 0 1-6 0ZM15 13h6a3 3 0 0 1-6 0Z" /><path d="M12 4v16M8 20h8M5.5 7h13M6 7l-3 6h6ZM18 7l-3 6h6ZM3 13a3 3 0 0 0 6 0M15 13a3 3 0 0 0 6 0" /></>,
  cup: <><path {...soft} d="M7 4h10v5a5 5 0 0 1-10 0Z" /><path d="M7 4h10v5a5 5 0 0 1-10 0ZM7 5.5H4v1.5A3.5 3.5 0 0 0 7.5 10.5M17 5.5h3v1.5a3.5 3.5 0 0 1-3.5 3.5M12 14v3.5M8.5 20a3.5 2.5 0 0 1 7 0Z" /></>,
  medal: <><circle {...soft} cx="12" cy="15" r="5.5" /><circle cx="12" cy="15" r="5.5" /><path d="M9 10.2 6 3.5h4l2 5M15 10.2l3-6.7h-4l-2 5M12 13v4" /></>,
  badge: <><path {...soft} d="M12 4v17c5-2.2 7.5-5 7.5-9.5V4Z" /><path d="M5.5 4h13a1 1 0 0 1 1 1v6.5c0 4.5-2.5 7.3-7.5 9.5-5-2.2-7.5-5-7.5-9.5V5a1 1 0 0 1 1-1ZM4.5 9.5h15" /></>,
  sliders: <><path d="M4 7h8M17 7h3M4 17h3M12 17h8" /><circle {...soft} cx="14.5" cy="7" r="2.5" /><circle cx="14.5" cy="7" r="2.5" /><circle {...soft} cx="9.5" cy="17" r="2.5" /><circle cx="9.5" cy="17" r="2.5" /></>,
  save: <><path {...soft} d="M8 13h8v7H8Z" /><path d="M6 4h10l4 4v10a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2ZM8 4v4.5h6V4M8 20v-7h8v7" /></>,
  /* more offices */
  heart: <><path {...soft} d="M12 20C6 16 3.5 12.7 3.5 9.2A4.2 4.2 0 0 1 12 7.5Z" /><path d="M12 20C6 16 3.5 12.7 3.5 9.2A4.2 4.2 0 0 1 12 7.5a4.2 4.2 0 0 1 8.5 1.7C20.5 12.7 18 16 12 20Z" /></>,
  idcard: <><path {...soft} d="M6 15.5a2.5 2.5 0 0 1 5 0Z" /><path d="M5 5h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2ZM5.8 15.5a2.7 2.7 0 0 1 5.4 0M14 10h4M14 13.5h4" /><circle cx="8.5" cy="10" r="1.7" /></>,
  active: <><path {...soft} d="M3 20v-1a6 6 0 0 1 9.5-4.9V20Z" /><circle cx="9.5" cy="8" r="3.5" /><path d="M3 20v-1a6.5 6.5 0 0 1 8.5-6.1M13 17.5l2.5 2.5 5-5.5" /></>,
  box: <><path {...soft} d="M4 8l8 4v9l-8-4Z" /><path d="M12 3l8 4.5v9L12 21l-8-4.5v-9ZM4 7.5l8 4.5 8-4.5M12 12v9M8 5.3l8 4.5" /></>,
  leaflet: <><path {...soft} d="M4 6l8 2v11l-8-2Z" /><path d="M4 5.5l8 2.5 8-2.5V17l-8 2.5L4 17ZM12 8v11.5M14.8 11l2.6-.8M14.8 14l2.6-.8M6.6 10.2l2.600.8" /></>,
  camera: <><circle {...soft} cx="12" cy="13" r="3.5" /><path d="M8.5 6.5 10 4.5h4l1.5 2H19a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8.5a2 2 0 0 1 2-2Z" /><circle cx="12" cy="13" r="3.5" /></>,
  phone: <><path {...soft} d="M8 6h8v10H8Z" /><path d="M9 3h6a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2ZM11 18h2M10 8h4M10 11h2.5" /></>,
  shirt: <><path {...soft} d="M7.5 9h9v11h-9Z" /><path d="M9 4 4 6.5 5.5 11l2-.7V19a1 1 0 0 0 1 1h7a1 1 0 0 0 1-1v-8.7l2 .7L20 6.5 15 4a3 3 0 0 1-6 0Z" /></>,
  route: <><path {...soft} d="M6 3a3 3 0 0 1 3 3c0 2-3 5-3 5S3 8 3 6a3 3 0 0 1 3-3Z" /><path d="M6 3a3 3 0 0 1 3 3c0 2-3 5-3 5S3 8 3 6a3 3 0 0 1 3-3ZM18 13a3 3 0 0 1 3 3c0 2-3 5-3 5s-3-3-3-5a3 3 0 0 1 3-3ZM11 7h5a2.5 2.5 0 0 1 0 5H9a2.8 2.8 0 0 0 0 6h3" /></>,
  key: <><circle {...soft} cx="8" cy="9" r="4.5" /><circle cx="8" cy="9" r="4.5" /><path d="M11.3 12.3 19.5 20.5M16 17l2.3-2.3M8 9h.01" /></>,
  guard: <><path {...soft} d="M3 5h18v6H3Z" /><path d="M9 11.5H3V4.5h18v7h-1.5M6.5 8h11M14.5 11.5 19 13v3c0 2.5-1.5 4-4.5 5.2C11.5 20 10 18.5 10 16v-3Z" /></>,
  design: <><path {...soft} d="M4 15h16v5H4Z" /><path d="M4 15h16v5H4ZM7.5 15v2M11 15v2.5M14.5 15v2M18 15v2M5 11l7.5-7.5 3 3L8 14M5 11v0M10.5 5.5l3 3" /></>,
  recruit: <><path {...soft} d="M3 20v-1a6 6 0 0 1 12 0v1Z" /><circle cx="9" cy="8" r="3.5" /><path d="M3 20v-1a6 6 0 0 1 12 0v1M18.5 8v6M15.5 11h6" /></>,
  handshake: <><path {...soft} d="M7 8l5 1 5-1v7l-5 4-5-4Z" /><path d="M2.5 7.5 6 6.5l5 1.5M21.5 7.5 18 6.5l-4-.5L9.5 10a1.5 1.5 0 0 0 2 2L14 10.5l5 4.5M2.5 15.5 5 15l5 4.5a1.5 1.5 0 0 0 2-.2M12 16.5l2 2a1.4 1.4 0 0 0 2-2M14.5 14.5l2.5 2.2A1.4 1.4 0 0 0 19 15l2.5-.5" /></>,
  institution: <><path {...soft} d="M4 9l8-5 8 5Z" /><path d="M4 9.5 12 4l8 5.5ZM6 9.5V17M10 9.5V17M14 9.5V17M18 9.5V17M4 17h16M3 20h18" /></>,
  pin: <><path {...soft} d="M12 3a6 6 0 0 1 6 6c0 4-6 9-6 9s-6-5-6-9a6 6 0 0 1 6-6Z" /><path d="M12 3a6 6 0 0 1 6 6c0 4-6 9-6 9s-6-5-6-9a6 6 0 0 1 6-6ZM7 20.5h10" /><circle cx="12" cy="9" r="2" /></>,
  statement: <><path {...soft} d="M4 4h16v11H4Z" /><path d="M5.5 4h13A1.5 1.5 0 0 1 20 5.5v8a1.5 1.5 0 0 1-1.5 1.5H13l-4 4.5V15H5.5A1.5 1.5 0 0 1 4 13.5v-8A1.5 1.5 0 0 1 5.5 4ZM8 8h8M8 11h5" /></>,
  mic: <><path {...soft} d="M9 6a3 3 0 0 1 6 0v5a3 3 0 0 1-6 0Z" /><path d="M9 6a3 3 0 0 1 6 0v5a3 3 0 0 1-6 0ZM6 11a6 6 0 0 0 12 0M12 17v4M8.5 21h7" /></>,
  summit: <><path {...soft} d="M3 20 11 9l3 4 2-2 5 9Z" /><path d="M2.5 20 11 9l3.2 4.5L16 11.5 21.5 20ZM11 9V3l5 1.7L11 6.5" /></>,
  /* more of the curva */
  protest: <><path {...soft} d="M4 4h16v8H4Z" /><path d="M5 4h14a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1ZM12 12v9M9.5 6.3l5 3.5M14.5 6.3l-5 3.5" /></>,
  answer: <><path {...soft} d="M3 4h11v7H3Z" /><path d="M4.5 4h8A1.5 1.5 0 0 1 14 5.5v4a1.5 1.5 0 0 1-1.5 1.5H8l-3 3v-3h-.5A1.5 1.5 0 0 1 3 9.5v-4A1.5 1.5 0 0 1 4.5 4ZM17 9.5h2.5A1.5 1.5 0 0 1 21 11v5a1.5 1.5 0 0 1-1.5 1.5H19v3l-3-3h-4.5A1.5 1.5 0 0 1 10 16v-2" /></>,
  flags: <><path {...soft} d="M7 4c2.5-1.2 4 1.2 6.5 0v6C11 11.2 9.5 8.8 7 10Z" /><path d="M4.5 21 7 3.5M7 4c2.5-1.2 4 1.2 6.5 0L12.7 10C10.2 11.2 8.6 8.8 6.2 10M13.5 21 16 8.5M16 9c1.8-.9 3 .9 5 0l-1 5.5c-2 .9-3.2-.9-5 0" /></>,
  /* the day of the match */
  goal: <><path {...soft} d="M4 5h16v5H4Z" /><path d="M3 20V5h18v15M7 5v7M12 5v5M17 5v7M3 9.5h18" /><circle cx="12" cy="16.5" r="3.5" /></>,
  booking: <><path {...soft} d="M8 4h9v14H8Z" /><path d="M9 3.5h7A1.5 1.5 0 0 1 17.5 5v13a1.5 1.5 0 0 1-1.5 1.5H9A1.5 1.5 0 0 1 7.5 18V5A1.5 1.5 0 0 1 9 3.5Z" /></>,
  swap: <><path d="M7 20V5M3.5 8.5 7 5l3.5 3.5M17 4v15M13.5 15.5 17 19l3.5-3.5" /></>,
  injury: <><path {...soft} d="M3 8h18v11H3Z" /><path d="M5 7.5h14a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V9.5a2 2 0 0 1 2-2ZM9 7.5V5h6v2.5M12 10.5v5.5M9.25 13.25h5.5" /></>,
  whistle: <><circle {...soft} cx="9" cy="14" r="5" /><path d="M9 9h12v3.5l-7 1.5a5 5 0 1 1-5-5ZM12 6V3.5M8 6.5 6.5 4.5M16 6l1.5-2" /></>,
  /* weather */
  clear: <><circle {...soft} cx="12" cy="12" r="4" /><circle cx="12" cy="12" r="4" /><path d="M12 3v1.5M12 19.5V21M3 12h1.5M19.5 12H21M5.6 5.6l1.1 1.1M17.3 17.3l1.1 1.1M5.6 18.4l1.1-1.1M17.3 6.7l1.1-1.1" /></>,
  cloudy: <><path {...soft} d="M7 18a4 4 0 0 1 0-8 5.5 5.5 0 0 1 10.5 1.5A3.5 3.5 0 0 1 17.5 18Z" /><path d="M7 18.5a4.2 4.2 0 0 1-.3-8.4 5.5 5.5 0 0 1 10.7 1.4 3.5 3.5 0 0 1 .1 7Z" /></>,
  rain: <><path {...soft} d="M7 14a4 4 0 0 1 0-8 5.5 5.5 0 0 1 10.5 1.5A3.5 3.5 0 0 1 17.5 14Z" /><path d="M7 14.5a4.2 4.2 0 0 1-.3-8.4 5.5 5.5 0 0 1 10.7 1.4 3.5 3.5 0 0 1 .1 7ZM8.5 18l-1 2.5M13 18l-1 2.5M17.5 18l-1 2.5" /></>,
  heavyRain: <><path {...soft} d="M7 12a4 4 0 0 1 0-8 5.5 5.5 0 0 1 10.5 1.5A3.5 3.5 0 0 1 17.5 12Z" /><path d="M7 12.5a4.2 4.2 0 0 1-.3-8.4 5.5 5.5 0 0 1 10.7 1.4 3.5 3.5 0 0 1 .1 7ZM7.5 15.5l-2 5M12 15.5l-2 5M16.5 15.5l-2 5M20 16l-1.8 4.5" /></>,
  wind: <path d="M3 9h11a2.75 2.75 0 1 0-2.6-3.6M3 13h15.5a2.5 2.5 0 1 1-2.4 3.2M3 17h7.5a2 2 0 1 1-1.9 2.6" />,
  /* means of transport */
  minivan: <><path {...soft} d="M3 12h18v5H3Z" /><path d="M5 17H4a1 1 0 0 1-1-1V8a2 2 0 0 1 2-2h9.5a2 2 0 0 1 1.600.8L19.5 11l1 .6a1 1 0 0 1 .5.9V16a1 1 0 0 1-1 1h-1M9.5 17h5M3 11.5h16.5M9.5 6v5.5" /><circle cx="7.25" cy="17" r="2.25" /><circle cx="16.75" cy="17" r="2.25" /></>,
  car: <><path {...soft} d="M3 11h18v5H3Z" /><path d="M5 16.5H4a1 1 0 0 1-1-1V13a2 2 0 0 1 1.3-1.9L6 10.5l2-3.7A1.5 1.5 0 0 1 9.3 6h5.4a1.5 1.5 0 0 1 1.300.8l2 3.7 1.700.6A2 2 0 0 1 21 13v2.5a1 1 0 0 1-1 1h-1M9.5 16.5h5M6 10.5h12" /><circle cx="7.25" cy="16.5" r="2.25" /><circle cx="16.75" cy="16.5" r="2.25" /></>,
  train: <><path {...soft} d="M6 6h12v6H6Z" /><path d="M8 3.5h8a3 3 0 0 1 3 3V15a2.5 2.5 0 0 1-2.5 2.5h-9A2.5 2.5 0 0 1 5 15V6.5a3 3 0 0 1 3-3ZM5 11.5h14M12 3.5v8M8.5 14.5h.01M15.5 14.5h.01M8.5 17.5 6.5 21M15.5 17.5l2 3.5" /></>,
  plane: <><path {...soft} d="M10 9l-7 5v2l7-2ZM14 9l7 5v2l-7-2Z" /><path d="M12 2.5c1.2 0 2 1.5 2 3V9l7 5v2l-7-2v4l2 1.5V21l-4-1-4 1v-1.5L10 18v-4l-7 2v-2l7-5V5.5c0-1.500.8-3 2-3Z" /></>,
  /* messages */
  info: <><circle {...soft} cx="12" cy="12" r="8.5" /><circle cx="12" cy="12" r="8.5" /><path d="M12 11v5M12 8h.01" /></>,
  decision: <><path {...soft} d="M12 3.5 20.5 12 12 20.5 3.5 12Z" /><path d="M11 3.9a1.4 1.4 0 0 1 2 0l7.1 7.1a1.4 1.4 0 0 1 0 2L13 20.1a1.4 1.4 0 0 1-2 0L3.9 13a1.4 1.4 0 0 1 0-2ZM10 9.7a2 2 0 1 1 2.6 1.9c-.4.2-.6.5-.6.9v.5M12 15.5h.01" /></>,
  task: <><path {...soft} d="M5 5h14v14H5Z" /><path d="M7 4.5h10A2.5 2.5 0 0 1 19.5 7v10a2.5 2.5 0 0 1-2.5 2.5H7A2.5 2.5 0 0 1 4.5 17V7A2.5 2.5 0 0 1 7 4.5ZM8.5 12.2l2.5 2.5 4.7-5.2" /></>,
  alert: <><path {...soft} d="M12 4 21 19H3Z" /><path d="M10.8 4.7a1.4 1.4 0 0 1 2.4 0l7.6 12.7a1.4 1.4 0 0 1-1.2 2.1H4.4a1.4 1.4 0 0 1-1.2-2.1ZM12 9.5v4M12 16.5h.01" /></>,
} satisfies Record<string, ReactElement>;

export type IconName = keyof typeof ICONS;

const FIXED = { flex: 'none' } as const;
const INLINE = { flex: 'none', verticalAlign: '-0.25em', marginInlineEnd: '0.375rem' } as const;

export const Icon = memo(function Icon({ name, size = 20, label, inline = false }: { name: IconName; size?: number; label?: string; /** Inside a line of text. */ inline?: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round"
      style={inline ? INLINE : FIXED}
      {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}>
      {ICONS[name]}
    </svg>
  );
});
