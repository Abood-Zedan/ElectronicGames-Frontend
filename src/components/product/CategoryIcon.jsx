const shapes = {
  Consoles: {
    navy: ["M5 3h6v18H5zM14 5h5v16h-5zM7 7h2M16 9h1M16 12h1"],
    coral: ["M7 17h2M16 17h1"],
  },
  Games: {
    navy: [
      "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z",
    ],
    coral: ["M13.5 12a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0Z"],
  },
  Controllers: {
    navy: [
      "M8 8h8a4 4 0 0 1 4 3.2l1 6a2 2 0 0 1-3 2l-3.5-2.6h-5L6 19.2a2 2 0 0 1-3-2l1-6A4 4 0 0 1 8 8ZM6 12h4M8 10v4",
    ],
    coral: ["M16 11h.01M18 13h.01"],
  },
  Headsets: {
    navy: ["M3 14v-3a9 9 0 0 1 18 0v3M3 13h4v8H3zM17 13h4v8h-4z"],
    coral: ["M3 15v4M21 15v4"],
  },
  Keyboards: {
    navy: [
      "M2 6h20v13H2zM5 10h2m2 0h2m2 0h2m2 0h2M5 13h2m2 0h2m2 0h2m2 0h2M7 16h10",
    ],
    coral: ["M6 6V4h12"],
  },
  Mice: {
    navy: ["M12 2a6 6 0 0 1 6 6v8a6 6 0 0 1-12 0V8a6 6 0 0 1 6-6ZM12 2v8"],
    coral: ["M12 5v3"],
  },
  Microphones: {
    navy: [
      "M12 2a3 3 0 0 1 3 3v7a3 3 0 0 1-6 0V5a3 3 0 0 1 3-3ZM5 11a7 7 0 0 0 14 0M12 18v4M8 22h8",
    ],
    coral: ["M4 15a10 10 0 0 0 16 0"],
  },
  "Gaming Chairs": {
    navy: [
      "M8 3h8a2 2 0 0 1 2 2v9H6V5a2 2 0 0 1 2-2ZM5 14h14v4H5zM12 18v4M7 22h10",
    ],
    coral: ["M6 8h12"],
  },
  Monitors: { navy: ["M2 3h20v15H2zM12 18v4M6 22h12"], coral: ["M5 6h14"] },
  "PC Cases": {
    navy: ["M6 2h12v20H6zM9 6h6M9 9h6M13 17a1 1 0 1 1-2 0 1 1 0 0 1 2 0Z"],
    coral: ["M9 12h6"],
  },
  Accessories: {
    navy: ["M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z"],
    coral: ["M19 6.5a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0Z"],
  },
};
export default function CategoryIcon({ category, size = 37 }) {
  const shape = shapes[category] || shapes.Accessories;
  return (
    <svg
      className="two-tone-category"
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <g stroke="#102653">
        {shape.navy.map((d) => (
          <path key={d} d={d} />
        ))}
      </g>
      <g stroke="#EE4C67" strokeWidth="2">
        {shape.coral.map((d) => (
          <path key={d} d={d} />
        ))}
      </g>
    </svg>
  );
}
