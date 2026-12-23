import type { Group } from '@ultrasim/core';

/**
 * Height with which each active element fires and hears. Hann: sin² (pi u), Hamming: 0.54 - 0.46 cos (2 pi u), u from
 * 0 to 1 over the aperture, at the middle of each element (Harris, Proc. IEEE 66, 1978). A dead element: 0.
 */
export function weightsOf(group: Pick<Group, 'apodisation' | 'dead'>, first: number, last: number): number[] {
  const n = last - first + 1;
  return Array.from({ length: n }, (_, i) => {
    if (group.dead.includes(first + i)) return 0;
    const turn = (2 * Math.PI * (i + 0.5)) / n;
    if (group.apodisation === 'hann') return 0.5 - 0.5 * Math.cos(turn);
    return group.apodisation === 'hamming' ? 0.54 - 0.46 * Math.cos(turn) : 1;
  });
}

/** Butterworth filters of the second order: 1 / sqrt(1 + (f / fc)^4). 0: this side is open. No delay is counted. */
export const filterAt = ({ highPass, lowPass }: Pick<Group, 'highPass' | 'lowPass'>, f: number) =>
  (highPass ? 1 / Math.sqrt(1 + (highPass / f) ** 4) : 1) *
  (lowPass ? 1 / Math.sqrt(1 + (f / lowPass) ** 4) : 1);

/**
 * What a square pulse of this width sends, against one of half a period of the centre frequency: the spectrum of a
 * square pulse is sin(pi f w) / (pi f). The bandwidth of the record is taken as measured with half a period. 0: that one.
 */
export const squareAt = (width: number, f: number, f0: number) =>
  width ? Math.sin(Math.PI * f * width) / Math.max(0.25, Math.sin((Math.PI * f) / (2 * f0))) : 1;
