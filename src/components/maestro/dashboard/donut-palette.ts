// Paleta das roscas, em módulo próprio: `Donut.tsx` só exporta componentes,
// senão o fast-refresh do Vite desiste do arquivo inteiro.
//
// São os três primeiros slots categóricos do sistema de dataviz, na ordem fixa.
// Validados para TODOS os pares (o caso da pizza: todo setor confronta todo
// setor) nos dois temas, contra as superfícies reais deste projeto — ΔE 9,2
// claro / 9,4 escuro sob daltonismo, acima do piso de 8. Acima de três matizes
// nenhuma ordenação passa a aferição, por isso `foldSegments` dobra a cauda em
// "Outros" em vez de gerar uma 4ª cor.
//
// O aqua fica em 2,82:1 na superfície clara — abaixo de 3:1. A regra de alívio
// pede rótulo visível, e é o que `DonutLegend` entrega: nome + valor ao lado de
// cada setor, nunca só a cor.

export const DONUT_STYLE = `
.maestro-donut {
  --donut-1: #2a78d6;
  --donut-2: #eb6834;
  --donut-3: #1baf7a;
  --donut-rest: #e1e0d9;
  --donut-surface: #ffffff;
}
.dark .maestro-donut {
  --donut-1: #3987e5;
  --donut-2: #d95926;
  --donut-3: #199e70;
  --donut-rest: #2c2c2a;
  --donut-surface: #1a1a1a;
}
`;

export const DONUT_COLORS = ['var(--donut-1)', 'var(--donut-2)', 'var(--donut-3)'];
export const DONUT_REST = 'var(--donut-rest)';

export interface DonutSlice {
  id: string;
  label: string;
  value: number;
  color: string;
}
