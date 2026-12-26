# Reading the French and Arabic texts

**Arabic is set aside (2026-12-26, decision 209).** Only the French words still wait for a reader.

Claude read the long French texts on 2026-12-26 and corrected seven of them. That is no replacement for a reader of the trade.

For the inspector who reads them. Start with the terms: they come back in all other texts. Then use the app in the language: `?lng=fr` or `?lng=ar` behind its address.

Write the better word in the last column. The texts are in `apps/web/src/i18n/fr.json` and `ar.json`.

| English | French | Arabic | Better |
|---|---|---|---|
| Aperture | Ouverture | الفتحة | |
| Array | Réseau (multiéléments) | مصفوفة | |
| Attenuation | Atténuation | توهين | |
| Back wall | Fond | الجدار الخلفي | |
| Bevel | Chanfrein | شطفة | |
| Cap | Surépaisseur | التاج | |
| Couplant | Couplant | مادة الاقتران | |
| Coverage | Couverture | التغطية | |
| Crack | Fissure | شق | |
| Critical angle | Angle critique | الزاوية الحرجة | |
| DAC | Courbe DAC | منحنى DAC | |
| Dead zone | Zone morte | منطقة ميتة | |
| DGS | AVG (DGS) | DGS | |
| Element | Élément | عنصر | |
| Exit point | Point d’émergence | نقطة الخروج | |
| Flat-bottomed hole | Trou à fond plat | ثقب مسطح القاع | |
| FMC | FMC (matrice complète) | FMC | |
| Focal law | Loi focale (loi de retards) | قانون بؤري | |
| Focus | Foyer | البؤرة | |
| Gain | Gain | الكسب | |
| Gate | Porte | بوابة | |
| Grating lobe | Lobe de réseau | فص شبكي | |
| HAZ | ZAT | المنطقة المتأثرة بالحرارة | |
| Lack of fusion | Manque de fusion | نقص الانصهار | |
| Lack of penetration | Manque de pénétration | نقص الاختراق | |
| Lamination | Dédoublure | انفصال طبقي | |
| Lateral wave | Onde latérale | الموجة الجانبية | |
| Leg | Demi-bond | شوط | |
| Longitudinal wave | Onde longitudinale | موجة طولية | |
| Near field | Champ proche | المجال القريب | |
| Notch | Entaille | حز | |
| PCS | PCS (écartement) | PCS (المسافة بين المجسين) | |
| Pitch | Pas | الخطوة | |
| Porosity | Soufflures | مسامية | |
| PRF | PRF (cadence de tir) | PRF | |
| Probe | Traducteur | مجس | |
| Root | Racine | الجذر | |
| Sector scan | Balayage sectoriel | مسح قطاعي | |
| Shear wave | Onde transversale | موجة قص | |
| Side-drilled hole | Trou génératrice | ثقب جانبي | |
| Skip | Bond | قفزة | |
| Slag | Inclusion de laitier | خبث | |
| Sound path | Parcours sonore | مسار الصوت | |
| TCG | TCG | TCG | |
| TFM | TFM (focalisation en tous points) | TFM | |
| Tip echo | Écho de pointe | صدى الطرف | |
| TOFD | TOFD (temps de vol de la diffraction) | TOFD | |
| Undercut | Caniveau | نحر جانبي | |
| Wedge | Sabot | إسفين | |

## Choices that need your eye

Checked against published pages on 2026-12-26, see below. No page was found for these, so they need a person first:

- French: "bond" for skip, "trou génératrice", "point d’émergence", "écho de pointe", "lobe de réseau", "porte" for gate, "parcours sonore", "écartement des bords" for root gap.
- Arabic, lack of penetration: we write "نقص الاختراق". The pages read write "تغلغل" or "نفاذية". Which one do your inspectors use?
- Arabic, probe: we write "مجس". The Arabic Encyclopedia (Syria) writes "مسبار".
- Arabic, no page found: "شوط" for leg, "قفزة" for skip, "إسفين" for wedge, "شطفة" for bevel, "انفصال طبقي" for lamination, "فرق المنسوب" for hi-lo, "قانون بؤري" for focal law, "فص شبكي" for grating lobe. On the drawing "HAZ" stays in Latin letters.
- Short names of techniques and curves stay as they are: PAUT, TOFD, TFM, DAC, TCG.

## Checked against published pages (2026-12-26)

Only the words were compared; no text was copied. This check does not replace the reader: the sentences were not read by a person of the trade.

| Changed | From | To | Why |
|---|---|---|---|
| French, leg | trajet | demi-bond | The maker's pages count "premier demi-bond, deuxième demi-bond". "Trajet" also means the sound path |
| French, lamination | dédoublement | dédoublure | The word in teaching material for plates |
| French, hi-lo | dénivelé | défaut d’alignement | The word in the three-language list of weld flaws |
| French, half skip and full skip in the TFM lesson | demi-bond, bond entier | half skip, full skip | "Demi-bond" is now one leg. A French thesis on TFM keeps the English words for these path sets |
| Arabic, lack of fusion | انعدام الانصهار | نقص الانصهار | The word on the pages read. "انعدام" says that there is no fusion at all |

| Words found as we write them | Page |
|---|---|
| onde transversale, onde longitudinale, champ proche, traducteur | [ISO 5577, French preview](https://cdn.standards.iteh.ai/samples/63662/56358990d4ff42829394f65c04d75e0f/ISO-5577-2017.pdf) |
| fissure, caniveau, soufflure, manque de fusion, manque de pénétration, inclusion de laitier, surépaisseur, défaut d’alignement | [DVS, list in three languages](https://www.dvs-media.eu/media/pdf/600060.pdf) |
| ouverture, pas, élément, élévation, sabot, chanfrein | [Gauthier, thesis, ÉTS Montréal](https://espace.etsmtl.ca/id/eprint/3132/1/GAUTHIER_Baptiste.pdf) |
| réseau, traducteur multiéléments, loi de retards | [Cetim, technical note](https://www.cetim.fr/content/download/77874/fichier/2%20NoticeTechnique-LesUltrasonsMulti%C3%A9l%C3%A9ments.pdf) |
| demi-bond (seen in a search extract, page not opened) | [Evident, phased array pages](https://ims.evidentscientific.com/fr/learn/phased-array) |
| dédoublure (seen in a search extract, page not opened) | [Prodidac, teaching case for ultrasonics](https://prodidac.fr/Mat%E9riaux%20propri%E9t%E9s%20et%20essais/Essais%20des%20mat%E9riaux/MALLETTE%20P%C9DAGOGIQUE%20CND%20%28ULTASONS%29%0A-UT-AC) |
| موجة طولية، موجة قص | [Arabic Encyclopedia](https://mail.arab-ency.com.sy/scitech/details/165899) |
| نقص الانصهار، النحر، الخبث | [Welding flaws, blog](http://sayed111.blogspot.com/2019/07/welding-process-related-lack-of.html), [engineers' forum](https://almohandes.org/t/%D8%B9%D9%8A%D9%88%D8%A8-%D8%A7%D9%84%D9%84%D8%AD%D8%A7%D9%85-%E2%80%93-welding-defects/180058): weak sources |

Numbers and placeholders of all texts in the three languages were compared by a script: no fault found.
