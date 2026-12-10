import { useMemo, useState } from 'react'
import { CarregandoTelaInteira } from '../../shared/components/CarregandoTelaInteira'
import { EstadoVazio } from '../../shared/components/EstadoVazio'
import { FaixaProgresso } from '../../shared/components/FaixaProgresso'
import { SeletorMes } from '../../shared/components/SeletorMes'
import { diasEntre, formatarData, hoje } from '../../shared/lib/datas'
import { mesAtual, rotuloMes, rotuloMesCurto } from '../../shared/lib/mes'
import { formatarValorMeta } from '../../shared/lib/unidadeMeta'
import type { ClienteCampanhaRecuperacaoLb } from '../../types'
import { useCampanhaRecuperacaoLb } from './useCampanhaPositivacao'

const TODOS = ''

/** Meta de recuperação: 15% dos clientes da lista de cada representante, arredondado pra cima. */
const PERCENTUAL_META = 0.15

type Situacao = 'todos' | 'faltam' | 'recuperados'

interface Resumo {
  representante: string
  clientes: number
  meta: number
  recuperados: number
  reais: number
}

function metaDe(clientes: number): number {
  return Math.ceil(clientes * PERCENTUAL_META)
}

function resumir(representante: string, clientes: ClienteCampanhaRecuperacaoLb[], meta = metaDe(clientes.length)): Resumo {
  return {
    representante,
    clientes: clientes.length,
    meta,
    recuperados: clientes.filter((c) => c.positivado).length,
    reais: clientes.reduce((s, c) => s + (c.positivado ? c.linhaBaseReais : 0), 0),
  }
}

/** Maiúsculas e sem acento, pra busca por nome não depender de como foi digitado. */
function normalizar(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase()
}

/**
 * Campanha de recuperação da linha base Ourofino (sem Wellpet): os clientes que compraram linha base e
 * estão há mais de 3 meses sem comprar, por representante, separados entre quem já voltou a comprar no
 * mês e quem ainda falta. A meta de cada representante é recuperar 15% da lista dele. A lista sai do
 * histórico da ADS (o admin monta uma vez por mês); a recuperação é sincronizada todo dia. Sem podeEditar
 * (supervisor e representante), só consulta.
 */
export function ConsultaCampanhaRecuperacaoLb({ podeEditar }: { podeEditar: boolean }) {
  const camp = useCampanhaRecuperacaoLb()
  const [mes, setMes] = useState(mesAtual)
  const [representante, setRepresentante] = useState(TODOS)
  const [situacao, setSituacao] = useState<Situacao>('todos')
  const [busca, setBusca] = useState('')

  const doMes = useMemo(() => camp.clientes.filter((c) => c.mes === mes), [camp.clientes, mes])
  const mesesComDados = useMemo(() => [...new Set(camp.clientes.map((c) => c.mes))], [camp.clientes])
  const representantes = useMemo(
    () => [...new Set(doMes.map((c) => c.representante))].sort((a, b) => a.localeCompare(b, 'pt-BR')),
    [doMes],
  )
  const porRepresentante = useMemo(
    () =>
      representantes
        .map((r) => resumir(r, doMes.filter((c) => c.representante === r)))
        .sort((a, b) => b.clientes - a.clientes),
    [representantes, doMes],
  )
  const doRepresentante = representante === TODOS ? doMes : doMes.filter((c) => c.representante === representante)
  // No total a meta é a soma das metas de cada um (cada uma arredondada pra cima), como na planilha.
  const resumo = resumir(
    representante,
    doRepresentante,
    representante === TODOS ? porRepresentante.reduce((s, r) => s + r.meta, 0) : undefined,
  )

  const termo = normalizar(busca.trim())
  const visiveis = termo
    ? doRepresentante.filter((c) => normalizar(c.nome).includes(termo) || c.codigoCliente.includes(termo) || c.cnpjCpf.includes(termo))
    : doRepresentante
  const recuperados = visiveis
    .filter((c) => c.positivado)
    .sort((a, b) => (a.primeiraCompra ?? '').localeCompare(b.primeiraCompra ?? '') || a.nome.localeCompare(b.nome, 'pt-BR'))
  // Quem mais comprava linha base vem primeiro: é o cliente que mais vale recuperar.
  const faltam = visiveis
    .filter((c) => !c.positivado)
    .sort((a, b) => b.linhaBaseAntes - a.linhaBaseAntes || a.nome.localeCompare(b.nome, 'pt-BR'))

  function montar() {
    const jaTem = doMes.length > 0
    const aviso =
      `Montar a lista de ${rotuloMes(mes)} a partir da ADS?\n\n` +
      'Entram os clientes que compraram linha base Ourofino (sem Wellpet) entre 11 e 4 meses antes e não compraram ' +
      'linha base nos últimos 3 meses. Cada um fica com o representante da última compra. A busca varre 11 meses ' +
      'de vendas e leva alguns minutos.' +
      (jaTem ? '\n\nA lista atual desse mês será substituída.' : '')
    if (!window.confirm(aviso)) return
    setRepresentante(TODOS)
    camp.montar(mes)
  }

  function mudarMes(novo: string) {
    setMes(novo)
    setRepresentante(TODOS)
  }

  const percentualMeta = resumo.meta > 0 ? (resumo.recuperados / resumo.meta) * 100 : 0
  // Quem passou da meta não cobre a falta de outro: no total soma o que falta a cada um.
  const faltamPraMeta =
    representante === TODOS
      ? porRepresentante.reduce((s, r) => s + Math.max(0, r.meta - r.recuperados), 0)
      : Math.max(0, resumo.meta - resumo.recuperados)

  return (
    <div>
      {camp.erro ? (
        <div className="banner-erro" role="alert">
          <span>{camp.erro}</span>
          <button className="btn" onClick={camp.tentarNovamente}>
            Tentar de novo
          </button>
        </div>
      ) : null}

      <div className="consulta-filtros">
        <div className="field consulta-filtro">
          <label htmlFor="lb-representante">Representante</label>
          <select id="lb-representante" value={representante} onChange={(e) => setRepresentante(e.target.value)}>
            <option value={TODOS}>Todos os representantes</option>
            {representantes.map((nome) => (
              <option key={nome} value={nome}>
                {nome}
              </option>
            ))}
          </select>
        </div>
        <SeletorMes id="lb-mes" mes={mes} mesesComDados={mesesComDados} aoMudar={mudarMes} />
        <div className="consulta-acoes">
          {podeEditar ? (
            <button className="btn" disabled={camp.ocupado !== null} onClick={montar}>
              {camp.ocupado === 'montando' ? 'Montando…' : doMes.length ? 'Refazer lista' : 'Montar lista'}
            </button>
          ) : null}
          <button className="btn" disabled={camp.ocupado !== null || !doMes.length} onClick={() => camp.sincronizar(mes)}>
            {camp.ocupado === 'sincronizando' ? 'Sincronizando…' : 'Sincronizar com a ADS'}
          </button>
        </div>
      </div>

      {camp.carregando && !camp.clientes.length ? (
        <EstadoVazio titulo="Carregando…" texto="Buscando os dados salvos no servidor." />
      ) : !doMes.length ? (
        podeEditar ? (
          <EstadoVazio
            titulo={`Nenhuma lista em ${rotuloMesCurto(mes)}`}
            texto="Monte a lista a partir da ADS: os clientes há mais de 3 meses sem comprar linha base Ourofino. Depois, quem voltar a comprar no mês aparece como recuperado."
          >
            <button className="btn btn-primary" disabled={camp.ocupado !== null} onClick={montar}>
              Montar lista
            </button>
          </EstadoVazio>
        ) : (
          <EstadoVazio titulo={`Nenhum cliente em ${rotuloMesCurto(mes)}`} texto="Ainda não há lista da campanha nesse mês pra você." />
        )
      ) : (
        <>
          <div className="stats meta-kpis meta-kpis-largo">
            <div className="stat">
              <span className="label">Clientes na lista</span>
              <span className="value">{resumo.clientes}</span>
            </div>
            <div className="stat">
              <span className="label">Meta (15%)</span>
              <span className="value">{resumo.meta}</span>
            </div>
            <div className="stat">
              <span className="label">Recuperados</span>
              <span className="value">
                {resumo.recuperados}
                <span className="wp-pct"> {percentualMeta.toLocaleString('pt-BR', { maximumFractionDigits: 0 })}% da meta</span>
              </span>
            </div>
            <div className="stat">
              <span className="label">Faltam pra meta</span>
              <span className="value">{faltamPraMeta}</span>
            </div>
            <div className="stat">
              <span className="label">Linha base vendida</span>
              <span className="value">{formatarValorMeta(resumo.reais, 'REAL')}</span>
            </div>
          </div>

          {representante === TODOS ? (
            <div className="meta-card">
              <div className="meta-card-head">
                <h3>Por representante</h3>
                <span className="meta-badge">{rotuloMesCurto(mes)}</span>
              </div>
              <div className="table-scroll">
                <div className="table-wrap">
                  <table className="tabela-wellpet">
                    <thead>
                      <tr>
                        <th>Representante</th>
                        <th className="num">Na lista</th>
                        <th className="num">Meta</th>
                        <th className="num">Recuperados</th>
                        <th className="num">Faltam</th>
                        <th>Atingido</th>
                      </tr>
                    </thead>
                    <tbody>
                      {porRepresentante.map((r) => (
                        <tr key={r.representante}>
                          <td className="cell-material">
                            <button className="wp-link" onClick={() => setRepresentante(r.representante)}>
                              {r.representante}
                            </button>
                          </td>
                          <td className="num">{r.clientes}</td>
                          <td className="num">{r.meta}</td>
                          <td className="num">{r.recuperados}</td>
                          <td className="num">{Math.max(0, r.meta - r.recuperados)}</td>
                          <td>
                            <div className="meta-progress-cell">
                              <FaixaProgresso percentual={r.meta > 0 ? (r.recuperados / r.meta) * 100 : 0} />
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          ) : null}

          <div className="consulta-filtros wp-filtros-lista">
            <div className="field consulta-filtro">
              <label htmlFor="lb-busca">Buscar cliente</label>
              <input
                id="lb-busca"
                type="search"
                placeholder="Nome, código ou CPF/CNPJ"
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
              />
            </div>
            <div className="field consulta-filtro consulta-filtro-mes">
              <label htmlFor="lb-situacao">Situação</label>
              <select id="lb-situacao" value={situacao} onChange={(e) => setSituacao(e.target.value as Situacao)}>
                <option value="todos">Todos</option>
                <option value="faltam">Ainda faltam</option>
                <option value="recuperados">Recuperados</option>
              </select>
            </div>
          </div>

          {situacao !== 'faltam' ? (
            <div className="meta-card">
              <div className="meta-card-head">
                <h3>
                  <span className="chip wp-positivou">Recuperados</span>
                  {representante === TODOS ? '' : ` ${representante}`}
                </h3>
                <span className="meta-badge">{recuperados.length}</span>
              </div>
              {recuperados.length ? (
                <div className="table-scroll">
                  <div className="table-wrap">
                    <table className="tabela-wellpet">
                      <thead>
                        <tr>
                          <th>Cliente</th>
                          <th>1ª compra</th>
                          <th className="num">Linha base (R$)</th>
                        </tr>
                      </thead>
                      <tbody>
                        {recuperados.map((c) => (
                          <tr key={c.id}>
                            <Cliente cliente={c} mostrarRepresentante={representante === TODOS} />
                            <td className="date">{c.primeiraCompra ? formatarData(c.primeiraCompra) : '—'}</td>
                            <td className="num">{formatarValorMeta(c.linhaBaseReais, 'REAL')}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ) : (
                <p className="wp-vazio">Ninguém {termo ? 'com essa busca ' : ''}voltou a comprar linha base ainda em {rotuloMesCurto(mes)}.</p>
              )}
            </div>
          ) : null}

          {situacao !== 'recuperados' ? (
            <div className="meta-card">
              <div className="meta-card-head">
                <h3>
                  <span className="chip wp-falta">Ainda faltam</span>
                  {representante === TODOS ? '' : ` ${representante}`}
                </h3>
                <span className="meta-badge">{faltam.length}</span>
              </div>
              {faltam.length ? (
                <div className="table-scroll">
                  <div className="table-wrap">
                    <table className="tabela-wellpet">
                      <thead>
                        <tr>
                          <th>Cliente</th>
                          <th>CPF/CNPJ</th>
                          <th>Última compra LB</th>
                          <th className="num">Dias sem compra</th>
                          <th className="num">LB comprado antes (R$)</th>
                        </tr>
                      </thead>
                      <tbody>
                        {faltam.map((c) => (
                          <tr key={c.id}>
                            <Cliente cliente={c} mostrarRepresentante={representante === TODOS} />
                            <td className="date">{documento(c.cnpjCpf)}</td>
                            <td className="date">{c.ultimaCompra ? formatarData(c.ultimaCompra) : '—'}</td>
                            <td className="num">{c.ultimaCompra ? diasEntre(c.ultimaCompra, hoje()) : '—'}</td>
                            <td className="num">{formatarValorMeta(c.linhaBaseAntes, 'REAL')}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ) : (
                <p className="wp-vazio">{termo ? 'Ninguém com essa busca.' : 'Todos os clientes da lista já voltaram a comprar.'}</p>
              )}
            </div>
          ) : null}
        </>
      )}

      {camp.ocupado === 'montando' ? (
        <CarregandoTelaInteira texto="Montando a lista: buscando 11 meses de vendas na ADS…" progresso={camp.progresso} />
      ) : camp.ocupado === 'sincronizando' ? (
        <CarregandoTelaInteira texto="Buscando as compras de linha base do mês na ADS…" progresso={camp.progresso} />
      ) : null}
    </div>
  )
}

function Cliente({ cliente: c, mostrarRepresentante }: { cliente: ClienteCampanhaRecuperacaoLb; mostrarRepresentante: boolean }) {
  return (
    <td className="cell-material">
      {c.nome}
      <span className="meta-em-reais">
        {c.codigoCliente}
        {c.segmento ? ` · ${c.segmento.toLowerCase()}` : ''}
        {mostrarRepresentante ? ` · ${c.representante}` : ''}
      </span>
    </td>
  )
}

/** "06423246114" -> "064.232.461-14"; CNPJ com a máscara dele; outro formato fica como veio. */
function documento(s: string): string {
  if (/^\d{11}$/.test(s)) return s.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4')
  if (/^\d{14}$/.test(s)) return s.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, '$1.$2.$3/$4-$5')
  return s || '—'
}
