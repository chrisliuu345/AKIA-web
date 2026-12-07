export const APP_NAME = 'AKIA';
export const APP_FULL_NAME = 'Open-source Personal IE & Quality Analysis';
export const APP_VERSION = '4.7.0';

export interface ChartConstants {
  A2: number;
  D3: number;
  D4: number;
  A3: number;
  B3: number;
  B4: number;
  d2: number;
  c4: number;
}

export const CONTROL_CHART_CONSTANTS: Record<number, ChartConstants> = {
  2:  { A2: 1.880, D3: 0.000, D4: 3.267, A3: 2.659, B3: 0.000, B4: 3.267, d2: 1.128, c4: 0.7979 },
  3:  { A2: 1.023, D3: 0.000, D4: 2.574, A3: 1.954, B3: 0.000, B4: 2.568, d2: 1.693, c4: 0.8862 },
  4:  { A2: 0.729, D3: 0.000, D4: 2.282, A3: 1.628, B3: 0.000, B4: 2.266, d2: 2.059, c4: 0.9213 },
  5:  { A2: 0.577, D3: 0.000, D4: 2.114, A3: 1.427, B3: 0.000, B4: 2.089, d2: 2.326, c4: 0.9400 },
  6:  { A2: 0.483, D3: 0.000, D4: 2.004, A3: 1.287, B3: 0.030, B4: 1.970, d2: 2.534, c4: 0.9515 },
  7:  { A2: 0.419, D3: 0.076, D4: 1.924, A3: 1.182, B3: 0.118, B4: 1.882, d2: 2.704, c4: 0.9594 },
  8:  { A2: 0.373, D3: 0.136, D4: 1.864, A3: 1.099, B3: 0.185, B4: 1.815, d2: 2.847, c4: 0.9650 },
  9:  { A2: 0.337, D3: 0.184, D4: 1.816, A3: 1.032, B3: 0.239, B4: 1.761, d2: 2.970, c4: 0.9693 },
  10: { A2: 0.308, D3: 0.223, D4: 1.777, A3: 0.975, B3: 0.284, B4: 1.716, d2: 3.078, c4: 0.9727 },
  11: { A2: 0.285, D3: 0.256, D4: 1.744, A3: 0.927, B3: 0.321, B4: 1.679, d2: 3.173, c4: 0.9754 },
  12: { A2: 0.266, D3: 0.283, D4: 1.717, A3: 0.886, B3: 0.354, B4: 1.646, d2: 3.258, c4: 0.9776 },
  13: { A2: 0.249, D3: 0.307, D4: 1.693, A3: 0.850, B3: 0.382, B4: 1.618, d2: 3.336, c4: 0.9794 },
  14: { A2: 0.235, D3: 0.328, D4: 1.672, A3: 0.817, B3: 0.406, B4: 1.594, d2: 3.407, c4: 0.9810 },
  15: { A2: 0.223, D3: 0.347, D4: 1.653, A3: 0.789, B3: 0.428, B4: 1.572, d2: 3.472, c4: 0.9823 },
  16: { A2: 0.212, D3: 0.363, D4: 1.637, A3: 0.763, B3: 0.448, B4: 1.552, d2: 3.532, c4: 0.9835 },
  17: { A2: 0.203, D3: 0.378, D4: 1.622, A3: 0.739, B3: 0.466, B4: 1.534, d2: 3.588, c4: 0.9845 },
  18: { A2: 0.194, D3: 0.391, D4: 1.608, A3: 0.718, B3: 0.482, B4: 1.518, d2: 3.640, c4: 0.9854 },
  19: { A2: 0.187, D3: 0.403, D4: 1.597, A3: 0.698, B3: 0.497, B4: 1.503, d2: 3.689, c4: 0.9862 },
  20: { A2: 0.180, D3: 0.415, D4: 1.585, A3: 0.680, B3: 0.510, B4: 1.490, d2: 3.735, c4: 0.9869 },
  21: { A2: 0.173, D3: 0.425, D4: 1.575, A3: 0.663, B3: 0.523, B4: 1.477, d2: 3.778, c4: 0.9876 },
  22: { A2: 0.167, D3: 0.434, D4: 1.566, A3: 0.647, B3: 0.534, B4: 1.466, d2: 3.819, c4: 0.9882 },
  23: { A2: 0.162, D3: 0.443, D4: 1.557, A3: 0.633, B3: 0.545, B4: 1.455, d2: 3.858, c4: 0.9887 },
  24: { A2: 0.157, D3: 0.451, D4: 1.548, A3: 0.619, B3: 0.555, B4: 1.445, d2: 3.895, c4: 0.9892 },
  25: { A2: 0.153, D3: 0.459, D4: 1.541, A3: 0.606, B3: 0.565, B4: 1.435, d2: 3.931, c4: 0.9896 },
};

export const NELSON_RULES_ZH: Record<number, string> = {
  1: '一点超出3σ控制限',
  2: '连续9点在中心线同一侧',
  3: '连续6点递增或递减',
  4: '连续14点交替上下',
  5: '连续3点中有2点超出2σ',
  6: '连续5点中有4点超出1σ',
  7: '连续15点在中心线±1σ内',
  8: '连续8点在中心线±1σ外（两侧）',
};

export const NELSON_RULES_EN: Record<number, string> = {
  1: 'One point beyond 3σ control limit',
  2: '9 consecutive points on same side of center line',
  3: '6 consecutive points steadily increasing or decreasing',
  4: '14 consecutive points alternating up and down',
  5: '2 of 3 consecutive points beyond 2σ (same side)',
  6: '4 of 5 consecutive points beyond 1σ (same side)',
  7: '15 consecutive points within ±1σ of center line',
  8: '8 consecutive points outside ±1σ (either side)',
};

export const OEE_WORLD_CLASS = 0.85;
export const OEE_GOOD = 0.65;
export const OEE_FAIR = 0.40;

export const RPN_CRITICAL = 200;
export const RPN_HIGH = 100;
export const RPN_MEDIUM = 50;

export function getCapabilityGrade(cpk: number): { grade: string; labelZh: string; labelEn: string } {
  if (cpk >= 1.67) return { grade: 'A+', labelZh: '特优', labelEn: 'World Class' };
  if (cpk >= 1.33) return { grade: 'A', labelZh: '优', labelEn: 'Capable' };
  if (cpk >= 1.0) return { grade: 'B', labelZh: '良好', labelEn: 'Acceptable' };
  if (cpk >= 0.67) return { grade: 'C', labelZh: '一般', labelEn: 'Marginal' };
  return { grade: 'D', labelZh: '差', labelEn: 'Incapable' };
}
