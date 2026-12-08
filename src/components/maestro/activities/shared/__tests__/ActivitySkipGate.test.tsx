import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { QueryClientProvider } from '@tanstack/react-query';
import { makeQueryClient } from '@/test/utils';
import { ActivitySkipGate } from '../ActivitySkipGate';

// O gate é o ÚNICO ponto de integração do "Não possuo esses dados" — o
// ContentRenderer o monta em volta de todas as ~54 atividades do registry.
// Se ele quebrar, o feature inteiro quebra em todas as atividades de uma vez.

const skipState = {
  isSkipped: false,
  isCompleted: false,
  isPending: false,
};
const skipFn = vi.fn().mockResolvedValue(undefined);
const unskipFn = vi.fn().mockResolvedValue(undefined);

vi.mock('@/hooks/maestro/useActivitySkip', () => ({
  useActivitySkip: () => ({
    ...skipState,
    isLoading: false,
    skip: skipFn,
    unskip: unskipFn,
    error: null,
  }),
}));

const scopedState = { isReady: true };

vi.mock('@/hooks/maestro/useScopedSubmissionTarget', () => ({
  useScopedSubmissionTarget: () => ({
    scope: 'user',
    cohort: 'paid',
    targets: [],
    selectedId: null,
    setSelectedId: () => {},
    target: {},
    isReady: scopedState.isReady,
    needsPicker: false,
  }),
}));

const roleState = { isMaestroAdmin: false };

vi.mock('@/hooks/maestro/useMaestroRole', () => ({
  useMaestroRole: () => ({ isMaestroAdmin: roleState.isMaestroAdmin, isLoading: false }),
}));

vi.mock('@/hooks/use-toast', () => ({
  useToast: () => ({ toast: vi.fn() }),
}));

function Activity() {
  return <div data-testid="activity-body">formulário da atividade</div>;
}

function renderGate(activityKey = 'bloco-3-missao') {
  const client = makeQueryClient();
  return render(
    <QueryClientProvider client={client}>
      <ActivitySkipGate activityKey={activityKey} Component={Activity} />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  skipState.isSkipped = false;
  skipState.isCompleted = false;
  skipState.isPending = false;
  scopedState.isReady = true;
  roleState.isMaestroAdmin = false;
  skipFn.mockClear();
  unskipFn.mockClear();
});

describe('ActivitySkipGate — quando a atividade está aberta', () => {
  it('renderiza a atividade com o botão de pular', () => {
    renderGate();
    expect(screen.getByTestId('activity-body')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Não possuo esses dados' }),
    ).toBeInTheDocument();
  });

  it('esconde o botão de quem já respondeu', () => {
    skipState.isCompleted = true;
    renderGate();
    expect(
      screen.queryByRole('button', { name: 'Não possuo esses dados' }),
    ).not.toBeInTheDocument();
  });

  // Sem escopo resolvido o skip iria para o alvo errado (produto/empresa
  // errados), que é caro de desfazer.
  it('esconde o botão enquanto o escopo não resolveu', () => {
    scopedState.isReady = false;
    renderGate();
    expect(
      screen.queryByRole('button', { name: 'Não possuo esses dados' }),
    ).not.toBeInTheDocument();
  });
});

describe('ActivitySkipGate — o diálogo de confirmação', () => {
  it('não pula sem confirmar: o clique só abre o diálogo', async () => {
    renderGate();

    fireEvent.click(screen.getByRole('button', { name: 'Não possuo esses dados' }));

    expect(screen.getByRole('alertdialog')).toBeInTheDocument();
    expect(skipFn).not.toHaveBeenCalled();
  });

  it('avisa que os capstones saem sem os dados', async () => {
    renderGate('bloco-3-missao'); // alimenta Playbook e Planejamento
    fireEvent.click(screen.getByRole('button', { name: 'Não possuo esses dados' }));

    const dialog = screen.getByRole('alertdialog');
    expect(dialog).toHaveTextContent(/Playbook/);
    expect(dialog).toHaveTextContent(/Planejamento/);
  });

  // O aviso de dependências é o pedido explícito do BRL-340.
  it('lista as atividades afetadas quando existem dependentes', async () => {
    renderGate('bloco-4-posicionamento');
    fireEvent.click(screen.getByRole('button', { name: 'Não possuo esses dados' }));

    const dialog = screen.getByRole('alertdialog');
    expect(dialog).toHaveTextContent(/afeta outras atividades/i);
    expect(dialog).toHaveTextContent(/Isca digital/);
    expect(dialog).toHaveTextContent(/Oferta irresistível/);
  });

  it('avisa em tom mais forte quando a dependência é bloqueante', async () => {
    renderGate('vendas-bloco-3-icp'); // Script de vendas não gera sem ICP
    fireEvent.click(screen.getByRole('button', { name: 'Não possuo esses dados' }));

    const dialog = screen.getByRole('alertdialog');
    expect(dialog).toHaveTextContent(/travar outras atividades/i);
    expect(dialog).toHaveTextContent(/Script de vendas/);
  });

  it('não mostra o bloco de dependências quando não há nenhuma', async () => {
    renderGate('bloco-3-missao');
    fireEvent.click(screen.getByRole('button', { name: 'Não possuo esses dados' }));

    const dialog = screen.getByRole('alertdialog');
    expect(dialog).not.toHaveTextContent(/afeta outras atividades/i);
    expect(dialog).not.toHaveTextContent(/travar outras atividades/i);
  });

  it('confirmar chama o skip', async () => {
    renderGate();
    fireEvent.click(screen.getByRole('button', { name: 'Não possuo esses dados' }));

    // O botão do diálogo tem o mesmo rótulo do gatilho; o do diálogo é o
    // segundo na árvore.
    const confirmar = screen
      .getAllByRole('button', { name: /^Não possuo esses dados$/ })
      .at(-1)!;
    fireEvent.click(confirmar);

    await waitFor(() => expect(skipFn).toHaveBeenCalled());
  });

  // O cliente não precisa justificar a ausência do dado — o diálogo é só
  // aviso + confirmação.
  it('não pede motivo', () => {
    renderGate();
    fireEvent.click(screen.getByRole('button', { name: 'Não possuo esses dados' }));

    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  });
});

describe('ActivitySkipGate — quando a atividade está pulada', () => {
  it('troca o exercício pelo card de pulada', () => {
    skipState.isSkipped = true;
    renderGate();

    expect(screen.queryByTestId('activity-body')).not.toBeInTheDocument();
    expect(screen.getByText(/Atividade pulada/)).toBeInTheDocument();
  });

  it('desfazer é direto, sem diálogo', async () => {
    skipState.isSkipped = true;
    renderGate();

    fireEvent.click(screen.getByRole('button', { name: /Tenho esses dados/ }));
    await waitFor(() => expect(unskipFn).toHaveBeenCalled());
  });
});

describe('ActivitySkipGate — quando a atividade está concluída', () => {
  it('fecha o exercício em verde e tira o botão de pular', () => {
    skipState.isCompleted = true;
    renderGate();

    expect(screen.getAllByText(/Exercício concluído/).length).toBeGreaterThan(0);
    expect(
      screen.queryByRole('button', { name: 'Não possuo esses dados' }),
    ).not.toBeInTheDocument();
  });

  it('mantém a resposta visível, mas inativa', () => {
    skipState.isCompleted = true;
    renderGate();

    const body = screen.getByTestId('activity-body');
    expect(body).toBeInTheDocument();
    expect(body.closest('.pointer-events-none')).not.toBeNull();
    expect(body.closest('[aria-disabled="true"]')).not.toBeNull();
  });

  it('admin continua com o exercício aberto', () => {
    skipState.isCompleted = true;
    roleState.isMaestroAdmin = true;
    renderGate();

    expect(screen.getByTestId('activity-body')).toBeInTheDocument();
    expect(screen.queryAllByText(/Exercício concluído/)).toHaveLength(0);
  });
});
