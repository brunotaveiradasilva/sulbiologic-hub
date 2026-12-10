import { sessaoSalva } from '../features/auth/auth'
import * as mock from './apiMock'
import type {
  Agendamento,
  ClienteCampanhaOrgannact,
  ClienteCampanhaRecuperacaoLb,
  ClienteCampanhaWellpet,
  ClienteEspecialistaPet,
  Fornecedor,
  LoginGerado,
  Material,
  MeuLogin,
  MeusDados,
  Meta,
  MetaRepresentante,
  PositivacaoClientes,
  Role,
  Status,
  TotalVendidoMensal,
  UnidadeMeta,
  Representante,
  UsuarioResumo,
  VendasPeriodo,
} from '../types'

// Em desenvolvimento cai no back-end local (docker compose up na almoxarifado-api);
// em produção vem do VITE_API_URL configurado no build do GitHub Pages.
const BASE_URL = (import.meta.env.VITE_API_URL || 'http://localhost:8080').replace(/\/$/, '')

// VITE_MOCK_API=true (num .env local, nunca commitado) troca toda chamada de rede por um backend
// falso em memória (src/api/apiMock.ts) — pra ver a interface funcionando sem precisar de Docker.
const MOCK = import.meta.env.VITE_MOCK_API === 'true'

/** Build de demonstração (/demo no GitHub Pages): sem back-end, dados fictícios em memória. */
export const MODO_DEMO = MOCK

/** Erro de rede ou resposta não-2xx da API, com a mensagem já pronta pra mostrar ao usuário. */
export class ErroApi extends Error {}

// Avisado quando a API devolve 401 (token ausente, inválido ou expirado), pra quem estiver
// cuidando da sessão (useAuth) derrubar o usuário de volta pra tela de login.
let aoExpirar: (() => void) | null = null
export function aoSessaoExpirar(fn: (() => void) | null): void {
  aoExpirar = fn
}

// Leituras do que já está salvo no banco: se passar disso, desiste e mostra erro com "Tentar de novo"
// em vez de ficar carregando pra sempre. Folgado porque o Render Free leva ~1 min pra acordar.
const TEMPO_LIMITE_LEITURA_MS = 90_000
// Depois disso sem resposta, avisa na tela que o servidor provavelmente está acordando.
const DEMORA_PRA_AVISAR_MS = 5_000

// Quantas leituras estão demorando além do normal agora; quem estiver ouvindo (App) mostra o aviso.
let demorando = 0
let aoMudarDemora: ((demorando: boolean) => void) | null = null
export function aoServidorDemorar(fn: ((demorando: boolean) => void) | null): void {
  aoMudarDemora = fn
}

interface OpcoesRequisicao extends RequestInit {
  /** 0 = sem limite. Padrão: TEMPO_LIMITE_LEITURA_MS em GET, sem limite no resto (sincronizações demoram). */
  tempoLimiteMs?: number
}

async function requisitar<T>(caminho: string, opcoes?: OpcoesRequisicao): Promise<T> {
  const sessao = sessaoSalva()
  const { tempoLimiteMs, ...init } = opcoes ?? {}
  const ehLeitura = !init.method || init.method === 'GET'
  const limite = tempoLimiteMs ?? (ehLeitura ? TEMPO_LIMITE_LEITURA_MS : 0)

  const controle = new AbortController()
  let estourou = false
  const timerLimite = limite
    ? setTimeout(() => {
        estourou = true
        controle.abort()
      }, limite)
    : undefined
  let avisou = false
  const timerAviso = limite
    ? setTimeout(() => {
        avisou = true
        if (demorando++ === 0) aoMudarDemora?.(true)
      }, DEMORA_PRA_AVISAR_MS)
    : undefined

  let resposta: Response
  try {
    resposta = await fetch(`${BASE_URL}${caminho}`, {
      headers: {
        'Content-Type': 'application/json',
        ...(sessao ? { Authorization: `Bearer ${sessao.token}` } : {}),
      },
      ...init,
      signal: controle.signal,
    })
  } catch {
    throw new ErroApi(
      estourou
        ? 'O servidor demorou demais pra responder. Tente de novo em instantes.'
        : 'Não foi possível falar com o servidor. Verifique sua conexão e tente de novo.',
    )
  } finally {
    clearTimeout(timerLimite)
    clearTimeout(timerAviso)
    if (avisou && --demorando === 0) aoMudarDemora?.(false)
  }

  // 401 com sessão salva = token expirou/foi revogado: derruba pra tela de login com um aviso
  // genérico. 401 sem sessão (ex.: senha errada no login) segue pro tratamento normal abaixo,
  // que usa a mensagem de erro de verdade que a API mandou.
  if (resposta.status === 401 && sessao) {
    aoExpirar?.()
    throw new ErroApi('Sua sessão expirou. Entre de novo.')
  }

  if (!resposta.ok) {
    const corpo = await resposta.json().catch(() => null)
    throw new ErroApi(corpo?.erro || `O servidor respondeu com erro (${resposta.status}).`)
  }

  // Corpo vazio (204, ou 201/200 sem corpo, como em criarUsuario/excluirUsuario) não é JSON
  // válido — .json() quebraria nele. Só tenta interpretar como JSON se realmente veio algo.
  const texto = await resposta.text()
  return (texto ? JSON.parse(texto) : undefined) as T
}

export function login(
  usuario: string,
  senha: string,
): Promise<{ token: string; usuario: string; role: Role; avatar: string | null; nome: string | null }> {
  if (MOCK) return mock.login(usuario)
  // Costuma ser a 1ª chamada depois do servidor dormir: com limite, ganha o aviso de "acordando".
  return requisitar('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ usuario, senha }),
    tempoLimiteMs: TEMPO_LIMITE_LEITURA_MS,
  })
}

/** O próprio login de quem está com sessão — nome, foto e perfil atualizados pelo admin. */
export function eu(): Promise<MeuLogin> {
  if (MOCK) return mock.eu()
  return requisitar('/api/auth/eu')
}

/** Minha conta: nome, contato e nascimento de quem está logado. */
export function atualizarMeusDados(dados: MeusDados): Promise<MeuLogin> {
  if (MOCK) return mock.atualizarMeusDados(dados)
  return requisitar('/api/auth/eu', { method: 'PUT', body: JSON.stringify(dados) })
}

export function listarUsuarios(): Promise<UsuarioResumo[]> {
  if (MOCK) return mock.listarUsuarios()
  return requisitar('/api/auth/usuarios')
}

/** Perfil e dados da pessoa de um login. representanteId é obrigatório (e só vale) quando o role é REPRESENTANTE. */
export interface DadosUsuario {
  role: Role
  representanteId: string | null
  nome: string
  sobrenome: string
  email: string
  /** AAAA-MM-DD, ou null se não informada. */
  dataNascimento: string | null
  celular: string
  ativo: boolean
}

/** Cria um login de representante, com senha aleatória, pra cada id (ou, sem ids, pra todo representante sem login). */
export function gerarLoginsRepresentantes(representanteIds: string[]): Promise<LoginGerado[]> {
  if (MOCK) return mock.gerarLoginsRepresentantes(representanteIds)
  return requisitar('/api/auth/usuarios/representantes', {
    method: 'POST',
    body: JSON.stringify({ representanteIds }),
  })
}

/** Troca a senha do login por uma aleatória e devolve ela. */
export function gerarNovaSenha(usuario: string): Promise<LoginGerado> {
  if (MOCK) return mock.gerarNovaSenha(usuario)
  return requisitar(`/api/auth/usuarios/${encodeURIComponent(usuario)}/nova-senha`, { method: 'POST' })
}

export function criarUsuario(usuario: string, senha: string, dados: DadosUsuario): Promise<void> {
  if (MOCK) return mock.criarUsuario(usuario, dados)
  return requisitar('/api/auth/usuarios', { method: 'POST', body: JSON.stringify({ usuario, senha, ...dados }) })
}

/** novaSenha vazia mantém a senha atual. */
export function atualizarUsuario(usuario: string, dados: DadosUsuario, novaSenha: string): Promise<UsuarioResumo> {
  if (MOCK) return mock.atualizarUsuario(usuario, dados)
  return requisitar(`/api/auth/usuarios/${encodeURIComponent(usuario)}`, {
    method: 'PUT',
    body: JSON.stringify({ ...dados, novaSenha }),
  })
}

export function excluirUsuario(usuario: string): Promise<void> {
  if (MOCK) return mock.excluirUsuario(usuario)
  return requisitar(`/api/auth/usuarios/${encodeURIComponent(usuario)}`, { method: 'DELETE' })
}

export function trocarSenha(senhaAtual: string, novaSenha: string): Promise<void> {
  if (MOCK) return mock.trocarSenha()
  return requisitar('/api/auth/senha', { method: 'PATCH', body: JSON.stringify({ senhaAtual, novaSenha }) })
}

export function atualizarAvatar(avatar: string | null): Promise<void> {
  if (MOCK) return mock.atualizarAvatar(avatar)
  return requisitar('/api/auth/avatar', { method: 'PATCH', body: JSON.stringify({ avatar }) })
}

export function listarMateriais(): Promise<Material[]> {
  if (MOCK) return mock.listarMateriais()
  return requisitar('/api/materiais')
}

export function criarMaterial(material: Omit<Material, 'id'>): Promise<Material> {
  if (MOCK) return mock.criarMaterial(material)
  return requisitar('/api/materiais', { method: 'POST', body: JSON.stringify(material) })
}

export function atualizarMaterial(id: string, material: Omit<Material, 'id'>): Promise<Material> {
  if (MOCK) return mock.atualizarMaterial(id, material)
  return requisitar(`/api/materiais/${id}`, { method: 'PUT', body: JSON.stringify(material) })
}

export function excluirMaterial(id: string): Promise<void> {
  if (MOCK) return mock.excluirMaterial(id)
  return requisitar(`/api/materiais/${id}`, { method: 'DELETE' })
}

export function listarAgendamentos(): Promise<Agendamento[]> {
  if (MOCK) return mock.listarAgendamentos()
  return requisitar('/api/agendamentos')
}

export function criarAgendamento(agendamento: Omit<Agendamento, 'id'>): Promise<Agendamento> {
  if (MOCK) return mock.criarAgendamento(agendamento)
  return requisitar('/api/agendamentos', { method: 'POST', body: JSON.stringify(agendamento) })
}

export function atualizarAgendamento(id: string, agendamento: Omit<Agendamento, 'id'>): Promise<Agendamento> {
  if (MOCK) return mock.atualizarAgendamento(id, agendamento)
  return requisitar(`/api/agendamentos/${id}`, { method: 'PUT', body: JSON.stringify(agendamento) })
}

export function definirStatusAgendamento(id: string, status: Status): Promise<Agendamento> {
  if (MOCK) return mock.definirStatusAgendamento(id, status)
  return requisitar(`/api/agendamentos/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) })
}

export function excluirAgendamento(id: string): Promise<void> {
  if (MOCK) return mock.excluirAgendamento(id)
  return requisitar(`/api/agendamentos/${id}`, { method: 'DELETE' })
}

export function listarFornecedores(): Promise<Fornecedor[]> {
  if (MOCK) return mock.listarFornecedores()
  return requisitar('/api/fornecedores')
}

export function criarFornecedor(fornecedor: Omit<Fornecedor, 'id'>): Promise<Fornecedor> {
  if (MOCK) return mock.criarFornecedor(fornecedor)
  return requisitar('/api/fornecedores', { method: 'POST', body: JSON.stringify(fornecedor) })
}

export function atualizarFornecedor(id: string, fornecedor: Omit<Fornecedor, 'id'>): Promise<Fornecedor> {
  if (MOCK) return mock.atualizarFornecedor(id, fornecedor)
  return requisitar(`/api/fornecedores/${id}`, { method: 'PUT', body: JSON.stringify(fornecedor) })
}

export function excluirFornecedor(id: string): Promise<void> {
  if (MOCK) return mock.excluirFornecedor(id)
  return requisitar(`/api/fornecedores/${id}`, { method: 'DELETE' })
}

/** Formato aceito pela API para criar/atualizar um representante: fornecedores só pelo id. */
export interface RepresentanteEntrada {
  nome: string
  fornecedorIds: string[]
  email: string
  celular: string
  codigoAds: string
}

export async function listarRepresentantes(): Promise<Representante[]> {
  const lista: Representante[] = MOCK ? await mock.listarRepresentantes() : await requisitar('/api/representantes')
  return [...lista].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR', { sensitivity: 'base' }))
}

export function criarRepresentante(representante: RepresentanteEntrada): Promise<Representante> {
  if (MOCK) return mock.criarRepresentante(representante)
  return requisitar('/api/representantes', { method: 'POST', body: JSON.stringify(representante) })
}

export function atualizarRepresentante(id: string, representante: RepresentanteEntrada): Promise<Representante> {
  if (MOCK) return mock.atualizarRepresentante(id, representante)
  return requisitar(`/api/representantes/${id}`, { method: 'PUT', body: JSON.stringify(representante) })
}

export function excluirRepresentante(id: string): Promise<void> {
  if (MOCK) return mock.excluirRepresentante(id)
  return requisitar(`/api/representantes/${id}`, { method: 'DELETE' })
}

/** Formato aceito pela API para criar/atualizar uma meta: fornecedor só pelo id. */
export interface MetaEntrada {
  nome: string
  fornecedorId: string
  unidade: UnidadeMeta
  codigoAdsDivisao: string
  cnpjAdsFornecedor: string
  produtosExcluidos: string
  produtosIncluidos: string
  descricao: string
  /** Os dois null = mês inteiro. */
  diaInicio: number | null
  diaFim: number | null
}

export function listarMetas(): Promise<Meta[]> {
  if (MOCK) return mock.listarMetas()
  return requisitar('/api/metas')
}

export function criarMeta(meta: MetaEntrada): Promise<Meta> {
  if (MOCK) return mock.criarMeta(meta)
  return requisitar('/api/metas', { method: 'POST', body: JSON.stringify(meta) })
}

export function atualizarMeta(id: string, meta: MetaEntrada): Promise<Meta> {
  if (MOCK) return mock.atualizarMeta(id, meta)
  return requisitar(`/api/metas/${id}`, { method: 'PUT', body: JSON.stringify(meta) })
}

export function excluirMeta(id: string): Promise<void> {
  if (MOCK) return mock.excluirMeta(id)
  return requisitar(`/api/metas/${id}`, { method: 'DELETE' })
}

/** Oculta (ou volta a mostrar) uma meta sem excluir: o histórico dela continua salvo. */
export function ocultarMeta(id: string, oculta: boolean): Promise<Meta> {
  if (MOCK) return mock.ocultarMeta(id, oculta)
  return requisitar(`/api/metas/${id}/oculta`, { method: 'PUT', body: JSON.stringify({ oculta }) })
}

/** Grava a ordem das metas na tela (ids na ordem desejada). Devolve todas as metas já ordenadas. */
export function ordenarMetas(ids: string[]): Promise<Meta[]> {
  if (MOCK) return mock.ordenarMetas(ids)
  return requisitar('/api/metas/ordem', { method: 'PUT', body: JSON.stringify({ ids }) })
}

/**
 * Formato aceito pela API para criar/atualizar um valor de meta de representante num mês. Não tem
 * valorRealizado: ele só chega pela sincronização com a ADS.
 */
export interface MetaRepresentanteEntrada {
  representanteId: string
  metaId: string
  /** "2026-09" */
  mes: string
  valorMeta: number
}

/** Todas as atribuições, de todos os meses — as telas filtram pelo mês escolhido. */
export function listarMetasRepresentante(): Promise<MetaRepresentante[]> {
  if (MOCK) return mock.listarMetasRepresentante()
  return requisitar('/api/metas-representante')
}

export function listarTotaisVendidos(): Promise<TotalVendidoMensal[]> {
  if (MOCK) return mock.listarTotaisVendidos()
  return requisitar('/api/metas-representante/totais-vendidos')
}

/** Numa meta CLIENTES, quem o representante positivou e quanto em cada semana do mês — vem da ADS na hora. */
export function buscarPositivacaoClientes(metaRepresentanteId: string): Promise<PositivacaoClientes> {
  if (MOCK) return mock.buscarPositivacaoClientes(metaRepresentanteId)
  // Vem da ADS na hora: pode demorar de verdade, sem tempo limite.
  return requisitar(`/api/metas-representante/${encodeURIComponent(metaRepresentanteId)}/clientes`, { tempoLimiteMs: 0 })
}

/** Força agora o recálculo do realizado de um mês a partir do histórico de vendas da ADS (o mês atual também roda sozinho todo dia). */
export function sincronizarMetasRepresentante(mes: string): Promise<MetaRepresentante[]> {
  if (MOCK) return mock.sincronizarMetasRepresentante(mes)
  return requisitar(`/api/metas-representante/sincronizar?mes=${encodeURIComponent(mes)}`, { method: 'POST' })
}

/** Copia os valores de meta do mês `de` pro mês `para`, só onde o destino ainda não tem valor. Devolve as atribuições criadas. */
export function copiarMetasRepresentante(de: string, para: string, fornecedorId?: string): Promise<MetaRepresentante[]> {
  if (MOCK) return mock.copiarMetasRepresentante(de, para, fornecedorId)
  return requisitar('/api/metas-representante/copiar', {
    method: 'POST',
    body: JSON.stringify({ de, para, fornecedorId }),
  })
}

export function criarMetaRepresentante(mv: MetaRepresentanteEntrada): Promise<MetaRepresentante> {
  if (MOCK) return mock.criarMetaRepresentante(mv)
  return requisitar('/api/metas-representante', { method: 'POST', body: JSON.stringify(mv) })
}

export function atualizarMetaRepresentante(id: string, mv: MetaRepresentanteEntrada): Promise<MetaRepresentante> {
  if (MOCK) return mock.atualizarMetaRepresentante(id, mv)
  return requisitar(`/api/metas-representante/${id}`, { method: 'PUT', body: JSON.stringify(mv) })
}

export function excluirMetaRepresentante(id: string): Promise<void> {
  if (MOCK) return mock.excluirMetaRepresentante(id)
  return requisitar(`/api/metas-representante/${id}`, { method: 'DELETE' })
}

/** Filtros opcionais da busca de vendas por período — vazio é "todos". */
export interface FiltrosVendasPeriodo {
  representanteIds?: string[]
  fornecedorIds?: string[]
}

/**
 * Vendas de um período (datas AAAA-MM-DD, até um ano) direto do histórico da ADS, por representante
 * do cadastro com código ADS (ou só os escolhidos). Com fornecedores, só o que as metas deles
 * reconhecem (CNPJ ou divisões).
 */
export function buscarVendasPeriodo(inicio: string, fim: string, filtros: FiltrosVendasPeriodo = {}): Promise<VendasPeriodo> {
  if (MOCK) return mock.buscarVendasPeriodo(inicio, fim, filtros)
  const params = new URLSearchParams({ inicio, fim })
  for (const id of filtros.representanteIds ?? []) params.append('representanteId', id)
  for (const id of filtros.fornecedorIds ?? []) params.append('fornecedorId', id)
  // Busca na ADS: pode demorar de verdade, sem tempo limite.
  return requisitar(`/api/dados/vendas?${params}`, { tempoLimiteMs: 0 })
}

/** Uma linha da aba CNPJ da planilha da PremieR, como vai pra API na importação. */
export interface LinhaPlanilhaEspecialistaPet {
  /** Coluna CÓDIGO (id da ADS). A planilha de outubro/2026 em diante só traz o CNPJ — a API acha o código por ele. */
  codigoCliente?: string
  /** Coluna IDCLIENTE (CPF/CNPJ, às vezes sem os zeros à esquerda que o Excel come). */
  cnpj?: string
  nome: string
  representante: string
  classificacao: string
  metaFoco: number
  metaTotal: number
}

/**
 * A API soma as linhas de venda e devolução em ponto flutuante: quando elas se anulam sobra um resto
 * tipo -0,0000000000027 kg, que a tela mostrava como "-0,0" e "-0%". Arredonda o kg em 3 casas e o R$
 * em 2 (o que a ADS tem de verdade) e troca o -0 por 0.
 */
function limparRealizado(c: ClienteEspecialistaPet): ClienteEspecialistaPet {
  const arredondar = (n: number, casas: number) => Math.round(n * 10 ** casas) / 10 ** casas || 0
  return {
    ...c,
    realizadoFoco: arredondar(c.realizadoFoco, 3),
    realizadoTotal: arredondar(c.realizadoTotal, 3),
    realizadoFocoWild: arredondar(c.realizadoFocoWild ?? 0, 3),
    realizadoReais: arredondar(c.realizadoReais, 2),
    realizadoFocoReais: arredondar(c.realizadoFocoReais ?? 0, 2),
  }
}

/** Clientes da campanha Especialista Pet, de todos os meses — a tela filtra pelo mês escolhido. */
export async function listarEspecialistaPet(): Promise<ClienteEspecialistaPet[]> {
  if (MOCK) return mock.listarEspecialistaPet()
  return (await requisitar<ClienteEspecialistaPet[]>('/api/especialista-pet')).map(limparRealizado)
}

/** Troca os clientes e metas do mês pelos da planilha. O realizado vem zerado — chame sincronizarEspecialistaPet depois. */
export async function importarEspecialistaPet(
  mes: string,
  clientes: LinhaPlanilhaEspecialistaPet[],
): Promise<ClienteEspecialistaPet[]> {
  if (MOCK) return mock.importarEspecialistaPet(mes, clientes)
  const r = await requisitar<ClienteEspecialistaPet[]>('/api/especialista-pet/importar', {
    method: 'POST',
    body: JSON.stringify({ mes, clientes }),
  })
  return r.map(limparRealizado)
}

/** Recalcula agora o realizado do mês a partir da ADS (o mês atual também roda sozinho todo dia). */
export async function sincronizarEspecialistaPet(mes: string): Promise<ClienteEspecialistaPet[]> {
  if (MOCK) return mock.sincronizarEspecialistaPet(mes)
  const r = await requisitar<ClienteEspecialistaPet[]>(
    `/api/especialista-pet/sincronizar?mes=${encodeURIComponent(mes)}`,
    { method: 'POST' },
  )
  return r.map(limparRealizado)
}

/** Lança o kg de todos os SKUs à mão, no lugar do da ADS; null remove o ajuste. */
export async function ajustarEspecialistaPet(id: string, realizadoTotal: number | null): Promise<ClienteEspecialistaPet> {
  if (MOCK) return mock.ajustarEspecialistaPet(id, realizadoTotal)
  const r = await requisitar<ClienteEspecialistaPet>(`/api/especialista-pet/${id}/ajuste`, {
    method: 'PUT',
    body: JSON.stringify({ realizadoTotal }),
  })
  return limparRealizado(r)
}

/** Quanto (0 a 100) já foi da sincronização em andamento do mês; null se ela não está rodando. */
export async function progressoSincronizacaoEspecialistaPet(mes: string): Promise<number | null> {
  if (MOCK) return mock.progressoSincronizacaoEspecialistaPet(mes)
  const r: { percentual: number | null } = await requisitar(
    `/api/especialista-pet/sincronizar/progresso?mes=${encodeURIComponent(mes)}`,
    // Consultado durante a sincronização (servidor ocupado): sem limite nem aviso de "acordando".
    { tempoLimiteMs: 0 },
  )
  return r.percentual
}

/** Clientes da campanha Wellpet, de todos os meses — a tela filtra pelo mês escolhido. */
export function listarCampanhaWellpet(): Promise<ClienteCampanhaWellpet[]> {
  if (MOCK) return mock.listarCampanhaWellpet()
  return requisitar('/api/campanha-wellpet')
}

/**
 * Começa a montar (ou refazer) a lista do mês a partir do histórico da ADS e volta na hora: a montagem
 * leva minutos e roda no servidor. Acompanhe com progressoCampanhaWellpet até o percentual virar null;
 * sem erro, a lista está gravada com a positivação zerada — chame sincronizarCampanhaWellpet depois.
 */
export async function montarCampanhaWellpet(mes: string): Promise<void> {
  if (MOCK) return mock.montarCampanhaWellpet(mes)
  await requisitar(`/api/campanha-wellpet/montar?mes=${encodeURIComponent(mes)}`, { method: 'POST' })
}

/** Busca agora na ADS quem da lista já comprou Wellpet no mês (o mês atual também roda sozinho todo dia). */
export function sincronizarCampanhaWellpet(mes: string): Promise<ClienteCampanhaWellpet[]> {
  if (MOCK) return mock.sincronizarCampanhaWellpet(mes)
  return requisitar(`/api/campanha-wellpet/sincronizar?mes=${encodeURIComponent(mes)}`, { method: 'POST' })
}

export interface ProgressoCampanhaWellpet {
  /** 0 a 100 enquanto monta ou sincroniza; null se nada está rodando. */
  percentual: number | null
  /** Por que a última montagem do mês falhou; null se não falhou. */
  erro: string | null
}

export function progressoCampanhaWellpet(mes: string): Promise<ProgressoCampanhaWellpet> {
  if (MOCK) return mock.progressoCampanhaWellpet(mes)
  return requisitar(`/api/campanha-wellpet/progresso?mes=${encodeURIComponent(mes)}`, { tempoLimiteMs: 0 })
}

/** Clientes da campanha Organnact, de todos os meses — a tela filtra pelo mês escolhido. */
export function listarCampanhaOrgannact(): Promise<ClienteCampanhaOrgannact[]> {
  if (MOCK) return mock.listarCampanhaOrgannact()
  return requisitar('/api/campanha-organnact')
}

/**
 * Começa a montar (ou refazer) a lista do mês — a carteira dos representantes com meta Organnact — e volta
 * na hora. Acompanhe com progressoCampanhaOrgannact; sem erro, chame sincronizarCampanhaOrgannact depois.
 */
export async function montarCampanhaOrgannact(mes: string): Promise<void> {
  if (MOCK) return mock.montarCampanhaOrgannact(mes)
  await requisitar(`/api/campanha-organnact/montar?mes=${encodeURIComponent(mes)}`, { method: 'POST' })
}

/** Busca agora na ADS quem da lista já comprou Organnact no mês, e em qual semana (o mês atual também roda sozinho todo dia). */
export function sincronizarCampanhaOrgannact(mes: string): Promise<ClienteCampanhaOrgannact[]> {
  if (MOCK) return mock.sincronizarCampanhaOrgannact(mes)
  return requisitar(`/api/campanha-organnact/sincronizar?mes=${encodeURIComponent(mes)}`, { method: 'POST' })
}

export function progressoCampanhaOrgannact(mes: string): Promise<ProgressoCampanhaWellpet> {
  if (MOCK) return mock.progressoCampanhaOrgannact(mes)
  return requisitar(`/api/campanha-organnact/progresso?mes=${encodeURIComponent(mes)}`, { tempoLimiteMs: 0 })
}

/** Clientes da campanha de recuperação da linha base, de todos os meses — a tela filtra pelo mês escolhido. */
export function listarCampanhaRecuperacaoLb(): Promise<ClienteCampanhaRecuperacaoLb[]> {
  if (MOCK) return mock.listarCampanhaRecuperacaoLb()
  return requisitar('/api/campanha-recuperacao-lb')
}

/**
 * Começa a montar (ou refazer) a lista do mês — quem está há 3 meses sem comprar linha base — e volta na
 * hora. Acompanhe com progressoCampanhaRecuperacaoLb; sem erro, chame sincronizarCampanhaRecuperacaoLb depois.
 */
export async function montarCampanhaRecuperacaoLb(mes: string): Promise<void> {
  if (MOCK) return mock.montarCampanhaRecuperacaoLb(mes)
  await requisitar(`/api/campanha-recuperacao-lb/montar?mes=${encodeURIComponent(mes)}`, { method: 'POST' })
}

/** Busca agora na ADS quem da lista voltou a comprar linha base no mês (o mês atual também roda sozinho todo dia). */
export function sincronizarCampanhaRecuperacaoLb(mes: string): Promise<ClienteCampanhaRecuperacaoLb[]> {
  if (MOCK) return mock.sincronizarCampanhaRecuperacaoLb(mes)
  return requisitar(`/api/campanha-recuperacao-lb/sincronizar?mes=${encodeURIComponent(mes)}`, { method: 'POST' })
}

export function progressoCampanhaRecuperacaoLb(mes: string): Promise<ProgressoCampanhaWellpet> {
  if (MOCK) return mock.progressoCampanhaRecuperacaoLb(mes)
  return requisitar(`/api/campanha-recuperacao-lb/progresso?mes=${encodeURIComponent(mes)}`, { tempoLimiteMs: 0 })
}
