import { ConsultaCampanhaOrgannact } from './ConsultaCampanhaOrgannact'
import { ConsultaCampanhaRecuperacaoLb } from './ConsultaCampanhaRecuperacaoLb'
import { ConsultaCampanhaWellpet } from './ConsultaCampanhaWellpet'
import { ConsultaEspecialistaPet } from './ConsultaEspecialistaPet'
import { SUBABAS_CAMPANHAS, type SubabaCampanhas } from '../../app/navegacao'

interface Props {
  subaba: SubabaCampanhas
  aoMudarSubaba: (subaba: SubabaCampanhas) => void
  /** Só o admin importa, monta lista e ajusta; sincronizar com a ADS qualquer um que veja a tela pode. */
  isAdmin: boolean
}

/** Campanhas comerciais. A navegação entre as subabas fica no menu lateral; as abas daqui só aparecem no celular. */
export function PainelCampanhas({ subaba, aoMudarSubaba, isAdmin }: Props) {
  return (
    <section className="view" role="tabpanel">
      <div className="view-head">
        <div>
          <h2>{SUBABAS_CAMPANHAS.find((s) => s.valor === subaba)?.rotulo ?? 'Campanhas'}</h2>
        </div>
      </div>

      <nav className="tabs tabs-so-celular" role="tablist">
        {SUBABAS_CAMPANHAS.map((s) => (
          <button key={s.valor} role="tab" aria-selected={subaba === s.valor} onClick={() => aoMudarSubaba(s.valor)}>
            {s.rotulo}
          </button>
        ))}
      </nav>

      {subaba === 'especialistaPet' ? <ConsultaEspecialistaPet podeEditar={isAdmin} /> : null}
      {subaba === 'wellpet' ? <ConsultaCampanhaWellpet podeEditar={isAdmin} /> : null}
      {subaba === 'organnact' ? <ConsultaCampanhaOrgannact podeEditar={isAdmin} /> : null}
      {subaba === 'recuperacaoLb' ? <ConsultaCampanhaRecuperacaoLb podeEditar={isAdmin} /> : null}
    </section>
  )
}
