# Design — identidade da SulBiologic

O hub segue a apresentação da marca (dez/2026, `G:\Meu Drive\SulBiologic\Outros\Sulbiologic — Apresentação da Marca.pdf`): Azul Sul e branco na base, grafite no texto, verde e âmbar só no detalhe; Bricolage Grotesque nos títulos e no logo, Inter no texto. A estrutura continua a de antes (cartões de borda fina, cantos de 10px, divisões por linha de 1px). Todos os tokens ficam em `src/index.css` (`:root`, com tema escuro em `prefers-color-scheme` e `data-theme`).

## Cor

| Token | Claro | Escuro | Uso |
| --- | --- | --- | --- |
| `--marca` / `--accent` | `#0E3A73` (Azul Sul) | `#6FA6EA` | botão principal, links, foco, faixa de progresso |
| `--rail` | `#0E3A73` | `#0B2246` | menu lateral (e barra de baixo no celular) em chapa azul, itens em branco; também o fundo do login |
| `--accent-soft` | `#E6EDF6` | `#14294A` | fundos suaves (ícones do Início, aviso do login) |
| `--ground` / `--surface` / `--surface-2` | `#FFF` / `#FFF` / `#F3F5F9` | `#0A1220` / `#111B2C` / `#1A2638` | fundo, cartões/tabelas, trilhos e hovers |
| `--ink` / `--ink-2` / `--ink-3` | `#0F1B2D` (Grafite) / `#4A5568` / `#6B7588` | `#EEF2F8` / `#A7B1C2` / `#8591A6` | texto |
| `--verde` | `#1FBF7A` (Verde Broto) | | selos: meta batida na faixa de progresso |
| `--ambar` | `#FFB547` (Âmbar Pet) | | reservado para preço/oferta/compra, como manda a marca |
| `--st-*` | retirado, devolvido, atrasado, agendado | | só para estado (o verde de texto é `#0F7A4C`, mais escuro que o Broto, pra ler no branco) |

Proporção da marca: azul 50% · branco 32% · grafite 8% · verde 6% · âmbar 4%. Sem degradê, sem vidro.

## Tipo

Bricolage Grotesque variável (`@fontsource-variable/bricolage-grotesque`) em títulos (peso 700) e no logo (800). Inter variável (`@fontsource-variable/inter`) no texto, tabelas e números, inclusive os números grandes dos indicadores. Números sempre `tabular-nums`.

## Forma

`--radius` 10px, `--radius-lg` 14px, chips e etiquetas em pílula. Cartões com borda de 1px em `--line` e sem sombra; sombra só no que flutua (`--shadow-flutuante`).

## Logo

`Logo` (`src/shared/components/Logo.tsx`): "SulBiologic" em Bricolage 800 com espaçamento fechado e "DISTRIBUIDORA" espaçado embaixo, como na apresentação. Branco sobre a chapa azul do menu (versão "principal"), Azul Sul sobre o cartão branco do login (versão "fundo branco"). A versão reduzida "Sb" num quadrado Azul Sul (letras em contorno, geradas da Bricolage) é o ícone da aba (`public/icone.svg`) e do app instalado (`public/icone-*.png`, `apple-touch-icon.png`). O logo oficial em imagem (`src/assets/logo-sulbiologic.png`) fica só no PDF das metas.

## Tema

Claro, escuro ou do sistema, escolhido no menu da conta (`SeletorTema`). A escolha fica no `localStorage` (`sulbiologic-hub:tema`) e liga `data-theme` no `<html>` (`src/shared/tema.ts`); um script curto no `index.html` aplica antes de desenhar pra não piscar.

## A faixa de progresso

`FaixaProgresso` (`src/shared/components/FaixaProgresso.tsx`): barra de 20px, cantos de 6px, com o percentual escrito dentro. O texto aparece duas vezes (tinta por baixo, branco recortado pelo preenchimento) usando `100cqw`, então lê bem cheio ou vazio. Verde Broto quando a meta é batida. Use sempre esse componente para progresso de meta.

## Celular (≤760px): cara de app

A mesma identidade, com a forma de app. O computador não muda.

- **Barra de baixo** em Azul Sul (`--rail`), com no máximo 4 seções + "Mais"/conta (`MAX_NA_BARRA` em `MenuLateral.tsx`). Na seção atual, o ícone fica dentro de uma pílula branca translúcida (`--rail-ativo`). O que não cabe (Dados, Cadastros) vai para a folha do "Mais", junto com Minha conta, Usuários e Sair.
- **Folhas** (o "Mais" e os diálogos) sobem de baixo, com cantos de 20px, alça e véu escuro por trás.
- **Barra do topo** (`BarraTopo.tsx`): fica transparente enquanto o título grande está à vista. Quando ele sai rolando, ela vira chapa `--ground`, com o título pequeno e uma linha embaixo. Trocar de seção volta a tela ao topo.
- **Abas da seção** viram chips que rolam de lado e ficam presos sob a barra do topo. A aba atual fica em `--accent-soft` com o texto azul.
- **Cantos**: `--radius-lg` sobe para 16px no celular.
- **Filtros** ficam dois por linha. Nos cartões de meta, os números de meta, realizado e falta ficam numa linha só.
- **Toque**: sem o flash do navegador, o que se aperta afunda um pouco e cada seção entra subindo de leve. Tudo isso respeita `prefers-reduced-motion`.
- **Instalável (PWA)**: `public/manifest.webmanifest` e os ícones `public/icone-*.png` / `apple-touch-icon.png`, com o "Sb" branco no Azul Sul. Instalado, o hub abre em tela cheia. Não tem service worker (sem cache offline).
