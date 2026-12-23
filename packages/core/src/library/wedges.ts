import { table } from './records.ts';

const date = '2026-12-14';
const read = (maker: string | null, source: string | null, csv: string, shared: object = {}) =>
  table('wedge', csv, { maker, source, date, ...shared });

const EDDYFI = 'https://www.eddyfi.com/doc/ProductsDownloadables/Eddyfi-PAUT-Product-Catalog-2023-12-08.pdf';

const SONATEST = 'https://sonatest.com/products/phased-array/x-series/';
/** The pages say that these sizes are for Rexolite and give its speed. */
const REXOLITE = {
  velocity: 2330,
  date: '2026-12-23',
  note: 'The maker prints the cut angle and the outside heights, not the height of the elements or their distance to the front',
};

/** Pure water at 20 °C: Marczak 1997, the formula in packages/physics/src/techniques.ts. */
const WATER = {
  maker: null,
  source: 'https://gorbatschow.github.io/SonarDocs/sound_speed_water_marczak.en',
  date: '2026-12-23',
  reference: 'first',
  temperature: 20,
  note: 'Example, not a real product. The speed is that of pure water at 20 °C',
};

export const WEDGES = [
  ...read(
    null,
    null,
    `name,fits,wave,nominal_deg,angle_deg,velocity_m/s,height_mm,front_mm,side_mm,roof_deg,length_mm,width_mm,tall_mm
Example wedge 55° shear for 64 elements,EX64,T,55,36,2337,8,70,0,0,85,40,50
Example wedge 60° shear for 16 elements,EX16,T,60,39,2337,5,25,0,0,30,40,16
Example wedge 45° shear for a 13 mm probe,EX13,T,45,30.6,2337,10,16,0,0,28,20,20
Example wedge 60° shear for a 13 mm probe,EX13,T,60,38.6,2337,12,18,0,0,30,20,22
Example wedge 70° shear for a 13 mm probe,EX13,T,70,42.7,2337,13,19,0,0,32,20,24
Example TOFD wedge 60° for a 6 mm probe,EX6,L,60,20,2337,8,12,0,0,24,24,16
Example delay line 15 mm for a 13 mm probe,EX13,L,0,0,2337,15,8,0,0,16,16,20`,
    { date: null, reference: 'first', note: 'Example, not a real product' },
  ),
  ...table(
    'wedge',
    `name,fits,wave,nominal_deg,angle_deg,velocity_m/s,height_mm,front_mm,side_mm,roof_deg,length_mm,width_mm,tall_mm
Example water path 25 mm for a 13 mm probe,EX13,L,0,0,1482,25,8,0,0,16,16,30
Example water path 25 mm for 64 elements,EX64,L,0,0,1482,25,39.3,0,0,42,16,30`,
    WATER,
  ),
  ...read(
    'Evident (Olympus)',
    'https://www.qnde.ca/wp-content/uploads/2022/03/Olympus-Phase-Array-Probe-Catalog-2016-08-12.pdf',
    `name,fits,wave,nominal_deg,angle_deg,velocity_m/s,height_mm,front_mm,side_mm,roof_deg,length_mm,width_mm,tall_mm,note
SA1-N60S-IHC,A1,T,60,39,2330,5,27.3,0,0,30.3,40,16,"Sample data sheet in the 2016 catalog: first element 27.30 mm behind the front, 3.00 mm from the back"`,
  ),
  // Outside sizes only. The maker prints no wedge angle, speed or element height on this page.
  ...read(
    'Evident (Olympus)',
    'https://ims.evidentscientific.com/en/probes/wedges',
    `name,fits,nominal_deg,wave,length_mm,width_mm,tall_mm
SA00-0L,A00,0,L,16,12,12
SA00-N60S,A00,60,T,21,14,13
SA0-0L,A0,0,L,23,12,11
SA0-N60S,A0,60,T,32,18,21
SA1-0L,A1,0,L,29,30,20
SA1-N60S,A1,60,T,30,30,16
SA1-N60L,A1,60,L,28,30,21
SA2-0L,A2,0,L,65,30,20
SA2-N60L,A2,60,L,79,30,50
SA2-N55S,A2,55,T,69,30,43
SA3-0L,A3,0,L,38,37,20
SA3-N45S,A3,45,T,55,37,30
SA3-N45L,A3,45,L,55,37,49
SA3-N60S,A3,60,T,58,37,32
SA3-N60L,A3,60,L,53,37,40
SA4-0L,A4,0,L,59,47,20
SA4-N45S,A4,45,T,90,47,51
SA4-N45L,A4,45,L,88,47,85
SA4-N60S,A4,60,T,86,47,45
SA4-N60L,A4,60,L,83,47,68
SA5-0L,A5,0,L,38,45,20
SA5-N45S,A5,45,T,57,47,37
SA5-N60S,A5,60,T,46,43,25
SA5-N60L,A5,60,L,39,50,41
SA10-0L,A10,0,L,25,23,20
SA10-N55S,A10,55,T,23,23,14
SA10-N60L,A10,60,L,26,23,30
SA11-0L,A11,0,L,35,23,23
SA11-N55S,A11,55,T,41,23,29
SA11-N60L,A11,60,L,43,23,53
SA12-0L,A12,0,L,58,23,20
SA12-N55S,A12,55,T,73,23,45
SA12-N60L,A12,60,L,61,23,53
SA14-0L,A14,0,L,80,23,20
SA14-N55S,A14,55,T,96,23,49
SA16-N55S,A16,55,T,85,31,44
SA31-0L,A31,0,L,40,30,20
SA31-N55S,A31,55,T,49,30,32
SA31-N60L,A31,60,L,39,30,31
SA32-0L,A32,0,L,50,30,20
SA32-N55S,A32,55,T,62,30,33
SA32-N60L,A32,60,L,56,30,43
SAWS1-N60S,AWS1,60,T,45,38,32
SAWS1-0L,AWS1,0,L,38,38,40
SPWZ1-0L,PWZ1,0,L,75,30,20
SPWZ1-N55S,PWZ1,55,T,87,30,45
SPWZ3-0L,PWZ3,0,L,40,30,20
SPWZ3-N55S,PWZ3,55,T,65,30,38
SPWZ3-N60L,PWZ3,60,L,64,30,35`,
  ),
  ...read(
    'Waygate Technologies',
    'https://www.testekndt.net/wp-content/uploads/2021/09/Waygate-Technologies_phased_array_catalog_r2.pdf',
    `name,fits,angle_deg,height_mm,front_mm,note
118-350-024,115-100-001 115-100-002,36,10.6,18.7,
118-350-025,115-100-003 115-100-004,36,12.4,24.1,
118-350-027,115-100-005,36,15.9,28.9,
118-350-028,115-100-006,36,20.5,37.4,
360-141-182,115-100-007,36,35.3,65.8,For sector scans
118-350-026,115-100-007,36,20.6,40.5,Scans sideways at one fixed angle`,
    { wave: 'T', reference: 'centre' },
  ),
  ...read(
    'Zetec',
    'https://www.zetec.com/wp-content/uploads/2015/05/10040686-R01_ZETEC-Phased-Array-UT-Probes_Catalog.pdf',
    `name,fits,wave,nominal_deg,angle_deg,height_mm,length_mm,width_mm,tall_mm,note
AM-55SW,AM,T,55,36,4,23.5,30,12.48,"The catalog also prints X1 = 2.73 mm, but not from which edge, so the distance to the front is left open"`,
  ),
  ...read(
    'Eddyfi Technologies',
    EDDYFI,
    `name,fits,wave,nominal_deg,length_mm,width_mm,tall_mm
WSA1-0L-FLAT-20mm,A1,L,0,29,30,20
WSA1-60S-FLAT-IHC,A1,T,60,30.5,40.1,16.3
WSA2-0L-FLAT-20mm,A2,L,0,65,30,20
WSA2-55S-FLAT-IHC,A2,T,55,68.6,40.1,43.2
WSA10-0L-FLAT-20mm,A10,L,0,24.9,23.1,20
WSA11-0L-FLAT-20mm,A11,L,0,35.1,23.1,23.1
WSA11-55S-FLAT-IH,A11,T,55,41.4,23.1,28.7
WSA12-0L-FLAT-20mm,A12,L,0,57.9,23.1,20
WSA12-55S-FLAT-IH,A12,T,55,73.2,23.1,44.7
WSA4-55S-FLAT-IH,A4,T,55,86.1,47,45
WSA5-55S-FLAT-IH,A5,T,55,39.6,43.4,16
WSA31-55S-FLAT-IH,A31,T,55,48.5,30,32
WSA32-55S-FLAT-IH,A32,T,55,61.5,30,32
WSPWZ1-50S-FLAT-IHC,PWZ1,T,50,82,38.1,43.9
WS0.25MSWS-55S-FLAT,0.25MSWS,T,55,19,17.8,9.7
WS0.25MSWS-55L-FLAT,0.25MSWS,L,55,14.7,17.8,7.1
WS0.5MSWS-55S-FLAT,0.5MSWS,T,55,30.5,24.1,17.8
W0.5MSWS-55L-FLAT,0.5MSWS,L,55,20.6,24.1,8.9
WSA00-45S-FLAT,A00,T,45,21.1,14,11.9
WSA00-60S-FLAT,A00,T,60,21.1,14,13
WSA15-60S-FLAT-IH,A15,T,60,18.3,21.8,11.2
WTOFD-ST1-45LW-IRR,ST1,L,45,21.1,31.8,12.7
WTOFD-ST1-60LW-IRR,ST1,L,60,21.1,31.8,12.7
WTOFD-ST1-70LW-IRR,ST1,L,70,21.1,31.8,12.7`,
  ),
  ...read(
    'Sonatest',
    `${SONATEST}x0`,
    `name,fits,wave,nominal_deg,angle_deg,length_mm,width_mm,tall_mm
X0AW-001 X0AW-N60S-IH,X0A,T,60,39,18,21,13.2
X0AW-002 X0AW-N55S-IH,X0A,T,55,36,18,21,11.9
X0AW-003 X0AW-N45S-IH,X0A,T,45,31,18,21,11.9
X0AW-004 X0AW-N60L-IH,X0A,L,60,20,18,21,13.2`,
    REXOLITE,
  ),
  ...read(
    'Sonatest',
    `${SONATEST}x1`,
    `name,fits,wave,nominal_deg,angle_deg,length_mm,width_mm,tall_mm
X1AW-001 X1AW-0L10,X1A,L,0,0,23,15,11
X1AW-002 X1AW-0L20,X1A,L,0,0,23,15,21
X1AW-003 X1AW-N55S,X1A,T,55,36,35.5,16,24.9
X1AW-004 X1AW-N60L,X1A,L,60,20,29.1,16,22.6
X1BW-001 X1BW-0L5,X1B,L,0,0,15,15,15
X1BW-002 X1BW-0L20,X1B,L,0,0,15,15,30
X1BW-003 X1BW-N45S,X1B,T,45,31,23,16,16.03
X1BW-004 X1BW-N55S,X1B,T,55,36,23,16,15.39
X1BW-005 X1BW-N60S,X1B,T,60,39,23,16,15.36
X1BW-006 X1BW-N60L,X1B,L,60,20,23,16,21.4
X1BW-007 X1BW-N80S,X1B,T,80,45,25,16,18.4`,
    REXOLITE,
  ),
  ...read(
    'Sonatest',
    `${SONATEST}x2`,
    `name,fits,wave,nominal_deg,angle_deg,length_mm,width_mm,tall_mm
X2AW-001 X2AW-0L25,X2A,L,0,0,23,25,25
X2AW-002 X2AW-N45S,X2A,T,45,31,26.5,25,14.6
X2AW-003 X2AW-N55S,X2A,T,55,36,26.5,25,15.7
X2AW-004 X2AW-N60S,X2A,T,60,39,26.5,25,15.4
X2AW-005 X2AW-N60L,X2A,L,60,20,26.5,25,24
X2AW-006 X2AW-0L25-IHC,X2A,L,0,0,23,36,25
X2AW-007 X2AW-N45S-IHC,X2A,T,45,31,26.5,36,14.6
X2AW-008 X2AW-N55S-IHC,X2A,T,55,36,26.5,36,15.7
X2AW-009 X2AW-N60S-IHC,X2A,T,60,39,31,36,17.6
X2AW-010 X2AW-N60L-IHC,X2A,L,60,20,26.5,36,24
X2BW-001 X2BW-0L25,X2B,L,0,0,33,25,25
X2BW-002 X2BW-N45S,X2B,T,45,31,43,25,26.8
X2BW-003 X2BW-N60S,X2B,T,60,39,43,25,27.4
X2BW-004 X2BW-N60L,X2B,L,60,20,43,25,29.2
X2BW-005 X2BW-0L25-IHC,X2B,L,0,0,33,36,25
X2BW-006 X2BW-N45S-IHC,X2B,T,45,31,43,36,26.8
X2BW-007 X2BW-N60S-IHC,X2B,T,60,39,43,36,27.4
X2BW-008 X2BW-N60L-IHC,X2B,L,60,20,43,36,29.2`,
    REXOLITE,
  ),
  ...read(
    'Sonatest',
    `${SONATEST}x3`,
    `name,fits,wave,nominal_deg,angle_deg,length_mm,width_mm,tall_mm
X3AW-001 X3AW-0L25,X3A,L,0,0,65,25,25
X3AW-002 X3AW-N45S,X3A,T,45,31,65,25,41
X3AW-003 X3AW-N55S,X3A,T,55,36,65,25,38.6
X3AW-004 X3AW-N60S,X3A,T,60,39,65,25,36.3
X3AW-005 X3AW-N45L,X3A,L,45,16,65,25,34.4
X3AW-006 X3AW-N60L,X3A,L,60,20,65,25,43
X3AW-007 X3AW-0L25-IHC,X3A,L,0,0,65,42,25
X3AW-008 X3AW-N45S-IHC,X3A,T,45,31,65,38,41
X3AW-009 X3AW-N55S-IHC,X3A,T,55,36,65,38,38.6
X3AW-010 X3AW-N60S-IHC,X3A,T,60,39,65,38,36.3
X3AW-011 X3AW-N45L-IHC,X3A,L,45,16,65,38,34.4
X3AW-012 X3AW-N60L-IHC,X3A,L,60,20,65,38,43
X3AG-001 X3AG-0L25,X3A,L,0,0,66,34.1,25`,
    REXOLITE,
  ),
  ...read(
    'Sonatest',
    `${SONATEST}x5`,
    `name,fits,wave,nominal_deg,angle_deg,length_mm,width_mm,tall_mm
X5AW-001 X5AW-0L40,X5A,L,0,0,38,38,40
X5AW-002 X5AW-N60S,X5A,T,60,39,45,38,30.2
X5AW-003 X5AW-N60L,X5A,L,60,20,45,38,33
X5AW-004 X5AW-0L40-IHC,X5A,L,0,0,38,52,40
X5AW-005 X5AW-N60S-IHC,X5A,T,60,39,45,49,30.2
X5AW-006 X5AW-N60L-IHC,X5A,L,60,20,45,49,33`,
    REXOLITE,
  ),
  ...read(
    'Sonatest',
    `${SONATEST}x6a`,
    `name,fits,wave,nominal_deg,angle_deg,length_mm,width_mm,tall_mm
X6AW-001 X6AW-0L25,X6A,L,0,0,103,30,25
X6AW-002 X6AW-N55S,X6A,T,55,36,140,30,74.8
X6AW-003 X6AW-0L25-IHC,X6A,L,0,0,103,45,25
X6AW-004 X6AW-N55S-IHC,X6A,T,55,36,140,45,74.8`,
    REXOLITE,
  ),
  ...read(
    'Sonatest',
    `${SONATEST}x6b`,
    `name,fits,wave,nominal_deg,angle_deg,length_mm,width_mm,tall_mm
X6BW-001 X6BW-0L30-IHC,X6B,L,0,0,153,28,30
X6BW-002 X6BW-0L60-IHC,X6B,L,0,0,153,28,60`,
    REXOLITE,
  ),
];
