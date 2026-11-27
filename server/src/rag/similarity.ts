export function dot(a: number[], b: number[]): number {
  if (a.length !== b.length) throw new Error("Los vectores deben tener la misma dimensión");
  let sum = 0;
  for (let i = 0; i < a.length; i++) sum += a[i] * b[i];
  return sum;
}

export function norm(a: number[]): number {
  return Math.sqrt(dot(a, a));
}

export function cosineSimilarity(a: number[], b: number[]): number {
  const denom = norm(a) * norm(b);
  return denom === 0 ? 0 : dot(a, b) / denom;
}

export function normalize(a: number[]): number[] {
  const n = norm(a);
  return n === 0 ? a : a.map((x) => x / n);
}