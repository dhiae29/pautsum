import type { ReportPicture, ReportTemplate } from '@ultrasim/core';
import type { TFunction } from 'i18next';
import type { ReportData } from './reportData.ts';

/** Width of the text on A4 paper with 2 cm margins, in the pixels (1/96 inch) of the library. */
const WIDTH = 642;
const LINE = '______________________';

/** The report as a Word file, with the parts that the template asks for. The planning notice is always in it. */
export async function reportDocx(
  report: ReportData,
  template: ReportTemplate,
  /** PNG files. */
  pictures: Record<ReportPicture, Uint8Array<ArrayBuffer>>,
  t: TFunction,
  direction: 'ltr' | 'rtl',
): Promise<Blob> {
  // Loaded only when someone makes a file: the library is large.
  const d = await import('docx');
  const rtl = direction === 'rtl';
  // Control characters and halves of a character pair are not allowed in XML, and Word would refuse the file.
  const clean = (text: string) => text.replace(/[\p{Cc}\p{Cs}\uFFFE\uFFFF]/gu, ' ');
  type Look = Omit<ConstructorParameters<typeof d.Paragraph>[0] & object, 'children' | 'text'>;
  const line = (text: string, look: Look = {}, bold?: true) =>
    new d.Paragraph({
      ...look,
      bidirectional: rtl,
      children: [new d.TextRun({ text: clean(text), bold, rightToLeft: rtl })],
    });
  const h2 = (text: string) => line(text, { heading: d.HeadingLevel.HEADING_2, keepNext: true });
  const cell = (child: InstanceType<typeof d.Paragraph>) =>
    new d.TableCell({ width: { size: 50, type: d.WidthType.PERCENTAGE }, children: [child] });
  const table = (rows: ReportData['blocks'][number]['rows']) =>
    new d.Table({
      width: { size: 100, type: d.WidthType.PERCENTAGE },
      visuallyRightToLeft: rtl,
      margins: { left: 100, right: 100 },
      rows: rows.map(
        ([name, value]) =>
          new d.TableRow({
            cantSplit: true,
            // Numbers with their units read from left to right in every language.
            children: [cell(line(name)), cell(new d.Paragraph(clean(value)))],
          }),
      ),
    });
  const png = (data: Uint8Array<ArrayBuffer>, name: string, most: { width: number; height: number }) => {
    // A PNG file has its width and height at bytes 16 and 20.
    const size = new DataView(data.buffer, data.byteOffset);
    const [w, h] = [size.getUint32(16), size.getUint32(20)];
    const scale = Math.min(most.width / w, most.height / h);
    return new d.Paragraph({
      children: [
        new d.ImageRun({
          type: 'png',
          data,
          transformation: { width: Math.round(w * scale), height: Math.round(h * scale) },
          altText: { name, description: name },
        }),
      ],
    });
  };
  const image = (picture: ReportPicture) =>
    png(pictures[picture], t(`panel.${picture}`), { width: WIDTH, height: Infinity });
  // 50 x 18 mm at most, as on the printed page.
  const logo = (address: string) =>
    png(
      Uint8Array.from(atob(address.slice(address.indexOf(',') + 1)), (c) => c.charCodeAt(0)),
      t('report.logo'),
      { width: 189, height: 68 },
    );
  const fields = {
    date: `${t('report.date')}: ${report.date}`,
    by: `${t('report.by')}: ${LINE}`,
    checked: `${t('report.checked')}: ${LINE}`,
    reviewed: `${t('report.reviewed')}: ${report.reviewer || LINE}`,
  };
  const has = (section: ReportTemplate['sections'][number]) => template.sections.includes(section);
  const margin = d.convertMillimetersToTwip(20);
  const plain = (size: number) => ({
    run: { size, bold: true, color: '000000' },
    paragraph: { spacing: { before: 200, after: 80 } },
  });

  const file = new d.Document({
    title: clean(report.title),
    description: t('app.notice'),
    creator: t('report.app'),
    lastModifiedBy: t('report.app'),
    styles: {
      default: {
        document: { run: { font: 'Arial', size: 20 } },
        heading1: plain(32),
        heading2: plain(24),
      },
    },
    sections: [
      {
        properties: {
          // The library starts from A4 paper.
          page: { margin: { top: margin, bottom: margin, left: margin, right: margin } },
        },
        children: [
          ...(template.logo ? [logo(template.logo)] : []),
          line(report.title, { heading: d.HeadingLevel.HEADING_1 }),
          ...(['date', 'by', 'checked', 'reviewed'] as const)
            .filter((f) => template.fields.includes(f))
            .map((f) => line(fields[f])),
          line(t('app.notice'), {}, true),
          ...template.pictures.map(image),
          line(t('report.model')),
          ...report.blocks
            .filter((b) => has(b.section))
            .flatMap((b) => [
              h2(b.title),
              ...(b.name ? [line(b.name)] : []),
              // A table without rows makes Word call the file damaged.
              ...(b.rows.length ? [table(b.rows)] : []),
            ]),
          ...(has('notes')
            ? [
                h2(t('report.notes')),
                ...(report.notes.length ? report.notes : [t('report.noNotes')]).map((n) => line(n)),
              ]
            : []),
          line(`${t('report.app')}. ${t('app.notice')}`, {}, true),
        ],
      },
    ],
  });
  return d.Packer.toBlob(file);
}
