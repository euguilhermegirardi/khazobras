/** Espelha EmpresaResponse (GET/PUT /empresa). Empresa ainda não cadastrada: `nome: ""` e `updatedAt: null`. */
export interface Empresa {
  nome: string;
  cnpjCpf: string | null;
  engenheiroResponsavel: string | null;
  crea: string | null;
  telefone: string | null;
  email: string | null;
  endereco: string | null;
  updatedAt: string | null;
}

/** Corpo do PUT /empresa (substituição completa; campo vazio vai como null). */
export interface EmpresaRequest {
  nome: string;
  cnpjCpf: string | null;
  engenheiroResponsavel: string | null;
  crea: string | null;
  telefone: string | null;
  email: string | null;
  endereco: string | null;
}

/** Situação do colaborador na resposta (PascalCase). */
export type EquipeStatus = 'Ativo' | 'Inativo';

/** Situação no request (snake_case/minúsculo). */
export type EquipeStatusRequest = 'ativo' | 'inativo';

/** Espelha o colaborador de GET/POST/PUT /equipe. `valorDiaria` é custo interno: só Admin/Master. */
export interface EquipeMembro {
  id: string;
  nome: string;
  funcao: string | null;
  contato: string | null;
  valorDiaria: number | null;
  status: EquipeStatus;
  createdAt: string;
  updatedAt: string;
}

/** Corpo do POST/PUT /equipe. */
export interface EquipeRequest {
  nome: string;
  funcao: string | null;
  contato: string | null;
  valorDiaria: number | null;
  status: EquipeStatusRequest;
}

/** Corpo do POST /users/me/senha. Só trafega aqui: nunca em log, storage ou mensagem. */
export interface TrocarSenhaRequest {
  senhaAtual: string;
  novaSenha: string;
}
