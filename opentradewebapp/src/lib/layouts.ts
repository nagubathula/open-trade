export interface LayoutCellSpec {
  colStart: number;
  colSpan: number;
  rowStart: number;
  rowSpan: number;
}

export interface LayoutDefinition {
  id: string;
  count: number;
  label: string;
  cols: number;
  rows: number;
  cells: LayoutCellSpec[];
}

function uniformGrid(id: string, cols: number, rows: number, label: string): LayoutDefinition {
  const cells: LayoutCellSpec[] = [];
  for (let r = 1; r <= rows; r++) {
    for (let c = 1; c <= cols; c++) {
      cells.push({ colStart: c, colSpan: 1, rowStart: r, rowSpan: 1 });
    }
  }
  return { id, count: cols * rows, label, cols, rows, cells };
}

export const LAYOUT_DEFINITIONS: LayoutDefinition[] = [
  // 1
  uniformGrid('1', 1, 1, '1 Chart'),

  // 2
  uniformGrid('2v', 2, 1, '2 Charts Vertical'),
  uniformGrid('2h', 1, 2, '2 Charts Horizontal'),

  // 3
  uniformGrid('3v', 3, 1, '3 Columns'),
  uniformGrid('3h', 1, 3, '3 Rows'),
  {
    id: '3',
    count: 3,
    label: '1 Left + 2 Right',
    cols: 2,
    rows: 2,
    cells: [
      { colStart: 1, colSpan: 1, rowStart: 1, rowSpan: 2 },
      { colStart: 2, colSpan: 1, rowStart: 1, rowSpan: 1 },
      { colStart: 2, colSpan: 1, rowStart: 2, rowSpan: 1 },
    ],
  },
  {
    id: '3r',
    count: 3,
    label: '2 Left + 1 Right',
    cols: 2,
    rows: 2,
    cells: [
      { colStart: 1, colSpan: 1, rowStart: 1, rowSpan: 1 },
      { colStart: 1, colSpan: 1, rowStart: 2, rowSpan: 1 },
      { colStart: 2, colSpan: 1, rowStart: 1, rowSpan: 2 },
    ],
  },
  {
    id: '3t',
    count: 3,
    label: '1 Top + 2 Bottom',
    cols: 2,
    rows: 2,
    cells: [
      { colStart: 1, colSpan: 2, rowStart: 1, rowSpan: 1 },
      { colStart: 1, colSpan: 1, rowStart: 2, rowSpan: 1 },
      { colStart: 2, colSpan: 1, rowStart: 2, rowSpan: 1 },
    ],
  },
  {
    id: '3b',
    count: 3,
    label: '2 Top + 1 Bottom',
    cols: 2,
    rows: 2,
    cells: [
      { colStart: 1, colSpan: 1, rowStart: 1, rowSpan: 1 },
      { colStart: 2, colSpan: 1, rowStart: 1, rowSpan: 1 },
      { colStart: 1, colSpan: 2, rowStart: 2, rowSpan: 1 },
    ],
  },

  // 4
  uniformGrid('4', 2, 2, '4 Grid (2×2)'),
  uniformGrid('4h', 1, 4, '4 Rows'),
  uniformGrid('4v', 4, 1, '4 Columns'),
  {
    id: '4l',
    count: 4,
    label: '1 Left + 3 Right',
    cols: 2,
    rows: 3,
    cells: [
      { colStart: 1, colSpan: 1, rowStart: 1, rowSpan: 3 },
      { colStart: 2, colSpan: 1, rowStart: 1, rowSpan: 1 },
      { colStart: 2, colSpan: 1, rowStart: 2, rowSpan: 1 },
      { colStart: 2, colSpan: 1, rowStart: 3, rowSpan: 1 },
    ],
  },
  {
    id: '4r',
    count: 4,
    label: '3 Left + 1 Right',
    cols: 2,
    rows: 3,
    cells: [
      { colStart: 1, colSpan: 1, rowStart: 1, rowSpan: 1 },
      { colStart: 1, colSpan: 1, rowStart: 2, rowSpan: 1 },
      { colStart: 1, colSpan: 1, rowStart: 3, rowSpan: 1 },
      { colStart: 2, colSpan: 1, rowStart: 1, rowSpan: 3 },
    ],
  },
  {
    id: '4t',
    count: 4,
    label: '1 Top + 3 Bottom',
    cols: 3,
    rows: 2,
    cells: [
      { colStart: 1, colSpan: 3, rowStart: 1, rowSpan: 1 },
      { colStart: 1, colSpan: 1, rowStart: 2, rowSpan: 1 },
      { colStart: 2, colSpan: 1, rowStart: 2, rowSpan: 1 },
      { colStart: 3, colSpan: 1, rowStart: 2, rowSpan: 1 },
    ],
  },
  {
    id: '4b',
    count: 4,
    label: '3 Top + 1 Bottom',
    cols: 3,
    rows: 2,
    cells: [
      { colStart: 1, colSpan: 1, rowStart: 1, rowSpan: 1 },
      { colStart: 2, colSpan: 1, rowStart: 1, rowSpan: 1 },
      { colStart: 3, colSpan: 1, rowStart: 1, rowSpan: 1 },
      { colStart: 1, colSpan: 3, rowStart: 2, rowSpan: 1 },
    ],
  },

  // 5
  {
    id: '5t',
    count: 5,
    label: '2 Top + 3 Bottom',
    cols: 6,
    rows: 2,
    cells: [
      { colStart: 1, colSpan: 3, rowStart: 1, rowSpan: 1 },
      { colStart: 4, colSpan: 3, rowStart: 1, rowSpan: 1 },
      { colStart: 1, colSpan: 2, rowStart: 2, rowSpan: 1 },
      { colStart: 3, colSpan: 2, rowStart: 2, rowSpan: 1 },
      { colStart: 5, colSpan: 2, rowStart: 2, rowSpan: 1 },
    ],
  },
  uniformGrid('5v', 5, 1, '5 Columns'),
  uniformGrid('5h', 1, 5, '5 Rows'),
  {
    id: '5l',
    count: 5,
    label: '1 Left + 4 Right (2×2)',
    cols: 3,
    rows: 2,
    cells: [
      { colStart: 1, colSpan: 1, rowStart: 1, rowSpan: 2 },
      { colStart: 2, colSpan: 1, rowStart: 1, rowSpan: 1 },
      { colStart: 3, colSpan: 1, rowStart: 1, rowSpan: 1 },
      { colStart: 2, colSpan: 1, rowStart: 2, rowSpan: 1 },
      { colStart: 3, colSpan: 1, rowStart: 2, rowSpan: 1 },
    ],
  },
  {
    id: '5b',
    count: 5,
    label: '3 Top + 2 Bottom',
    cols: 6,
    rows: 2,
    cells: [
      { colStart: 1, colSpan: 2, rowStart: 1, rowSpan: 1 },
      { colStart: 3, colSpan: 2, rowStart: 1, rowSpan: 1 },
      { colStart: 5, colSpan: 2, rowStart: 1, rowSpan: 1 },
      { colStart: 1, colSpan: 3, rowStart: 2, rowSpan: 1 },
      { colStart: 4, colSpan: 3, rowStart: 2, rowSpan: 1 },
    ],
  },

  // 6
  uniformGrid('6', 3, 2, '6 Grid (3×2)'),
  uniformGrid('6v', 6, 1, '6 Columns'),
  uniformGrid('6h', 1, 6, '6 Rows'),
  uniformGrid('6t', 2, 3, '6 Grid (2×3)'),

  // 7
  {
    id: '7',
    count: 7,
    label: '3 Top + 4 Bottom',
    cols: 12,
    rows: 2,
    cells: [
      { colStart: 1, colSpan: 4, rowStart: 1, rowSpan: 1 },
      { colStart: 5, colSpan: 4, rowStart: 1, rowSpan: 1 },
      { colStart: 9, colSpan: 4, rowStart: 1, rowSpan: 1 },
      { colStart: 1, colSpan: 3, rowStart: 2, rowSpan: 1 },
      { colStart: 4, colSpan: 3, rowStart: 2, rowSpan: 1 },
      { colStart: 7, colSpan: 3, rowStart: 2, rowSpan: 1 },
      { colStart: 10, colSpan: 3, rowStart: 2, rowSpan: 1 },
    ],
  },
  uniformGrid('7v', 7, 1, '7 Columns'),

  // 8
  uniformGrid('8', 4, 2, '8 Grid (4×2)'),
  uniformGrid('8t', 2, 4, '8 Grid (2×4)'),
  uniformGrid('8v', 8, 1, '8 Columns'),
  uniformGrid('8h', 1, 8, '8 Rows'),

  // 9
  uniformGrid('9', 3, 3, '9 Grid (3×3)'),

  // 10
  uniformGrid('10', 5, 2, '10 Grid (5×2)'),

  // 12
  uniformGrid('12', 4, 3, '12 Grid (4×3)'),
  uniformGrid('12t', 3, 4, '12 Grid (3×4)'),

  // 14
  uniformGrid('14', 7, 2, '14 Grid (7×2)'),

  // 16
  uniformGrid('16', 4, 4, '16 Grid (4×4)'),
];

export const LAYOUT_MAP: Record<string, LayoutDefinition> = Object.fromEntries(
  LAYOUT_DEFINITIONS.map((l) => [l.id, l])
);

export const LAYOUT_ROW_COUNTS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 14, 16];

export function getLayoutDefinition(id: string): LayoutDefinition {
  return LAYOUT_MAP[id] ?? LAYOUT_DEFINITIONS[0];
}
