export interface ToolDescriptor {
  id: string;
  label: string;
  description: string;
  step: number;
  iconKey:
    | 'create'
    | 'combine'
    | 'edit'
    | 'sign'
    | 'export'
    | 'organize'
    | 'comment'
    | 'ocr'
    | 'protect';
}

export const TOOLS_CATALOG: ToolDescriptor[] = [
  {
    id: 'create-pdf',
    label: 'Create PDF',
    description: 'Convert images, text, Markdown, HTML, and Office files to PDF.',
    step: 5,
    iconKey: 'create',
  },
  {
    id: 'combine-files',
    label: 'Combine Files',
    description: 'Merge multiple PDFs into one document with draggable ordering.',
    step: 4,
    iconKey: 'combine',
  },
  {
    id: 'edit-pdf',
    label: 'Edit PDF',
    description: 'Add, move, resize, and remove text or images with Unicode font support.',
    step: 6,
    iconKey: 'edit',
  },
  {
    id: 'fill-sign',
    label: 'Fill & Sign',
    description: 'Fill PDF form fields and place a visual drawn, typed, or image signature.',
    step: 7,
    iconKey: 'sign',
  },
  {
    id: 'export-pdf',
    label: 'Export PDF',
    description: 'Export pages as PNG or JPG images and extract document text as TXT.',
    step: 10,
    iconKey: 'export',
  },
  {
    id: 'organize-pages',
    label: 'Organize Pages',
    description: 'Reorder, rotate, delete, insert, extract, and split PDF pages in a grid.',
    step: 4,
    iconKey: 'organize',
  },
  {
    id: 'comment',
    label: 'Comment',
    description: 'Highlight, underline, strikethrough, draw, add sticky notes and shapes.',
    step: 3,
    iconKey: 'comment',
  },
  {
    id: 'scan-ocr',
    label: 'Scan & OCR',
    description: 'Add an offline searchable text layer to scanned PDF pages.',
    step: 9,
    iconKey: 'ocr',
  },
  {
    id: 'protect',
    label: 'Protect',
    description: 'Add AES-256 password protection and permanently redact sensitive content.',
    step: 8,
    iconKey: 'protect',
  },
];

export function filterTools(query: string): ToolDescriptor[] {
  const q = query.trim().toLowerCase();
  if (!q) return TOOLS_CATALOG;
  return TOOLS_CATALOG.filter(
    (tool) => tool.label.toLowerCase().includes(q) || tool.description.toLowerCase().includes(q)
  );
}
