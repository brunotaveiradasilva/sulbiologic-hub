// Logotipo da marca: só o nome, "SulBiologic" em Bricolage Grotesque extra-bold, com "DISTRIBUIDORA"
// espaçado embaixo. A cor vem do fundo (Azul Sul no branco, branco na chapa azul do menu).
// A versão reduzida ("Sb" no quadrado azul) fica na aba do navegador e no ícone do app (public/icone.svg).

interface LogoProps {
  /** Tamanho da letra do nome, em pixels. */
  size?: number
}

export function Logo({ size = 22 }: LogoProps) {
  return (
    <span className="logo">
      <span className="logo-nome" style={{ fontSize: size }} aria-hidden="true">
        SulBiologic
      </span>
      <span className="logo-sub" style={{ fontSize: Math.max(7, Math.round(size * 0.3)) }} aria-hidden="true">
        DISTRIBUIDORA
      </span>
      <span className="sr-only">SulBiologic Hub</span>
    </span>
  )
}
