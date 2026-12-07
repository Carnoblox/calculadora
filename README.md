# Calc Black

Calculadora escura, rápida e feita para o celular. Roda no navegador, sem anúncios, sem cadastro e sem dependências.

- Página: https://carnoblox.github.io/calculadora/
- Calculadora: https://carnoblox.github.io/calculadora/calc.html

## Estrutura

| Arquivo | Para que serve |
| --- | --- |
| `index.html` | Página de apresentação da Calc Black |
| `calc.html` | A calculadora em si |
| `style.css` | Estilo e layout do app |
| `estados.css` | Estados visuais (foco, esconder) |
| `script.js` | Toda a lógica: visor, cursor, parênteses, histórico |
| `icon.svg`, `icon-180.png`, `icon-512.png` | Ícones |
| `site.webmanifest` | Instalação na tela inicial |

## Rodar local

```bash
python3 -m http.server 8099
```

Depois abra `http://localhost:8099/`.

## Detalhes de comportamento

- Limite de 15 dígitos por número e 24 caracteres por linha no visor.
- Tocar no visor move o cursor para o ponto tocado.
- O par de parênteses colado no cursor acende em verde.
- Histórico fica no `localStorage` do aparelho, com as 60 últimas contas.
