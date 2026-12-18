import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { ADMIN_NAV } from '@/layouts/navigation';
import { renderApp } from '@/test/helpers';
import { ACOES_QUATRO, OBRA_ID, proximasAcoesApi, ROTA } from '@/test/proximasAcoes';
import { server } from '@/test/server';

describe('Próximas ações - básico', () => {
  it('lista as ações com o badge "Atrasada" no lugar do status e os textos de campo vazio', async () => {
    const api = proximasAcoesApi(ACOES_QUATRO);
    server.use(...api.handlers);
    renderApp(ROTA, 'Admin');

    const tabela = await screen.findByRole('table');
    const linha = within(tabela).getByTitle('Pedir cimento para a laje do 2º andar').closest('tr')!;
    expect(within(linha).getByText('Atrasada')).toBeInTheDocument();
    expect(within(linha).getByText('10/12/2026')).toBeInTheDocument();

    const semPrazo = within(tabela).getByTitle('Revisar o projeto hidráulico').closest('tr')!;
    expect(within(semPrazo).getByText('Sem prazo')).toBeInTheDocument();
    expect(within(semPrazo).getByText('—')).toBeInTheDocument();
    expect(api.obras.every((id) => id === OBRA_ID)).toBe(true);
  });

  it('trocar o status na linha reenvia a ação inteira com o status novo', async () => {
    const api = proximasAcoesApi(ACOES_QUATRO);
    server.use(...api.handlers);
    renderApp(ROTA, 'Master');

    await userEvent.selectOptions(await screen.findByLabelText('Status de Agendar a concretagem'), 'em_andamento');

    expect(await screen.findByText('Status atualizado.')).toBeInTheDocument();
    expect(api.puts).toEqual([
      {
        id: '60000000-0000-0000-0000-000000000004',
        body: {
          descricao: 'Agendar a concretagem',
          responsavel: 'Equipe de estrutura',
          prazo: '2027-01-15',
          status: 'em_andamento',
        },
      },
    ]);
  });

  it('Client vai para /sem-permissao sem chamar a API', async () => {
    const api = proximasAcoesApi(ACOES_QUATRO);
    server.use(...api.handlers);
    renderApp(ROTA, 'Client');

    expect(await screen.findByText(/sem permiss/i)).toBeInTheDocument();
    expect(api.chamadas).toBe(0);
  });

  it('o item do menu vem logo depois do Dashboard', () => {
    expect(ADMIN_NAV.obra[1]?.label).toBe('Próximas ações');
    expect(ADMIN_NAV.obra[1]?.to).toBe('/admin/obras/:obraId/proximas-acoes');
  });
});
