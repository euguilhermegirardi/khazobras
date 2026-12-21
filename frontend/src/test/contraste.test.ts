import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

// Guarda de regressão do contraste (WCAG 2.1 AA) dos tokens de src/index.css, nos dois temas.
// Lê o CSS, compõe cores com alpha sobre o fundo e calcula a razão de luminância relativa.

type Rgba = [number, number, number, number];
type Tokens = Record<string, string>;

const css = readFileSync(resolve(process.cwd(), 'src/index.css'), 'utf8'); // vitest roda a partir de frontend/

function lerTokens(bloco: string): Tokens {
  const out: Tokens = {};
  for (const m of bloco.matchAll(/--([\w-]+):\s*([^;]+?);/g)) {
    const nome = m[1];
    const valor = m[2];
    if (nome && valor) out[nome] = valor.replace(/\/\*.*?\*\//g, '').trim();
  }
  return out;
}

const blocoClaro = /:root\s*\{([\s\S]*?)\n\}/.exec(css)?.[1] ?? '';
const blocoEscuro =
  /@media \(prefers-color-scheme: dark\)\s*\{\s*:root\s*\{([\s\S]*?)\n\s*\}\s*\}/.exec(css)?.[1] ?? '';

const CLARO = lerTokens(blocoClaro);
const ESCURO: Tokens = { ...CLARO, ...lerTokens(blocoEscuro) };

function cor(valor: string): Rgba {
  const hex = /^#([0-9a-f]{6})$/i.exec(valor);
  if (hex?.[1]) {
    const h = hex[1];
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16), 1];
  }
  const rgb = /^rgb\((\d+) (\d+) (\d+)(?: \/ ([\d.]+))?\)$/.exec(valor);
  if (rgb) return [Number(rgb[1]), Number(rgb[2]), Number(rgb[3]), rgb[4] === undefined ? 1 : Number(rgb[4])];
  throw new Error(`Cor não suportada no teste de contraste: ${valor}`);
}

/** Compõe `frente` (com alpha) sobre `fundo` opaco. */
function compor(frente: Rgba, fundo: Rgba, alphaExtra = 1): Rgba {
  const a = frente[3] * alphaExtra;
  return [
    frente[0] * a + fundo[0] * (1 - a),
    frente[1] * a + fundo[1] * (1 - a),
    frente[2] * a + fundo[2] * (1 - a),
    1,
  ];
}

function luminancia(c: Rgba): number {
  const [r, g, b] = [c[0], c[1], c[2]].map((v) => {
    const x = v / 255;
    return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function razao(a: Rgba, b: Rgba): number {
  const [maior, menor] = [luminancia(a), luminancia(b)].sort((x, y) => y - x) as [number, number];
  return (maior + 0.05) / (menor + 0.05);
}

/** Razão do token `frente` (composto, com alpha opcional extra como `ring-ring/70`) sobre o token `fundo`. */
function contraste(tema: Tokens, frente: string, fundo: string, alphaExtra = 1): number {
  const base = cor(tema['background'] ?? '');
  const bg = compor(cor(tema[fundo] ?? ''), base);
  const fg = compor(cor(tema[frente] ?? ''), bg, alphaExtra);
  return razao(fg, bg);
}

interface Par {
  frente: string;
  fundo: string;
  alvo: number;
  alpha?: number;
  motivo: string;
}

const TEXTO = 4.5;
const COMPONENTE = 3;

const PARES: Par[] = [
  { frente: 'input', fundo: 'card', alvo: COMPONENTE, motivo: 'borda de input/select/outline sobre o card' },
  { frente: 'input', fundo: 'background', alvo: COMPONENTE, motivo: 'borda de campo sobre o fundo da página' },
  { frente: 'primary-foreground', fundo: 'primary', alvo: TEXTO, motivo: 'texto do botão primário em repouso' },
  { frente: 'primary-foreground', fundo: 'primary-hover', alvo: TEXTO, motivo: 'texto do botão primário no hover' },
  {
    frente: 'sidebar-primary-foreground',
    fundo: 'sidebar-primary',
    alvo: TEXTO,
    motivo: 'texto sobre sidebar-primary',
  },
  { frente: 'destructive-foreground', fundo: 'destructive', alvo: TEXTO, motivo: 'texto do botão destrutivo' },
  ...['card', 'background', 'muted'].flatMap((fundo): Par[] => [
    { frente: 'destructive', fundo, alvo: TEXTO, motivo: `destructive como texto sobre ${fundo}` },
    { frente: 'danger', fundo, alvo: TEXTO, motivo: `danger como texto sobre ${fundo}` },
    { frente: 'muted-foreground', fundo, alvo: TEXTO, motivo: `texto secundário sobre ${fundo}` },
    { frente: 'primary', fundo, alvo: TEXTO, motivo: `primary como texto/link sobre ${fundo}` },
  ]),
  // Valor do KpiCard: texto de 22px semibold (texto grande: 3:1 bastaria), mas mantemos 4,5:1 sobre bg-muted.
  ...(['info', 'success', 'warning', 'danger'] as const).map((frente): Par => ({
    frente,
    fundo: 'muted',
    alvo: TEXTO,
    motivo: `valor do KpiCard (${frente}) sobre muted`,
  })),
  { frente: 'ring', fundo: 'card', alvo: COMPONENTE, alpha: 0.7, motivo: 'anel de foco (ring-ring/70) sobre card' },
  { frente: 'ring', fundo: 'background', alvo: COMPONENTE, alpha: 0.7, motivo: 'anel de foco sobre o fundo' },
  { frente: 'sidebar-ring', fundo: 'sidebar', alvo: COMPONENTE, alpha: 0.7, motivo: 'anel de foco da sidebar' },
  { frente: 'skeleton', fundo: 'card', alvo: 1.3, motivo: 'Skeleton visível sobre o card' },
  { frente: 'skeleton', fundo: 'background', alvo: 1.3, motivo: 'Skeleton visível sobre o fundo' },
];

describe.each([
  ['claro', CLARO],
  ['escuro', ESCURO],
])('contraste dos tokens no tema %s', (_nome, tema) => {
  it.each(PARES)('$frente sobre $fundo: $motivo (alvo $alvo:1)', ({ frente, fundo, alvo, alpha }) => {
    expect(contraste(tema, frente, fundo, alpha)).toBeGreaterThanOrEqual(alvo);
  });
});
