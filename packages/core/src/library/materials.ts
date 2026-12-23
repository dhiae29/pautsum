import { table, type Entry, type Material } from './records.ts';

const date = '2026-12-14';
const JORDAN = 'https://eis.hu.edu.jo/acuploads/10526/UT%20Mat%20Prop.pdf';
const ONDA = 'https://www.ondacorp.com/wp-content/uploads/2020/09/Solids.pdf';
const ONDA_PLASTICS = 'https://www.ondacorp.com/wp-content/uploads/2020/09/Plastics.pdf';
const SELFRIDGE = 'https://www.signal-processing.com/table.php';

/** Typed by hand from public tables. A cell that the table leaves empty is empty here. */
const read = (source: string | null, csv: string, shared: object = {}) =>
  table('material', csv, { source, date, ...shared });

const steel = read(
  null,
  `name,group,cL_m/s,cT_m/s,density_kg/m3,note
Carbon steel (working values),steel,5920,3240,7850,"Usual working values, not a measurement. Measure the speed on your own block"`,
);

export const MATERIALS: Entry[] = [
  ...steel,
  ...read(
    JORDAN,
    `name,group,cL_m/s,cT_m/s,density_kg/m3,coarse,attL1_dB/m,attL4_dB/m,note
Steel 1020,steel,5890,3240,7700,no,7.63,0.00861,"Loss of the L wave: fit in Ono 2020, Applied Sciences 10 (CC BY 4.0). It differs more than ten times between steels"
Steel 4340,steel,5850,3190,7800,no,9.14,0,"Loss of the L wave: fit in Ono 2020, Applied Sciences 10 (CC BY 4.0)"
Steel low alloy,steel,5940,3250,7850,no,,,
Steel for calibration blocks,steel,5920,3250,7850,no,,,
Stainless steel 302,stainless,5660,3120,8030,no,,,Wrought. Set coarse grain to yes for castings and austenitic welds
Stainless steel 410,stainless,5390,2990,7670,no,,,
Cast iron soft,cast-iron,3500,2200,7150,yes,,,
Cast iron hard,cast-iron,5600,3200,7150,yes,,,
Cast iron grey,cast-iron,4600,2650,7200,yes,,,
Aluminium,aluminium,6320,3130,2700,no,,,
Brass,copper,4430,2120,8100,no,,,
Copper,copper,4700,2260,8900,no,,,
Nickel,nickel,5630,2960,8880,no,,,Set coarse grain to yes for castings and welds
Titanium,titanium,6230,3180,4540,no,,,
Magnesium,other-metal,5770,3050,1700,no,,,
Tungsten,other-metal,5180,2870,19250,no,,,
Zinc,other-metal,4170,2410,7100,no,,,
Tin,other-metal,3320,1670,7300,no,,,
Lead,other-metal,2160,700,11400,no,,,
Acrylic (Perspex),plastic,2730,1430,1180,no,,,
Polyamide (nylon),plastic,2620,1080,1100,no,,,
Polyethylene,plastic,2340,925,940,no,,,
PVC hard,plastic,2395,1060,1400,no,,,
Water 20 °C,liquid,1480,,1000,no,,,
Glycerin,liquid,1920,,1300,no,,,
Motor oil SAE 20-30,liquid,1740,,870,no,,,`,
  ),
  ...read(
    ONDA,
    `name,group,cL_m/s,cT_m/s,density_kg/m3,note
Mild steel (Onda table),steel,5900,3200,7800,
Stainless steel 347,stainless,5790,3100,7890,Wrought. Set coarse grain to yes for castings and austenitic welds
Aluminium rolled,aluminium,6420,3040,2700,
Aluminium 6262-T9,aluminium,6380,,2730,
Duraluminium 17S,aluminium,6320,3130,2790,
Brass 70/30,copper,4700,2100,8640,
Copper rolled,copper,5010,2270,8930,
Inconel,nickel,5700,3000,8280,Set coarse grain to yes for castings and welds
Monel,nickel,5400,2700,8820,Set coarse grain to yes for castings and welds
Titanium (Onda table),titanium,6100,3100,4480,
Zirconium,other-metal,4650,2250,6480,`,
  ),
  ...read(
    ONDA_PLASTICS,
    `name,cL_m/s,cT_m/s,density_kg/m3
Acrylic (Plexiglas G),2750,,1190
Polycarbonate (Lexan),2300,,1200
Polystyrene (Styron 666),2400,1150,1050
Polysulfone,2240,,1240`,
    { group: 'plastic' },
  ),
  ...read(
    'https://www.knowde.com/stores/c-lec-plastics/products/rexolite-1422',
    `name,cL_m/s,density_kg/m3,note
Rexolite 1422,2360,,"Dealer data, given as 93,000 in/s. Wedge makers print 2330 to 2337 m/s"`,
    { group: 'plastic' },
  ),
  ...read(
    SELFRIDGE,
    `name,cL_m/s,density_kg/m3
Water 60 °C,1550,1000
Glycol,1480,1019
Oil SAE 20,1740,870
Mineral oil,1440,825`,
    { group: 'liquid' },
  ),
  ...read(
    'https://js.vnu.edu.vn/MaP/article/view/124/118',
    `name,cL_m/s,cT_m/s,density_kg/m3,temperature_C,cLT_m/s/C,cTT_m/s/C,note
Steel AISI 1018,5922,3222,7800,15,-0.8,-0.44,"Measured from 0 to 50 °C. Density worked out from the printed impedance. Hotter steel changes faster"`,
    { group: 'steel', date: '2026-12-23' },
  ),
  ...read(
    'https://js.vnu.edu.vn/MaP/article/view/4205/3934',
    `name,cL_m/s,cT_m/s,cLT_m/s/C,cTT_m/s/C
Steel X40H,5920,3249,-0.56,-0.48
Steel S45,5915.5,3223,-0.61,-0.58
Steel SCM420,5908,3260,-0.66,-0.6`,
    {
      group: 'steel',
      date: '2026-12-23',
      note: 'Speeds measured at room temperature, their change from 0 to 50 °C',
    },
  ),
  ...read(
    'https://scielo.br/j/mr/a/WsgjGCgtjHxrnmGSBW7XkHf',
    `name,cL_m/s,cT_m/s,density_kg/m3,note
Super duplex SAF 2507,5993,3075,7750,"One sample before ageing. The shear speed of the aged samples was 2956 to 3313 m/s: measure your own"`,
    { group: 'stainless', date: '2026-12-23' },
  ),
  ...read(
    'https://sonatest.com/products/phased-array/x-series/x1',
    `name,cL_m/s,note
Torlon,2710,At 5 MHz. The maker of the wedges gives 260 °C as the highest temperature
Vespel,2510,At 5 MHz. The maker of the wedges gives 300 °C as the highest temperature`,
    { group: 'plastic', date: '2026-12-23' },
  ),
  ...read(
    'https://ims.evidentscientific.com/en/applications/ultrasonic-phased-array-wedge-for-inspecting-high-temperature-parts-up-to-150c',
    `name,cL_m/s,temperature_C,cLT_m/s/C,note
Ultem,2470,24,-1.59,"Change worked out from two printed speeds, 2470 m/s at 24 °C and 2270 m/s at 150 °C"`,
    { group: 'plastic', date: '2026-12-23' },
  ),
];

export const defaultMaterial = (steel[0] as { record: Material }).record;
