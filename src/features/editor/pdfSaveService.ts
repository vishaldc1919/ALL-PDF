import {
  PDFArray,
  PDFCheckBox,
  PDFDocument,
  PDFDropdown,
  PDFName,
  PDFNumber,
  PDFOptionList,
  PDFRadioGroup,
  PDFString,
  PDFTextField,
  StandardFonts,
  rgb,
  type PDFFont,
  type PDFPage,
} from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import type { DocumentTabState } from '../../store/types';
import { hexToRgbUnit, wrapTextSimple } from '../pdf-core/pdfEditorMath';
import type { AnnotationItem, EditElement } from './editorTypes';

function dataUrlToBytes(dataUrl: string): Uint8Array {
  const base64 = dataUrl.split(',')[1] ?? '';
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function getPageRectPdf(page: PDFPage, normRect: { x: number; y: number; w: number; h: number }) {
  const { width, height } = page.getSize();
  const x = normRect.x * width;
  const w = normRect.w * width;
  const h = normRect.h * height;
  const y = height - (normRect.y + normRect.h) * height;
  return { x, y, w, h, pageW: width, pageH: height };
}

function appendPageAnnot(pdfDoc: PDFDocument, page: PDFPage, annotDict: unknown): void {
  const ref = pdfDoc.context.register(annotDict as Parameters<typeof pdfDoc.context.register>[0]);
  const existing = page.node.get(PDFName.of('Annots'));
  if (existing instanceof PDFArray) {
    existing.push(ref);
  } else {
    const resolved = existing ? pdfDoc.context.lookupMaybe(existing, PDFArray) : undefined;
    if (resolved) {
      resolved.push(ref);
    } else {
      page.node.set(PDFName.of('Annots'), pdfDoc.context.obj([ref]));
    }
  }
}

/**
 * Adds a real standard PDF annotation dictionary so other readers (Adobe, Edge, Chrome, Preview)
 * display highlights, underlines, strikethroughs, sticky notes, drawings, shapes, and text boxes.
 */
function writeStandardAnnotation(
  pdfDoc: PDFDocument,
  page: PDFPage,
  ann: AnnotationItem,
  font: PDFFont
): void {
  const { x, y, w, h, pageH } = getPageRectPdf(page, ann.rect);
  const [r, g, b] = hexToRgbUnit(ann.color);
  const colorArray = [r, g, b];
  const rectArray = [x, y, x + Math.max(w, 4), y + Math.max(h, 4)];
  const nowStr = `D:${new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14)}Z`;

  if (ann.kind === 'highlight' || ann.kind === 'underline' || ann.kind === 'strikethrough') {
    const subtype =
      ann.kind === 'highlight'
        ? 'Highlight'
        : ann.kind === 'underline'
        ? 'Underline'
        : 'StrikeOut';
    const x1 = x;
    const x2 = x + Math.max(w, 4);
    const yBottom = y;
    const yTop = y + Math.max(h, 4);
    // QuadPoints order per PDF spec: top-left, top-right, bottom-left, bottom-right
    const quadPoints = [x1, yTop, x2, yTop, x1, yBottom, x2, yBottom];

    const dict = pdfDoc.context.obj({
      Type: PDFName.of('Annot'),
      Subtype: PDFName.of(subtype),
      Rect: rectArray,
      QuadPoints: quadPoints,
      C: colorArray,
      CA: ann.kind === 'highlight' ? 0.35 : 0.95,
      F: 4, // Print flag
      T: PDFString.of(ann.author || 'VISHALDC_PDFE User'),
      Contents: PDFString.of(ann.text || ''),
      M: PDFString.of(nowStr),
    });
    appendPageAnnot(pdfDoc, page, dict);

    // Also draw visible appearance fallback for viewers that don't synthesize AP streams
    if (ann.kind === 'highlight') {
      page.drawRectangle({
        x,
        y,
        width: Math.max(w, 4),
        height: Math.max(h, 4),
        color: rgb(r, g, b),
        opacity: 0.28,
      });
    } else if (ann.kind === 'underline') {
      page.drawLine({
        start: { x, y: y + 1 },
        end: { x: x + Math.max(w, 4), y: y + 1 },
        thickness: Math.max(1.2, ann.strokeWidth * 0.8),
        color: rgb(r, g, b),
      });
    } else {
      page.drawLine({
        start: { x, y: y + h / 2 },
        end: { x: x + Math.max(w, 4), y: y + h / 2 },
        thickness: Math.max(1.2, ann.strokeWidth * 0.8),
        color: rgb(r, g, b),
      });
    }
    return;
  }

  if (ann.kind === 'note') {
    const size = 20;
    const dict = pdfDoc.context.obj({
      Type: PDFName.of('Annot'),
      Subtype: PDFName.of('Text'),
      Rect: [x, y + h - size, x + size, y + h],
      Name: PDFName.of('Comment'),
      C: colorArray,
      F: 28, // Print + NoZoom + NoRotate
      T: PDFString.of(ann.author || 'VISHALDC_PDFE User'),
      Contents: PDFString.of(ann.text || 'Note'),
      M: PDFString.of(nowStr),
      Open: false,
    });
    appendPageAnnot(pdfDoc, page, dict);
    return;
  }

  if (ann.kind === 'ink' && ann.points && ann.points.length >= 2) {
    const { width: pageW } = page.getSize();
    const inkCoords: number[] = [];
    for (let i = 0; i < ann.points.length; i++) {
      const pt = ann.points[i];
      const px = pt.x * pageW;
      const py = pageH - pt.y * pageH;
      inkCoords.push(px, py);
      if (i > 0) {
        const prev = ann.points[i - 1];
        page.drawLine({
          start: { x: prev.x * pageW, y: pageH - prev.y * pageH },
          end: { x: px, y: py },
          thickness: Math.max(1, ann.strokeWidth),
          color: rgb(r, g, b),
          opacity: ann.opacity,
        });
      }
    }
    const dict = pdfDoc.context.obj({
      Type: PDFName.of('Annot'),
      Subtype: PDFName.of('Ink'),
      Rect: rectArray,
      InkList: [inkCoords],
      C: colorArray,
      BS: { W: PDFNumber.of(Math.max(1, ann.strokeWidth)) },
      F: 4,
      T: PDFString.of(ann.author || 'VISHALDC_PDFE User'),
      Contents: PDFString.of(ann.text || ''),
      M: PDFString.of(nowStr),
    });
    appendPageAnnot(pdfDoc, page, dict);
    return;
  }

  if (ann.kind === 'rect') {
    page.drawRectangle({
      x,
      y,
      width: Math.max(w, 4),
      height: Math.max(h, 4),
      borderColor: rgb(r, g, b),
      borderWidth: Math.max(1, ann.strokeWidth),
      opacity: ann.opacity,
    });
    const dict = pdfDoc.context.obj({
      Type: PDFName.of('Annot'),
      Subtype: PDFName.of('Square'),
      Rect: rectArray,
      C: colorArray,
      BS: { W: PDFNumber.of(Math.max(1, ann.strokeWidth)) },
      F: 4,
      T: PDFString.of(ann.author || 'VISHALDC_PDFE User'),
      Contents: PDFString.of(ann.text || ''),
      M: PDFString.of(nowStr),
    });
    appendPageAnnot(pdfDoc, page, dict);
    return;
  }

  if (ann.kind === 'ellipse') {
    page.drawEllipse({
      x: x + w / 2,
      y: y + h / 2,
      xScale: Math.max(w / 2, 2),
      yScale: Math.max(h / 2, 2),
      borderColor: rgb(r, g, b),
      borderWidth: Math.max(1, ann.strokeWidth),
      opacity: ann.opacity,
    });
    const dict = pdfDoc.context.obj({
      Type: PDFName.of('Annot'),
      Subtype: PDFName.of('Circle'),
      Rect: rectArray,
      C: colorArray,
      BS: { W: PDFNumber.of(Math.max(1, ann.strokeWidth)) },
      F: 4,
      T: PDFString.of(ann.author || 'VISHALDC_PDFE User'),
      Contents: PDFString.of(ann.text || ''),
      M: PDFString.of(nowStr),
    });
    appendPageAnnot(pdfDoc, page, dict);
    return;
  }

  if (ann.kind === 'line' && ann.points && ann.points.length >= 2) {
    const { width: pageW } = page.getSize();
    const x1 = ann.points[0].x * pageW;
    const y1 = pageH - ann.points[0].y * pageH;
    const x2 = ann.points[1].x * pageW;
    const y2 = pageH - ann.points[1].y * pageH;
    page.drawLine({
      start: { x: x1, y: y1 },
      end: { x: x2, y: y2 },
      thickness: Math.max(1, ann.strokeWidth),
      color: rgb(r, g, b),
      opacity: ann.opacity,
    });
    const dict = pdfDoc.context.obj({
      Type: PDFName.of('Annot'),
      Subtype: PDFName.of('Line'),
      Rect: rectArray,
      L: [x1, y1, x2, y2],
      C: colorArray,
      BS: { W: PDFNumber.of(Math.max(1, ann.strokeWidth)) },
      F: 4,
      T: PDFString.of(ann.author || 'VISHALDC_PDFE User'),
      Contents: PDFString.of(ann.text || ''),
      M: PDFString.of(nowStr),
    });
    appendPageAnnot(pdfDoc, page, dict);
    return;
  }

  if (ann.kind === 'textbox') {
    page.drawRectangle({
      x,
      y,
      width: Math.max(w, 24),
      height: Math.max(h, 18),
      color: rgb(1, 1, 1),
      opacity: 0.92,
      borderColor: rgb(r, g, b),
      borderWidth: 1,
    });
    const fontSize = 11;
    const maxChars = Math.max(8, Math.floor((Math.max(w, 40) - 8) / (fontSize * 0.54)));
    const lines = wrapTextSimple(ann.text || '', maxChars);
    let cy = y + Math.max(h, 18) - fontSize - 4;
    for (const line of lines) {
      if (cy < y + 2) break;
      page.drawText(line, {
        x: x + 4,
        y: cy,
        size: fontSize,
        font,
        color: rgb(r, g, b),
      });
      cy -= fontSize * 1.25;
    }
    const dict = pdfDoc.context.obj({
      Type: PDFName.of('Annot'),
      Subtype: PDFName.of('FreeText'),
      Rect: rectArray,
      Contents: PDFString.of(ann.text || ''),
      DA: PDFString.of(`/Helv 11 Tf ${r.toFixed(3)} ${g.toFixed(3)} ${b.toFixed(3)} rg`),
      F: 4,
      T: PDFString.of(ann.author || 'VISHALDC_PDFE User'),
      M: PDFString.of(nowStr),
    });
    appendPageAnnot(pdfDoc, page, dict);
  }
}

async function writeEditElement(
  pdfDoc: PDFDocument,
  page: PDFPage,
  el: EditElement,
  font: PDFFont
): Promise<void> {
  const { x, y, w, h } = getPageRectPdf(page, el.rect);

  if (el.kind === 'cover-text') {
    page.drawRectangle({
      x,
      y,
      width: Math.max(w, 12),
      height: Math.max(h, 12),
      color: rgb(1, 1, 1),
      opacity: 1,
    });
  }

  if (el.kind === 'text' || el.kind === 'cover-text') {
    const fontSize = el.fontSize ?? 14;
    const [r, g, b] = hexToRgbUnit(el.color ?? '#1E2028');
    const maxChars = Math.max(8, Math.floor((Math.max(w, 40) - 4) / (fontSize * 0.55)));
    const lines = wrapTextSimple(el.text ?? '', maxChars);
    let cy = y + h - fontSize;
    for (const line of lines) {
      if (cy < y - fontSize * 0.4) break;
      try {
        page.drawText(line, {
          x: x + 2,
          y: cy,
          size: fontSize,
          font,
          color: rgb(r, g, b),
        });
      } catch {
        // Fallback when StandardFont lacks Unicode glyphs — strip unsupported codepoints
        const ascii = line.replace(/[^\x20-\x7E]/g, '?');
        page.drawText(ascii, {
          x: x + 2,
          y: cy,
          size: fontSize,
          font,
          color: rgb(r, g, b),
        });
      }
      cy -= fontSize * 1.25;
    }
    return;
  }

  if ((el.kind === 'image' || el.kind === 'signature') && el.imageDataUrl) {
    const bytes = dataUrlToBytes(el.imageDataUrl);
    const isPng = el.imageMime === 'image/png' || el.imageDataUrl.startsWith('data:image/png');
    const embedded = isPng ? await pdfDoc.embedPng(bytes) : await pdfDoc.embedJpg(bytes);
    page.drawImage(embedded, {
      x,
      y,
      width: Math.max(w, 8),
      height: Math.max(h, 8),
    });
  }
}

export async function saveDocumentChanges(
  sourceBytes: Uint8Array,
  doc: DocumentTabState,
  customFontBytes: Uint8Array | null
): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.load(sourceBytes, { ignoreEncryption: false });

  // Register fontkit for custom Unicode TTF/OTF embedding when provided
  let bodyFont: PDFFont;
  if (customFontBytes) {
    pdfDoc.registerFontkit(fontkit);
    bodyFont = await pdfDoc.embedFont(customFontBytes, { subset: true });
  } else {
    bodyFont = await pdfDoc.embedFont(StandardFonts.Helvetica);
  }

  const pages = pdfDoc.getPages();

  // Apply form field values if present
  if (Object.keys(doc.formValues).length > 0) {
    try {
      const form = pdfDoc.getForm();
      for (const [name, val] of Object.entries(doc.formValues)) {
        try {
          const field = form.getField(name);
          if (field instanceof PDFTextField && typeof val === 'string') {
            field.setText(val);
          } else if (field instanceof PDFCheckBox && typeof val === 'boolean') {
            if (val) field.check();
            else field.uncheck();
          } else if (field instanceof PDFDropdown && typeof val === 'string') {
            field.select(val);
          } else if (field instanceof PDFRadioGroup && typeof val === 'string') {
            field.select(val);
          } else if (field instanceof PDFOptionList && Array.isArray(val)) {
            field.select(val);
          }
        } catch {
          // Skip individual uneditable fields
        }
      }
      if (doc.flattenOnSave) {
        form.flatten();
      }
    } catch {
      // Document may not contain AcroForm
    }
  } else if (doc.flattenOnSave) {
    try {
      pdfDoc.getForm().flatten();
    } catch {
      // ignore if no form
    }
  }

  // Write standard PDF annotations
  for (const ann of doc.annotations) {
    const page = pages[ann.pageNumber - 1];
    if (!page) continue;
    writeStandardAnnotation(pdfDoc, page, ann, bodyFont);
  }

  // Write added text, images, cover-and-retype, and visual signatures
  for (const el of doc.edits) {
    const page = pages[el.pageNumber - 1];
    if (!page) continue;
    await writeEditElement(pdfDoc, page, el, bodyFont);
  }

  return await pdfDoc.save();
}

export interface DetectedFormField {
  name: string;
  type: 'text' | 'checkbox' | 'dropdown' | 'radio' | 'optionlist' | 'unknown';
  value: string | boolean | string[];
  options: string[];
  readOnly: boolean;
}

export async function inspectPdfFormFields(bytes: Uint8Array): Promise<DetectedFormField[]> {
  const pdfDoc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const form = pdfDoc.getForm();
  const fields = form.getFields();
  return fields.map((field) => {
    const name = field.getName();
    const readOnly = field.isReadOnly();
    if (field instanceof PDFTextField) {
      return { name, type: 'text', value: field.getText() ?? '', options: [], readOnly };
    }
    if (field instanceof PDFCheckBox) {
      return { name, type: 'checkbox', value: field.isChecked(), options: [], readOnly };
    }
    if (field instanceof PDFDropdown) {
      return {
        name,
        type: 'dropdown',
        value: field.getSelected()[0] ?? '',
        options: field.getOptions(),
        readOnly,
      };
    }
    if (field instanceof PDFRadioGroup) {
      return {
        name,
        type: 'radio',
        value: field.getSelected() ?? '',
        options: field.getOptions(),
        readOnly,
      };
    }
    if (field instanceof PDFOptionList) {
      return {
        name,
        type: 'optionlist',
        value: field.getSelected(),
        options: field.getOptions(),
        readOnly,
      };
    }
    return { name, type: 'unknown', value: '', options: [], readOnly };
  });
}
