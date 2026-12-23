/** A code or standard, as its publisher lists it. No text and no limits from it: those are typed by the user. */
export interface Code {
  id: string;
  /** null: not confirmed on the page of the publisher. */
  edition: string | null;
  title: string;
  link: string;
  /** Day the link was looked at. */
  date: string;
}

const date = '2026-12-23';
const iso = (number: number, edition: string, page: number | null, title: string): Code => ({
  id: `ISO ${number}`,
  edition,
  title,
  link: page
    ? `https://www.iso.org/standard/${page}.html`
    : 'https://www.iso.org/committee/48620/x/catalogue/',
  date,
});
const WELDS = 'Non-destructive testing of welds: ultrasonic testing,';
const astm = (id: string, title: string): Code => ({
  id: `ASTM ${id}`,
  edition: null,
  title,
  link: `https://store.astm.org/standards/${id.toLowerCase()}`,
  date,
});
const asme = (id: string, edition: string, title: string, page: string): Code => ({
  id: `ASME ${id}`,
  edition,
  title,
  link: `https://www.asme.org/codes-standards/${page}`,
  date,
});

export const CODES: readonly Code[] = [
  iso(17640, '2018', 75737, `${WELDS} techniques, testing levels and assessment`),
  iso(13588, '2019', 72747, `${WELDS} automated phased array technology`),
  iso(10863, '2020', 75443, `${WELDS} time-of-flight diffraction (TOFD)`),
  iso(23864, '2021', 77203, `${WELDS} automated total focusing technique (TFM)`),
  iso(23865, '2021', 78034, 'Non-destructive testing: ultrasonic testing, general use of FMC and TFM'),
  iso(22825, '2017', null, `${WELDS} austenitic steels and nickel-based alloys`),
  iso(23279, '2017', null, `${WELDS} characterization of discontinuities`),
  iso(11666, '2018', null, `${WELDS} acceptance levels`),
  iso(19285, '2017', 64266, 'Non-destructive testing of welds: phased array (PAUT), acceptance levels'),
  iso(15626, '2018', null, 'Non-destructive testing of welds: TOFD, acceptance levels'),
  iso(5817, '2023', 80209, 'Welding: fusion-welded joints, quality levels for imperfections'),
  asme('BPVC Section V', '2025', 'Nondestructive Examination', 'bpvc-standards/bpvc-2025'),
  asme('BPVC Section I', '2025', 'Power Boilers', 'bpvc-standards/bpvc-2025'),
  asme('BPVC Section VIII Division 1', '2025', 'Pressure Vessels', 'bpvc-standards/bpvc-2025'),
  asme('B31.1', '2026', 'Power Piping', 'b31-standards'),
  asme('B31.3', '2024', 'Process Piping', 'b31-standards'),
  {
    id: 'API 1104',
    edition: '22nd edition',
    title: 'Welding Pipelines and Related Facilities',
    link: 'https://www.api.org/products-and-services/standards/important-standards-announcements/1104',
    date,
  },
  {
    id: 'AWS D1.1/D1.1M',
    edition: '2025',
    title: 'Structural Welding Code: Steel',
    link: 'https://www.aws.org/about/news/d11-release/',
    date,
  },
  astm('E164', 'Contact Ultrasonic Testing of Weldments'),
  astm('E273', 'Ultrasonic Testing of the Weld Zone of Welded Pipe and Tubing'),
  astm('E2373', 'Use of the Ultrasonic Time of Flight Diffraction (TOFD) Technique'),
  astm('E2700', 'Contact Ultrasonic Testing of Welds Using Phased Arrays'),
];

/** As it is written in a project: "ISO 13588:2019". A project keeps this text when the list changes later. */
export const codeText = ({ id, edition }: Code) =>
  edition ? `${id}${/^(ISO|AWS)/.test(id) ? ':' : ', '}${edition}` : id;
