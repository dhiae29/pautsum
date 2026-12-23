import { table } from './records.ts';

const date = '2026-12-14';
const read = (maker: string | null, source: string | null, csv: string, shared: object = {}) =>
  table('probe', csv, { maker, source, date, ...shared });

const EVIDENT = 'Evident (Olympus)';
const PA = 'https://ims.evidentscientific.com/en/probes/phased-array/';
const ONE = 'https://ims.evidentscientific.com/en/probes/single-and-dual-element/';
const ARRAY = 'name,fits,frequency_MHz,elements,pitch_mm,elevation_mm';
const ROUND = 'name,frequency_MHz,diameter_mm';

// Evident prints no gap between elements and no bandwidth on these pages, so both stay empty.
const evident = [
  ...read(
    EVIDENT,
    'https://www.qnde.ca/wp-content/uploads/2022/03/Olympus-Phase-Array-Probe-Catalog-2016-08-12.pdf',
    `${ARRAY}
5L16-A1,A1,5,16,0.60,10`,
    { kind: 'linear' },
  ),
  ...read(
    EVIDENT,
    `${PA}weld-series`,
    `${ARRAY}
5L32-A31,A31,5,32,0.60,10
7.5L32-A31,A31,7.5,32,0.60,10
10L32-A31,A31,10,32,0.30,10
2.25L32-A32,A32,2.25,32,1.0,10
5L32-A32,A32,5,32,1.0,10
5L64-A32,A32,5,64,0.50,10`,
    { kind: 'linear' },
  ),
  ...read(
    EVIDENT,
    `${PA}near-wall`,
    `${ARRAY}
3.5L64-NW1,NW1,3.5,64,1.0,7
5L64-NW1,NW1,5,64,1.0,7
3.5L24-NW2,NW2,3.5,24,1.0,7
5L24-NW2,NW2,5,24,1.0,7
3.5L128-NW3,NW3,3.5,128,1.0,7
5L128-NW3,NW3,5,128,1.0,7`,
    { kind: 'linear' },
  ),
  ...read(
    EVIDENT,
    `${PA}deep-penetration`,
    `${ARRAY}
3.5L16-A3,A3,3.5,16,1.60,16
5L16-A3,A3,5,16,1.20,12
1.5L16-A4,A4,1.5,16,2.80,26
2.25L16-A4,A4,2.25,16,2.00,20
2.25L32-A5,A5,2.25,32,0.75,24
5L32-A5,A5,5,32,0.60,20
3.5L32-A33,A33,3.5,32,1,24
5L64-A33,A33,5,64,0.5,24`,
    { kind: 'linear' },
  ),
  ...read(
    EVIDENT,
    `${PA}universal`,
    `${ARRAY}
5L16-A10,A10,5,16,0.60,10
10L32-A10,A10,10,32,0.31,7
5L32-A11,A11,5,32,0.60,10
5L64-A12,A12,5,64,0.60,10
5L60-A14,A14,5,60,1.0,10
7.5L60-A14,A14,7.5,60,1.0,10`,
    { kind: 'linear' },
  ),
  ...read(
    EVIDENT,
    `${PA}dual-array-for-weld`,
    `${ARRAY}
5DL16-12X5-A25,A25,5,16,0.75,5
2.25DL32-32X12-A26,A26,2.25,32,1,12
4DL32-32X12-A26,A26,4,32,1,12
10DL32-9.6X5-A28,A28,10,32,0.3,5
2.25DL64-64X12-A36,A36,2.25,64,1,12
4DL64-64X12-A36,A36,4,64,1,12
10DL64-19.2X5-A38,A38,10,64,0.3,5`,
    { kind: 'dual-linear' },
  ),
  ...read(
    EVIDENT,
    `${PA}dual-array-for-weld`,
    `name,fits,frequency_MHz,elements,pitch_mm,rows,rowPitch_mm
2.25DM7X4-A17,A17,2.25,7,2.71,4,3
4DM16X2-A27,A27,4,16,1,2,3`,
    { kind: 'dual-matrix' },
  ),
  ...read(
    EVIDENT,
    `${PA}curved-array`,
    `${ARRAY},radius_mm
3.5CC10.2-16-R1,R1,3.5,16,1.0,5,10.2
5CC10.2-16-R1,R1,5,16,1.0,5,10.2
3.5CC25-32-R4,R4,3.5,32,1.32,6,25
5CC25-32-R4,R4,5,32,1.32,6,25
3.5CC50-64-R5,R5,3.5,64,1.65,6,50
5CC50-64-R5,R5,5,64,1.65,6,50`,
    { kind: 'curved' },
  ),
  ...read(
    EVIDENT,
    `${ONE}contact-transducers`,
    `${ROUND}
A133S-RM / C133-RM / V133-RM,2.25,6
A125S-RM / C125-RM / V125-RM,2.25,10
A106S-RM / C106-RM / V106-RM,2.25,13
A105S-RM / V105-RM,2.25,19
A104S-RM / V104-RM,2.25,25
A110S-RM / C110-RM / V110-RM,5,6
A126S-RM / C126-RM / V126-RM,5,10
A109S-RM / C109-RM / V109-RM,5,13
A108S-RM / V108-RM,5,19
A107S-RM / V107-RM,5,25
V1091,5,3
A112S-RM / V112-RM,10,6
A127S-RM / V127-RM,10,10
A111S-RM / V111-RM,10,13
V129-RM,10,3`,
    { kind: 'single' },
  ),
  ...read(
    EVIDENT,
    `${ONE}angle-beam`,
    `${ROUND}
A542S-SM / C542-SM / V542-SM,2.25,6
A549S-SM / C549-SM / V549-SM,2.25,10
A540S-SM / C540-SM / V540-SM,2.25,13
A543S-SM / C543-SM / V543-SM,5,6
A551S-SM / C551-SM / V551-SM,5,10
A541S-SM / C541-SM / V541-SM,5,13
A544S-SM / C544-SM / V544-SM,10,6
A552S-SM / V552-SM,10,10
A547S-SM / V547-SM,10,13`,
    { kind: 'single', note: 'For angle wedges' },
  ),
  ...read(
    EVIDENT,
    `${ONE}immersion-transducers`,
    `${ROUND}
C323-SU / V323-SU,2.25,6
C325-SU / V325-SU,2.25,10
A306S-SU / C306-SU / V306-SU,2.25,13
A310S-SU / C310-SU / V310-SU,5,6
A326S-SU / C326-SU / V326-SU,5,10
A309S-SU / C309-SU / V309-SU,5,13
A312S-SU / V312-SU,10,6
A327S-SU / V327-SU,10,10
A311S-SU / V311-SU,10,13`,
    { kind: 'single', note: 'Immersion' },
  ),
  ...read(
    EVIDENT,
    `${ONE}dual-element-transducers`,
    `name,frequency_MHz,length_mm,width_mm,diameter_mm
5DS-5.08X7.62-DC3-RM,5,5.08,7.62,
5DS-12.7X12.7-0LW-DC4-RM-RW,5,12.7,12.7,
5DS-12.7X25.4-0LW-DC5-RM-RW,5,12.7,25.4,
CHC706-RM,2.25,,,13
D783-RP,3.5,,,10
MTD705,5,,,3.8`,
    { kind: 'dual' },
  ),
  ...read(
    EVIDENT,
    `${ONE}tofd-transducers-and-wedges`,
    `${ROUND}
C542-SM,2.25,6
C566-SM,2.25,10
C540-SM,2.25,13
C567-SM,5,3
C543-SM,5,6
C568-SM,5,10
C541-SM,5,13
C563-SM,10,3
C544-SM,10,6
V564-SM,15,3`,
    { kind: 'tofd' },
  ),
];

const EDDYFI = 'Eddyfi Technologies';
const EDDYFI_URL =
  'https://www.eddyfi.com/doc/ProductsDownloadables/Eddyfi-PAUT-Product-Catalog-2023-12-08.pdf';
const eddyfi = [
  ...read(
    EDDYFI,
    EDDYFI_URL,
    `${ARRAY},note
2.25L16-A1-12X12,A1,2.25,16,0.75,12,
5L16-A1-9.6X10,A1,5,16,0.60,10,
10L32-A1-10X7,A1,10,32,0.31,7,
2.25L8-A10-9.6X10,A10,2.25,8,1.20,10,
3.5L8-A10-9.6X10,A10,3.5,8,1.20,10,
5L16-A10-9.6X10,A10,5,16,0.60,10,
5L32-A10-9.6X10,A10,5,32,0.30,10,
7.5L32-A10-9.6X10,A10,7.5,32,0.30,10,
10L32-A10-10X7,A10,10,32,0.31,7,
2.25L32-A11-19.2X10,A11,2.25,32,0.60,10,
5L16-A11-16X10,A11,5,16,1.00,10,
5L32-A11-19.2X10,A11,5,32,0.60,10,
5L64-A11-19.2X10,A11,5,64,0.30,10,
10L64-A11-19.2X10,A11,10,64,0.30,10,
15L64-A11-19.2X10,A11,15,64,0.30,10,
2.25L64-A12-48X10,A12,2.25,64,,10,"The catalog prints pitch 0.60 mm and aperture 48 mm, which do not agree for 64 elements"
2.25L64-A12-38.4X12,A12,2.25,64,,12,"The catalog prints pitch 0.75 mm and aperture 38.4 mm, which do not agree for 64 elements"
3.5L64-A12-38.4X10,A12,3.5,64,0.60,10,
5L64-A12-38.4X10,A12,5,64,0.60,10,
5L128-A12-38.4X10,A12,5,128,0.30,10,
7.5L64-A12-38.4X10,A12,7.5,64,0.60,10,
10L64-A12-38.4X10,A12,10,64,0.60,10,
5L64-A2-38.4X10,A2,5,64,0.60,10,
2.25L64-A2-48X12,A2,2.25,64,0.75,12,
10L64-A2-38.4X7,A2,10,64,0.60,7,
3.5L16-A3-25.6X16,A3,3.5,16,1.60,16,
5L16-A3-19.2X12,A3,5,16,1.20,12,
5L60-A14-60X10,A14,5,60,1.00,10,
7.5L60-A14-60X10,A14,7.5,60,1.00,10,
2.25L60-PWZ1-60X10,PWZ1,2.25,60,1.00,10,
5L60-PWZ1-60X10,PWZ1,5,60,1.00,10,
7.5L60-PWZ1-60X10,PWZ1,7.5,60,1.00,10,
0.5L16-A4-44.8X26,A4,0.5,16,2.80,26,
1.5L16-A4-44.8X26,A4,1.5,16,2.80,26,
2.25L16-A4-32X32,A4,2.25,16,2.00,32,
2.25L32-A5-24X24,A5,2.25,32,0.75,24,
5L32-A5-19.2X20,A5,5,32,0.60,20,
5L32-A31-19.2X10,A31,5,32,0.60,10,
7.5L32-A31-19.2X10,A31,7.5,32,0.60,10,
10L32-A31-19.2X10,A31,10,32,0.60,10,
5L32-A32-32X10,A32,5,32,1.00,10,
5L64-A32-32X10,A32,5,64,0.50,10,
10L64-A32-32X10,A32,10,64,0.50,10,
2.25L16-AWS-16X16,AWS1,2.25,16,1.00,16,
3.5L16-0.25MSWS-6.4X6.25,0.25MSWS,3.5,16,0.40,6.25,
5L16-0.25MSWS-6.4X6.25,0.25MSWS,5,16,0.40,6.25,
7.5L16-0.25MSWS-6.4X6.25,0.25MSWS,7.5,16,0.40,6.25,
10L16-0.25MSWS-6.4X6.25,0.25MSWS,10,16,0.40,6.25,
2.25L32-0.5MSWS-12.8X12.7,0.5MSWS,2.25,32,0.40,12.7,
3.5L32-0.5MSWS-12.8X12.7,0.5MSWS,3.5,32,0.40,12.7,
5L32-0.5MSWS-12.8X12.7,0.5MSWS,5,32,0.40,12.7,
10L32-0.5MSWS-12.8X12.7,0.5MSWS,10,32,0.40,12.7,
5L16-A0-6.4X6.25,A0,5,16,0.40,6.25,
10L16-A0-6.4X6.4,A0,10,16,0.40,6.4,
10L16-A00-5X5,A00,10,16,0.31,5,
5L16-A15-8X10,A15,5,16,0.50,10,
7.5L16-A15-8X10,A15,7.5,16,0.50,10,
7.5L32-A15-8X10,A15,7.5,32,0.25,10,
10L16-A15-8X10,A15,10,16,0.50,10,
10L32-A15-8X10,A15,10,32,0.25,10,
5L64-I1-38.4X10,I1,5,64,0.60,10,Immersion
10L64-I1-38.4X10,I1,10,64,0.60,10,Immersion
5L128-I2-76.8X10,I2,5,128,0.60,10,Immersion
10L128-I2-64X7,I2,10,128,0.50,7,Immersion
2.25L128-I3-96X12,I3,2.25,128,0.75,12,Immersion
5L64-I4-64X7,I4,5,64,1.00,7,Immersion
5L64-AL-TFM-19.2X15-DF15,AL,5,64,0.30,15,For TFM
5L64-AL-TFM-19.2X15-DF50,AL,5,64,0.30,15,For TFM
10L64-AL-TFM-19.2X15-DF50,AL,10,64,0.30,15,For TFM`,
    { kind: 'linear' },
  ),
  ...read(
    EDDYFI,
    EDDYFI_URL,
    `${ARRAY}
3.5DL16-A25-12X5,A25,3.5,16,0.75,5
5DL16-A25-12X5,A25,5,16,0.75,5
5DL2x32-CL-2x(48X5),CL,5,32,1.50,5
5DL2x32-CS-2x(24X5),CS,5,32,0.75,5
10DL2x64-CS-2x(22.4X5),CS,10,64,0.35,5
7.5DL2x32-RD-2x(48X5),RD,7.5,32,1.50,5
10DL2x64-DLA-TFM-2x(24X5),DLA,10,64,0.375,5`,
    { kind: 'dual-linear' },
  ),
  ...read(
    EDDYFI,
    EDDYFI_URL,
    `name,fits,frequency_MHz,elements,pitch_mm,rows,rowPitch_mm
5M9x7-AM-9.9x7.7,AM,5,9,1.10,7,1.10
2.25M9x7-AL-15.8x12,AL,2.25,9,1.76,7,1.71
2.25M7x4-A17-18.9x12,A17,2.25,7,2.70,4,3.00
2.25M10x3-MED-20x12,MED,2.25,10,2.00,3,4.00
1.5M8x4-MED-20x12,MED,1.5,8,2.50,4,3.00
3.5M16x2-MED-20x12,MED,3.5,16,1.25,2,6.00
5M16x4-A11-22.4x8,A11,5,16,1.40,4,2.00
10M16x4-A10-22.4x8,A10,10,16,1.40,4,2.00
7.5M16x4-A11-22.4x8,A11,7.5,16,1.40,4,2.00`,
    { kind: 'matrix' },
  ),
  ...read(
    EDDYFI,
    EDDYFI_URL,
    `name,fits,frequency_MHz,elements,pitch_mm,rows,rowPitch_mm,note
4DM2x32(16x2)-A27-16X6,A27,4,16,1.00,2,3.00,
7.5DM2x32(16x2)-A27-16X6,A27,7.5,16,1.00,2,3.00,
2.25DM2x30(10x3)-MED-20x12,MED,2.25,10,,3,,"The catalog prints pitch 1.00 × 3.00 mm and aperture 20 × 12 mm, which do not agree"
1.5DM2x32(8x4)-LARGE-28x16,LARGE,1.5,8,3.50,4,4.00,
3.5DM2x32(16x2)-MED-20x12,MED,3.5,16,1.25,2,6.00,
1.5DM2x32(8x4)-MED-20x12,MED,1.5,8,2.50,4,3.00,
2.25DM2x32(8x4)-MED-20x12,MED,2.25,8,2.50,4,3.00,
1.5DM2x28(7x4)-A17-18.9x12,A17,1.5,7,2.70,4,3.00,
2.25DM2x28(7x4)-A17-18.9x12,A17,2.25,7,2.70,4,3.00,
4DM2x28(7x4)-A17-18.9x12,A17,4,7,2.70,4,3.00,`,
    { kind: 'dual-matrix' },
  ),
  ...read(
    EDDYFI,
    EDDYFI_URL,
    `name,fits,frequency_MHz,diameter_mm
TOFD2.25-6-ST1,ST1,2.25,6
TOFD5-3-ST1,ST1,5,3`,
    { kind: 'tofd' },
  ),
];

const WAYGATE_URL =
  'https://www.testekndt.net/wp-content/uploads/2021/09/Waygate-Technologies_phased_array_catalog_r2.pdf';
const waygate = [
  ...read(
    'Waygate Technologies',
    WAYGATE_URL,
    `${ARRAY},note
115-100-001,115-100-001,2,8,1.0,9,
115-100-002,115-100-002,4,16,0.5,9,
115-100-003,115-100-003,5,16,1.0,10,
115-100-004,115-100-004,5,32,0.5,10,
115-100-005,115-100-005,2.25,16,1.0,13,
115-100-006,115-100-006,2.25,16,1.5,19,
115-100-007,115-100-007,5,64,1.0,10,
115-100-010,MSWS1,5,32,0.4,12.7,
115-100-011,MSWS1,10,32,0.4,12.7,
115-100-012,MSWS1,5,16,0.8,12.7,
115-100-013,MSWS1,2.25,16,0.8,12.7,
115-100-015,MSWS2,10,16,0.4,6.35,
115-100-037,MSWS2,5,16,0.4,6.4,
MWB2PA16,,2,16,0.5,9,The wedge is part of the probe
MWB4PA16,,4,16,0.5,9,The wedge is part of the probe
SWB2PA16,,2,16,0.9,14,The wedge is part of the probe
SWB4PA16,,4,16,0.9,14,The wedge is part of the probe`,
    { kind: 'linear' },
  ),
];

const zetec = read(
  'Zetec',
  'https://www.zetec.com/wp-content/uploads/2015/05/10040686-R01_ZETEC-Phased-Array-UT-Probes_Catalog.pdf',
  `${ARRAY}
AM-5MHz,AM,5,16,0.60,10`,
  { kind: 'linear' },
);

/** Tables of the maker's pages X0 to X6B. The case is the first three signs of the code; its wedges start with the same three. */
const SONATEST = 'https://sonatest.com/products/phased-array/x-series/';
const sonatest = [
  ...read(
    'Sonatest',
    `${SONATEST}x0`,
    `${ARRAY},note
X0A-001 X0A-2.25M16EFC35-0.5x10-SQX5,X0A,2.25,16,0.5,10,
X0A-002 X0A-5M16EFC35-0.5x10-SQX5,X0A,5,16,0.5,10,
X0A-003 X0A-7.5M16EFC35-0.5x10-SQX5,X0A,7.5,16,0.5,10,
X0A-004 X0A-10M16EFC35-0.5x10-SQX5,X0A,10,16,0.5,10,
X0A-005 X0A-10M32EFC35-0.25x10-SQX5,X0A,10,32,0.25,10,`,
    { kind: 'linear', date: '2026-12-23' },
  ),
  ...read(
    'Sonatest',
    `${SONATEST}x1`,
    `${ARRAY},note
X1A-001 X1A-5M10E-0.6x5-SQX2.5,X1A,5,10,0.6,5,
X1A-002 X1A-10M10E-0.6x5-SQX2.5,X1A,10,10,0.6,5,
X1B-001 X1B-10M16E-0.3x5-SQX2.5,X1B,10,16,0.3,5,`,
    { kind: 'linear', date: '2026-12-23' },
  ),
  ...read(
    'Sonatest',
    `${SONATEST}x2`,
    `${ARRAY},note
X2A-002 X2A-5M16E-0.6x10-SQX2.5,X2A,5,16,0.6,10,
X2A-003 X2A-7.5M16E-0.6x10-SQX2.5,X2A,7.5,16,0.6,10,
X2A-004 X2A-10M16E-0.6x10-SQX2.5,X2A,10,16,0.6,10,
X2A-005 X2A-10M32E-0.3x10-SQX2.5,X2A,10,32,0.3,10,
X2B-001 X2B-5M32E-0.6x10-SQX2.5,X2B,5,32,0.6,10,
X2B-002 X2B-7.5M32E-0.6x10-SQX2.5,X2B,7.5,32,0.6,10,
X2B-005 X2B-2.25M32E-0.6x10 SQX2.5,X2B,2.25,32,0.6,10,
X2B-006 X2B-5M64E-0.3x10 SQX2.5,X2B,5,64,0.3,10,
X2B-007 X2B-10M32E-0.6x10 SQX2.5,X2B,10,32,0.6,10,
X2B-008 X2B-10M64E-0.3x7 SQX2.5,X2B,10,64,0.3,7,
X2B-009 X2B-15M64E-0.3x6 SQX2.5,X2B,15,64,0.3,6,`,
    { kind: 'linear', date: '2026-12-23' },
  ),
  ...read(
    'Sonatest',
    `${SONATEST}x3`,
    `${ARRAY},note
X3A-001 X3A-2.25M48E-0.8x10-SQX2.5,X3A,2.25,48,0.8,10,
X3A-002 X3A-3.5M64E-0.6x10-SQX2.5,X3A,3.5,64,0.6,10,
X3A-003 X3A-5M64E-0.6x10-SQX2.5,X3A,5,64,0.6,10,
X3A-004 X3A-10M64E-0.6x7-SQX2.5,X3A,10,64,0.6,7,`,
    { kind: 'linear', date: '2026-12-23' },
  ),
  ...read(
    'Sonatest',
    `${SONATEST}x4`,
    `${ARRAY},note
X4Z-001 X4Z-2M8E-N50S-1x9-SQX2.5,,2,8,1,9,"The wedge is part of the probe, 50° shear"
X4Z-002 X4Z-4M16E-N50S-0.5x9-SQX2.5,,4,16,0.5,9,"The wedge is part of the probe, 50° shear"`,
    { kind: 'linear', date: '2026-12-23' },
  ),
  ...read(
    'Sonatest',
    `${SONATEST}x5`,
    `${ARRAY},note
X5A-001 X5A-2.25M16E-1x16-SQX2.5,X5A,2.25,16,1,16,
X5A-002 X5A-5M16E-1x16-SQX2.5,X5A,5,16,1,16,
X5A-003 X5A-2.25M16EHF-1x16-SQX2.5,X5A,2.25,16,1,16,Hard face
X5A-004 X5A-5M16EHF-1x16-SQX2.5,X5A,5,16,1,16,Hard face`,
    { kind: 'linear', date: '2026-12-23' },
  ),
  ...read(
    'Sonatest',
    `${SONATEST}x6a`,
    `${ARRAY},note
X6A-001 X6A-3.5M128E-0.75x10-SQX2.5,X6A,3.5,128,0.75,10,
X6A-002 X6A-5M128E-0.75x10-SQX2.5,X6A,5,128,0.75,10,`,
    { kind: 'linear', date: '2026-12-23' },
  ),
  ...read(
    'Sonatest',
    `${SONATEST}x6b`,
    `${ARRAY},note
X6B-005 X6B-0.5M64E-2x10-SQX5,X6B,0.5,64,2,10,
X6B-006 X6B-1M64E-2x10-SQX5,X6B,1,64,2,10,`,
    { kind: 'linear', date: '2026-12-23' },
  ),
];

const example = { date: null, note: 'Example, not a real product' };
export const PROBES = [
  ...read(
    null,
    null,
    `name,kind,fits,frequency_MHz,bandwidth_%,elements,pitch_mm,gap_mm,elevation_mm
Example array 5 MHz 64 elements,linear,EX64,5,60,64,0.6,0.1,10
Example array 5 MHz 16 elements,linear,EX16,5,60,16,0.6,0.1,10
Example array 10 MHz 64 elements,linear,EX64,10,60,64,0.3,0.05,10
Example array 2.25 MHz 32 elements,linear,EX64,2.25,60,32,1.2,0.1,16`,
    example,
  ),
  ...read(
    null,
    null,
    `name,kind,fits,frequency_MHz,bandwidth_%,diameter_mm
Example probe 2.25 MHz 13 mm,single,EX13,2.25,50,13
Example probe 5 MHz 13 mm,single,EX13,5,50,13
Example TOFD probe 5 MHz 6 mm,tofd,EX6,5,80,6
Example TOFD probe 10 MHz 6 mm,tofd,EX6,10,80,6`,
    example,
  ),
  ...evident,
  ...eddyfi,
  ...waygate,
  ...zetec,
  ...sonatest,
];
