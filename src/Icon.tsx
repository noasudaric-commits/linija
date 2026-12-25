const paths = {
  home: 'M4 11l8-7 8 7v9h-5v-6H9v6H4z',
  book: 'M5 5a2 2 0 0 1 2-2h12v15H7a2 2 0 0 0-2 2V5zm0 15a1 1 0 0 0 1 1h13',
  search: 'M10 4a6 6 0 1 0 0 12 6 6 0 0 0 0-12zm4.5 10.5L20 20',
  target: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zm0 5a4 4 0 1 0 0 8 4 4 0 0 0 0-8z',
  board: 'M4 4h16v16H4zM12 4v16M4 12h16',
  move: 'M12 3v18M3 12h18M9 6l3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3',
  swords: 'M4 4l11 11m-2 4l6-6M20 4L9 15m-4-2l6 6',
  puzzle: 'M4 8h4a2 2 0 1 1 4 0h4v4a2 2 0 1 1 0 4v4H4v-4a2 2 0 1 0 0-4z',
  flip: 'M8 20V5m0 0L4 9m4-4l4 4m4-5v15m0 0l-4-4m4 4l4-4',
  sound: 'M4 9v6h4l5 4V5L8 9H4zm12 0a4 4 0 0 1 0 6m2.5-8.5a8 8 0 0 1 0 11',
  muted: 'M4 9v6h4l5 4V5L8 9H4zm12 1l5 5m0-5l-5 5',
  first: 'M18 5l-8 7 8 7zM6 5v14',
  back: 'M15 5l-8 7 8 7',
  next: 'M9 5l8 7-8 7',
  trash: 'M5 7h14M10 7V4h4v3m-7 0l1 13h8l1-13M10.500 11v5m3-5v5',
  games: 'M4 12a8 8 0 1 0 2.600-5.900M4 4v4.500h4.500M12 8v4.500l3 2',
  flame: 'M12 3c1 4 5.500 5.500 5.500 11a5.500 5.500 0 0 1-11 0c0-2 1-3.500 2-4.500 .5 1.500 1.200 2 2 2.200C10.200 8.500 10.500 5.500 12 3z',
  day: 'M5 6h14v14H5zM5 10h14M9 3v4m6-4v4',
  calc: 'M3 9.500v5M6 7v10M6 12h12M18 7v10M21 9.500v5',
  lesson: 'M4 5h7v14H4zM13 5h7v14h-7z',
  more: 'M9 6l6 6-6 6',
  undo: 'M9 7L4 12l5 5M4 12h10a5 5 0 0 1 0 10h-2',
  user: 'M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM4 21a8 8 0 0 1 16 0',
  gear: 'M4 7h10m4 0h2M4 17h2m4 0h10M16 5v4M8 15v4',
  chip: 'M7 7h10v10H7zM10 3v4m4-4v4m-4 10v4m4-4v4M3 10h4m-4 4h4m10-4h4m-4 4h4',
}

export default function Icon({ name }: { name: keyof typeof paths }) {
  return (
    <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d={paths[name]} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}
