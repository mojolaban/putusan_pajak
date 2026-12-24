// Dimensi analisis yang dipakai bersama oleh filter, tabel, dan tanya jawab.
export const DIM = {
  yr: (r) => [r.yr], ty: (r) => [r.ty], tax: (r) => [r.tax], out: (r) => [r.out], kind: (r) => [r.kind], skp: (r) => [r.skp],
  th: (r) => Object.keys(r.th), reg: (r) => Object.keys(r.regs), rs: (r) => r.rs || [], tpm: (r) => r.tpm || [],
  maj: (r) => [r.maj], hk: (r) => [r.hk, ...(r.ha || [])], pp: (r) => [r.pp], kpp: (r) => [r.kpp], wp: (r) => [r.wp], gk: (r) => [r.gk], af: (r) => r.af || [],
};
export const EVERY = new Set(['th', 'reg', 'rs']);
export const vals = (r, k) => DIM[k](r).filter((v) => v != null && v !== '');
export const match = (r, f) => Object.entries(f).every(([k, want]) => { if (!want?.length || !DIM[k]) return true; const have = vals(r, k); return EVERY.has(k) || k === 'hk' ? want.every((w) => have.includes(w)) : want.some((w) => have.includes(w)); });
