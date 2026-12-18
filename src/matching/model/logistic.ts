// L2-regularised logistic regression fitted by Newton/IRLS on standardised columns.
// Deterministic: no randomness, fixed iteration order.

export interface LogisticModel {
  features: string[];
  mean: number[];
  std: number[];
  /** Coefficients on standardised features. */
  coef: number[];
  intercept: number;
  l2: number;
}

export interface FitOptions {
  features: string[];
  l2?: number;
  sampleWeight?: number[];
  maxIter?: number;
  tol?: number;
}

const STD_FLOOR = 1e-9;

function sigmoid(z: number): number {
  return z >= 0 ? 1 / (1 + Math.exp(-z)) : Math.exp(z) / (1 + Math.exp(z));
}

/** Solve A x = b (A symmetric positive definite, n x n, row-major flat) by Gaussian elimination with pivoting. */
function solve(A: number[], b: number[], n: number): number[] {
  const M = A.slice();
  const x = b.slice();
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r * n + c]) > Math.abs(M[p * n + c])) p = r;
    if (p !== c) {
      for (let k = 0; k < n; k++) [M[c * n + k], M[p * n + k]] = [M[p * n + k], M[c * n + k]];
      [x[c], x[p]] = [x[p], x[c]];
    }
    const d = M[c * n + c] || 1e-12;
    for (let r = c + 1; r < n; r++) {
      const f = M[r * n + c] / d;
      if (f === 0) continue;
      for (let k = c; k < n; k++) M[r * n + k] -= f * M[c * n + k];
      x[r] -= f * x[c];
    }
  }
  for (let r = n - 1; r >= 0; r--) {
    let s = x[r];
    for (let k = r + 1; k < n; k++) s -= M[r * n + k] * x[k];
    x[r] = s / (M[r * n + r] || 1e-12);
  }
  return x;
}

export function fitLogistic(X: number[][], y: number[], opts: FitOptions): LogisticModel {
  const n = X.length;
  const p = opts.features.length;
  const l2 = opts.l2 ?? 1.0;
  const maxIter = opts.maxIter ?? 50;
  const tol = opts.tol ?? 1e-7;
  const w = opts.sampleWeight ?? new Array(n).fill(1);
  if (y.length !== n || w.length !== n) throw new Error('fitLogistic: X, y, sampleWeight length mismatch');

  // Weighted mean / std per column.
  let wsum = 0;
  for (let i = 0; i < n; i++) wsum += w[i];
  const mean = new Array(p).fill(0);
  const std = new Array(p).fill(1);
  for (let j = 0; j < p; j++) {
    let m = 0;
    for (let i = 0; i < n; i++) m += w[i] * X[i][j];
    m /= wsum;
    let v = 0;
    for (let i = 0; i < n; i++) v += w[i] * (X[i][j] - m) ** 2;
    v = Math.sqrt(v / wsum);
    mean[j] = m;
    std[j] = Math.max(v, STD_FLOOR);
  }
  const active: number[] = [];
  for (let j = 0; j < p; j++) {
    let v = 0;
    for (let i = 0; i < n; i++) v += w[i] * (X[i][j] - mean[j]) ** 2;
    if (Math.sqrt(v / wsum) > STD_FLOOR) active.push(j);
  }
  const q = active.length + 1; // intercept at index 0
  const Z = new Float64Array(n * q);
  for (let i = 0; i < n; i++) {
    Z[i * q] = 1;
    for (let a = 0; a < active.length; a++) {
      const j = active[a];
      Z[i * q + a + 1] = (X[i][j] - mean[j]) / std[j];
    }
  }

  const loss = (beta: number[]): number => {
    let L = 0;
    for (let i = 0; i < n; i++) {
      let z = 0;
      for (let k = 0; k < q; k++) z += Z[i * q + k] * beta[k];
      // log(1+e^z) - y z, stable
      L += w[i] * ((z > 0 ? z + Math.log1p(Math.exp(-z)) : Math.log1p(Math.exp(z))) - y[i] * z);
    }
    for (let k = 1; k < q; k++) L += 0.5 * l2 * beta[k] * beta[k];
    return L;
  };

  let beta = new Array(q).fill(0);
  let cur = loss(beta);
  for (let it = 0; it < maxIter; it++) {
    const g = new Array(q).fill(0);
    const H = new Array(q * q).fill(0);
    for (let i = 0; i < n; i++) {
      let z = 0;
      for (let k = 0; k < q; k++) z += Z[i * q + k] * beta[k];
      const pr = sigmoid(z);
      const r = w[i] * (pr - y[i]);
      const s = w[i] * pr * (1 - pr);
      for (let a = 0; a < q; a++) {
        const za = Z[i * q + a];
        g[a] += r * za;
        for (let b = a; b < q; b++) H[a * q + b] += s * za * Z[i * q + b];
      }
    }
    for (let a = 1; a < q; a++) {
      g[a] += l2 * beta[a];
      H[a * q + a] += l2;
    }
    for (let a = 0; a < q; a++) for (let b = 0; b < a; b++) H[a * q + b] = H[b * q + a];
    H[0] += 1e-10;
    const step = solve(H, g, q);
    let t = 1;
    let next = beta;
    let nl = cur;
    for (let h = 0; h < 30; h++) {
      next = beta.map((v, k) => v - t * step[k]);
      nl = loss(next);
      if (nl <= cur + 1e-12) break;
      t /= 2;
    }
    if (nl > cur + 1e-12) break; // no improving step
    const delta = Math.max(...next.map((v, k) => Math.abs(v - beta[k])));
    beta = next;
    const improved = cur - nl;
    cur = nl;
    if (delta < tol || improved < tol * 1e-3) break;
  }

  const coef = new Array(p).fill(0);
  active.forEach((j, a) => (coef[j] = beta[a + 1]));
  return { features: opts.features.slice(), mean, std, coef, intercept: beta[0], l2 };
}

/** Log-odds for a raw feature row. */
export function logit(m: LogisticModel, x: number[]): number {
  let z = m.intercept;
  for (let j = 0; j < m.coef.length; j++) z += (m.coef[j] * (x[j] - m.mean[j])) / m.std[j];
  return z;
}

export function predict(m: LogisticModel, x: number[]): number {
  return sigmoid(logit(m, x));
}

/** Per-feature log-odds relative to the average row: coef_i * (x_i - mean_i) / std_i. logit = intercept + sum. */
export function contributions(m: LogisticModel, x: number[]): number[] {
  return m.coef.map((c, j) => (c * (x[j] - m.mean[j])) / m.std[j]);
}
