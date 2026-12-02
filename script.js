// @ts-nocheck
// Este arquivo é JavaScript puro, rodando no navegador.
// O @ts-nocheck acima só evita que editores com checagem de TypeScript
// reclamem de "implicit any" em parâmetros sem tipo. Não muda nada no app.

const outputEl = document.getElementById("output");
const resultEl = document.getElementById("result");
const historyEl = document.getElementById("history");
const historyList = document.getElementById("historyList");
const separatorEl = document.getElementById("separator");
const keysEl = document.getElementById("keys");
const equalEl = document.getElementById("equal");

let expr = "";              // ASCII
let lastResult = "";        // resultado final
let justEvaluated = false;  // próximo número começa do zero
let cursor = 0;             // posição do cursor dentro da expressão (0..expr.length)

/* ---------- formatação ---------- */

function formatarSimbolo(c) {
  if (c === "*") return "×";
  if (c === "/") return "÷";
  if (c === "-") return "−";
  return c;
}

/* 1234.5 -> 1.234,5   |   9.96887401e+182 -> 9,96887401E+182 */
function formatarNumero(txt) {
  let s = String(txt);
  let sinal = "";
  if (s[0] === "-") {
    sinal = "−";
    s = s.slice(1);
  }

  let expoente = "";
  const comExp = s.match(/^([0-9.]+)(e[+-]?\d+)$/i);
  if (comExp) {
    s = comExp[1];
    expoente = "E" + comExp[2].slice(1);
  }

  let partes = s.split(".");
  let inteiro = partes[0] || "0";
  const decimal = partes[1];

  inteiro = inteiro.replace(/\B(?=(\d{3})+(?!\d))/g, ".");

  let saida = sinal + inteiro;
  if (decimal !== undefined && decimal !== "") saida += "," + decimal;
  else if (decimal === "") saida += ",";

  return saida + expoente;
}

/* expressão ASCII -> texto bonito */
function textoBonito(texto) {
  return String(texto)
    .split(/([+\-*/()%])/)
    .map((parte) => {
      if (parte === "") return "";
      if ("+-*/()%".includes(parte)) return formatarSimbolo(parte);
      return formatarNumero(parte);
    })
    .join("");
}

function numeroBonito(n) {
  if (!isFinite(n)) return "Erro";
  const limpo = parseFloat(n.toPrecision(12));
  return formatarNumero(String(limpo));
}

/* ---------- visor ---------- */

const MAX_DIGITOS = 15;        // limite de dígitos por número
const MAX_UNIDADES_LINHA = 24; // dígitos + símbolos por linha (o ponto de milhar não conta)

/* lista de caracteres exibidos, com separador de milhar */
function montarItens() {
  const itens = [];
  let i = 0;

  while (i < expr.length) {
    const c = expr[i];

    if (/[0-9]/.test(c) || (c === "." && /[0-9]/.test(expr[i + 1] || ""))) {
      let j = i;
      while (j < expr.length && (/[0-9]/.test(expr[j]) || expr[j] === ".")) j++;

      const partes = expr.slice(i, j).split(".");
      const inteiro = partes[0];
      const decimal = partes[1];

      for (let k = 0; k < inteiro.length; k++) {
        const faltam = inteiro.length - k;
        if (k > 0 && faltam % 3 === 0) itens.push({ chr: ".", i: i + k, sep: true });
        itens.push({ chr: inteiro[k], i: i + k, tipo: "num" });
      }

      if (decimal !== undefined) {
        itens.push({ chr: ",", i: i + inteiro.length, tipo: "num" });
        for (let k = 0; k < decimal.length; k++) {
          itens.push({ chr: decimal[k], i: i + inteiro.length + 1 + k, tipo: "num" });
        }
      }

      i = j;
      continue;
    }

    if ("+-*/%".includes(c)) itens.push({ chr: c, i, tipo: "op" });
    else if (c === "(" || c === ")") itens.push({ chr: c, i, tipo: "paren" });
    else itens.push({ chr: c, i, tipo: "num" });

    i++;
  }

  return itens;
}

/* agrupa de forma que o símbolo fique sempre junto do número seguinte */
function agrupar(itens) {
  const grupos = [];
  let atual = null;

  const abreGrupo = (item) =>
    item.tipo === "op" || (item.tipo === "paren" && item.chr === "(");

  for (const item of itens) {
    if (!atual || (abreGrupo(item) && atual.temConteudo)) {
      atual = { itens: [], unidades: 0, temConteudo: false };
      grupos.push(atual);
    }

    atual.itens.push(item);
    if (!item.sep) atual.unidades++;
    if (item.tipo === "num" || item.chr === ")" || item.chr === "%") atual.temConteudo = true;
  }

  return grupos;
}

/* distribui os grupos nas linhas, respeitando o limite de unidades */
function montarLinhas(grupos) {
  const linhas = [];
  let atual = [];
  let unidades = 0;

  for (const grupo of grupos) {
    if (atual.length && unidades + grupo.unidades > MAX_UNIDADES_LINHA) {
      linhas.push(atual);
      atual = [];
      unidades = 0;
    }
    atual.push(grupo);
    unidades += grupo.unidades;
  }

  if (atual.length) linhas.push(atual);
  return linhas;
}

function acharFechamento(abre) {
  let nivel = 0;
  for (let i = abre + 1; i < expr.length; i++) {
    if (expr[i] === "(") nivel++;
    else if (expr[i] === ")") {
      if (nivel === 0) return i;
      nivel--;
    }
  }
  return -1;
}

function acharAbertura(fecha) {
  let nivel = 0;
  for (let i = fecha - 1; i >= 0; i--) {
    if (expr[i] === ")") nivel++;
    else if (expr[i] === "(") {
      if (nivel === 0) return i;
      nivel--;
    }
  }
  return -1;
}

/* Fica verde o CONTEÚDO coberto pelo parêntese colado no cursor.
   Só vale quando o caractere logo antes do cursor é "(" ou ")".
    1×(20)|            -> 20
    1×(|20)            -> 20
    1×(2×(30)|×4)      -> 30
    1×(|2×(30)×4)      -> 2×(30)×4
    qualquer outra posição -> nada */
function faixaVerde() {
  const anterior = cursor > 0 ? expr[cursor - 1] : "";
  if (anterior !== "(" && anterior !== ")") return null;

  if (anterior === "(") {
    const abre = cursor - 1;
    const fecha = acharFechamento(abre);
    const fim = fecha === -1 ? expr.length - 1 : fecha - 1;
    if (fim < abre + 1) return null;
    return { ini: abre + 1, fim: fim };
  }

  const fecha = cursor - 1;
  const abre = acharAbertura(fecha);
  if (abre === -1) return null;
  if (fecha - 1 < abre + 1) return null;
  return { ini: abre + 1, fim: fecha - 1 };
}

function classeDoItem(item, faixa) {
  let classe = "ch ";
  if (item.tipo === "op") classe += "simbolo";
  else if (item.tipo === "paren") classe += "paren";
  else classe += "numero";
  if (item.sep) classe += " sep";
  if (faixa && !item.sep && item.i >= faixa.ini && item.i <= faixa.fim) classe += " par-ativa";
  return classe;
}

function updateVisor(semPreview) {
  const itens = montarItens();
  const faixa = faixaVerde();
  const linhas = montarLinhas(agrupar(itens));

  let cursorEmitido = false;
  const partes = [];

  if (itens.length === 0) {
    partes.push('<div class="linha"><span class="numero">0</span><span class="cursor"></span></div>');
    cursorEmitido = true;
  } else {
    for (const linha of linhas) {
      let htmlLinha = '<div class="linha">';

      for (const grupo of linha) {
        htmlLinha += '<span class="grupo">';

        for (const item of grupo.itens) {
          if (!cursorEmitido && item.i >= cursor) {
            htmlLinha += '<span class="cursor"></span>';
            cursorEmitido = true;
          }

          let conteudo = item.chr;
          if (item.tipo === "op") conteudo = formatarSimbolo(item.chr);

          htmlLinha +=
            '<span class="' + classeDoItem(item, faixa) + '" data-i="' + item.i + '">' + conteudo + "</span>";
        }

        htmlLinha += "</span>";
      }

      htmlLinha += "</div>";
      partes.push(htmlLinha);
    }
  }

  let html = partes.join("");
  if (!cursorEmitido) {
    html = html.replace(/(<\/div>)$/, '<span class="cursor"></span>$1');
  }

  outputEl.innerHTML = html;
  outputEl.classList.toggle("final", justEvaluated);

  if (semPreview) {
    resultEl.textContent = "";
  } else {
    atualizarPreview();
  }

  ajustarFonte();
}

/* diminui a fonte só o necessário para a linha mais larga caber.
   Mede só os caracteres, para o cursor (que não ocupa espaço) não interferir. */
function ajustarFonte() {
  outputEl.style.fontSize = "";

  if (typeof window === "undefined" || !window.getComputedStyle) return;

  const linhas = outputEl.querySelectorAll(".linha");
  if (!linhas.length) return;

  let maior = 0;
  linhas.forEach((linha) => {
    const chars = linha.querySelectorAll(".ch");
    if (!chars.length) return;
    const inicio = chars[0].getBoundingClientRect().left;
    const fim = chars[chars.length - 1].getBoundingClientRect().right;
    const largura = fim - inicio;
    if (largura > maior) maior = largura;
  });

  const disponivel = outputEl.clientWidth;
  if (!maior || disponivel <= 0 || maior <= disponivel) return;

  const base = parseFloat(window.getComputedStyle(outputEl).fontSize);
  const novo = Math.max(13, Math.floor((base * disponivel) / maior) - 1);
  outputEl.style.fontSize = novo + "px";
}

/* toque no visor posiciona o cursor */
function posicionarCursor(evento) {
  const alvo = evento.target.closest ? evento.target.closest(".ch") : null;

  if (!alvo) {
    cursor = expr.length;
    updateVisor();
    return;
  }

  const i = Number(alvo.dataset.i);

  if (alvo.classList.contains("sep")) {
    cursor = i;
  } else {
    const caixa = alvo.getBoundingClientRect();
    cursor = evento.clientX - caixa.left < caixa.width / 2 ? i : i + 1;
  }

  if (cursor < 0) cursor = 0;
  if (cursor > expr.length) cursor = expr.length;

  justEvaluated = false;
  updateVisor();
}

/* mostra o resultado embaixo enquanto digita */
function atualizarPreview() {
  let parcial = expr;

  while (parcial !== "" && "+-*/".includes(parcial[parcial.length - 1])) {
    parcial = parcial.slice(0, -1);
  }

  if (parcial === "") {
    resultEl.textContent = "";
    return;
  }

  // número puro não precisa de preview
  if (/^-?\d+\.?\d*%?$/.test(parcial) && !parcial.includes("%")) {
    resultEl.textContent = "";
    return;
  }

  let abertos = contarParenteses(parcial);
  while (abertos > 0) {
    parcial += ")";
    abertos--;
  }

  try {
    const res = avaliar(parcial);
    if (!isFinite(res)) {
      resultEl.textContent = "";
      return;
    }
    resultEl.textContent = numeroBonito(res);
  } catch (erro) {
    resultEl.textContent = "";
  }
}

/* ---------- leitura da expressão ---------- */

const isOp = (c) => "+-*/".includes(c);
function contarParenteses(texto) {
  const alvo = texto === undefined ? expr : texto;
  let abertos = 0;
  for (const c of alvo) {
    if (c === "(") abertos++;
    if (c === ")") abertos--;
  }
  return abertos;
}

/* ---------- edição na posição do cursor ---------- */

function inserir(texto) {
  expr = expr.slice(0, cursor) + texto + expr.slice(cursor);
  cursor += texto.length;
}

/* começo e fim do número que está em volta do cursor */
function numeroNoCursor() {
  let ini = cursor;
  let fim = cursor;
  while (ini > 0 && /[0-9.]/.test(expr[ini - 1])) ini--;
  while (fim < expr.length && /[0-9.]/.test(expr[fim])) fim++;
  return { ini: ini, fim: fim, texto: expr.slice(ini, fim) };
}

function n(digito) {
  if (justEvaluated) {
    expr = "";
    cursor = 0;
    justEvaluated = false;
  }

  const numero = numeroNoCursor();
  const digitos = (numero.texto.match(/[0-9]/g) || []).length;
  if (digitos >= MAX_DIGITOS) return;

  const antes = expr.slice(0, cursor);
  const depois = expr.slice(cursor);
  const anterior = antes.slice(-1);
  const seguinte = depois[0] || "";

  if (anterior === ")" || anterior === "%") {
    // número novo depois de ")" precisa de ×
    expr = antes + "*" + digito + depois;
    cursor = antes.length + 2;
  } else if (
    anterior === "0" &&
    !/[0-9.]/.test(seguinte) &&
    (antes.length === 1 || isOp(antes[antes.length - 2]) || antes[antes.length - 2] === "(")
  ) {
    // zero sozinho é substituído pelo dígito
    expr = antes.slice(0, -1) + digito + depois;
    cursor = antes.length;
  } else {
    expr = antes + digito + depois;
    cursor = antes.length + 1;
  }

  updateVisor();
}

function comma() {
  if (justEvaluated) {
    expr = "";
    cursor = 0;
    justEvaluated = false;
  }

  const numero = numeroNoCursor();
  if (numero.texto.includes(".")) return;

  if (numero.texto === "") {
    inserir("0.");
  } else {
    inserir(".");
  }
  updateVisor();
}

/* ---------- operadores ---------- */

function inserirOperador(op) {
  justEvaluated = false;

  if (expr === "") {
    if (op === "-") {
      expr = "-";
      cursor = 1;
    }
    updateVisor();
    return;
  }

  const antes = expr.slice(0, cursor);
  const depois = expr.slice(cursor);
  const anterior = antes.slice(-1);

  if (anterior === "(") {
    if (op === "-") {
      expr = antes + "-" + depois;
      cursor = antes.length + 1;
    }
    updateVisor();
    return;
  }

  if (anterior === "") {
    expr = op + expr;
    cursor = 1;
    updateVisor();
    return;
  }

  if (anterior === ".") {
    expr = antes.slice(0, -1) + depois;
    cursor = antes.length - 1;
    inserirOperador(op);
    return;
  }

  if (isOp(anterior)) {
    const penultimo = antes[antes.length - 2];
    if (anterior === "-" && (penultimo === undefined || isOp(penultimo) || penultimo === "(")) {
      expr = antes + op + depois;
      cursor = antes.length + 1;
    } else {
      expr = antes.slice(0, -1) + op + depois;
      cursor = antes.length;
    }
  } else {
    expr = antes + op + depois;
    cursor = antes.length + 1;
  }

  updateVisor();
}

const plus = () => inserirOperador("+");
const sub = () => inserirOperador("-");
const multi = () => inserirOperador("*");
const division = () => inserirOperador("/");

/* ---------- parênteses ---------- */

function paren() {
  justEvaluated = false;

  const antes = expr.slice(0, cursor);
  const anterior = antes.slice(-1);

  let abertos = 0;
  for (const c of antes) {
    if (c === "(") abertos++;
    if (c === ")") abertos--;
  }

  if (anterior === "" || isOp(anterior) || anterior === "(") {
    inserir("(");
  } else if (anterior === ")" || anterior === "%" || /[0-9]/.test(anterior)) {
    if (abertos > 0) inserir(")");
    else inserir("*(");
  } else if (anterior === ".") {
    inserir("0)");
  }

  updateVisor();
}

/* ---------- porcentagem ---------- */

function percent() {
  justEvaluated = false;
  const anterior = expr.slice(0, cursor).slice(-1);
  if (/[0-9]/.test(anterior) || anterior === ")" || anterior === "%") {
    inserir("%");
    updateVisor();
  }
}

/* ---------- +/− ---------- */

function posNeg() {
  justEvaluated = false;

  const numero = numeroNoCursor();
  let ini = numero.ini;
  let fim = numero.fim;

  if (ini === fim) {
    // não tem número em volta: começa um negativo
    const anterior = expr.slice(0, cursor).slice(-1);
    if (expr === "" || isOp(anterior) || anterior === "(") inserir("-");
    updateVisor();
    return;
  }

  const antes = ini > 0 ? expr[ini - 1] : "";
  const antes2 = ini > 1 ? expr[ini - 2] : "";

  if (antes === "-" && (ini - 1 === 0 || isOp(antes2) || antes2 === "(")) {
    expr = expr.slice(0, ini - 1) + expr.slice(ini);
    cursor = Math.max(0, cursor - 1);
  } else {
    expr = expr.slice(0, ini) + "-" + expr.slice(ini);
    cursor++;
  }

  updateVisor();
}

/* ---------- apagar / limpar ---------- */

function del() {
  justEvaluated = false;
  if (cursor === 0) return;
  expr = expr.slice(0, cursor - 1) + expr.slice(cursor);
  cursor--;
  updateVisor();
}

function clearAll() {
  expr = "";
  lastResult = "";
  justEvaluated = false;
  cursor = 0;
  updateVisor();
}

/* ====== Avaliação sem eval(): parser recursivo ====== */

function tokenize(texto) {
  const tokens = [];
  let i = 0;

  while (i < texto.length) {
    const c = texto[i];

    if (/\d/.test(c) || (c === "." && /\d/.test(texto[i + 1] || ""))) {
      let j = i;
      while (j < texto.length && (/\d/.test(texto[j]) || texto[j] === ".")) j++;
      tokens.push({ tipo: "num", valor: parseFloat(texto.slice(i, j)) });
      i = j;
      continue;
    }

    if ("+-*/()%".includes(c)) {
      tokens.push({ tipo: c });
      i++;
      continue;
    }

    throw new Error("Caractere inválido: " + c);
  }

  return tokens;
}

function avaliar(texto) {
  const tokens = tokenize(texto);
  let pos = 0;

  const ver = () => tokens[pos];
  const consumir = () => tokens[pos++];

  function expressao() {
    let esquerda = termo();

    while (ver() && (ver().tipo === "+" || ver().tipo === "-")) {
      const op = consumir().tipo;

      if (ver() && ver().tipo === "num" && tokens[pos + 1] && tokens[pos + 1].tipo === "%") {
        const valor = consumir().valor;
        pos++;
        const delta = (esquerda * valor) / 100;
        esquerda = op === "+" ? esquerda + delta : esquerda - delta;
        continue;
      }

      const direita = termo();
      esquerda = op === "+" ? esquerda + direita : esquerda - direita;
    }

    return esquerda;
  }

  function termo() {
    let esquerda = fator();

    while (ver() && (ver().tipo === "*" || ver().tipo === "/")) {
      const op = consumir().tipo;
      const direita = fator();
      if (op === "/" && direita === 0) throw new Error("Divisão por zero");
      esquerda = op === "*" ? esquerda * direita : esquerda / direita;
    }

    return esquerda;
  }

  function fator() {
    let sinal = 1;

    while (ver() && (ver().tipo === "-" || ver().tipo === "+")) {
      if (consumir().tipo === "-") sinal *= -1;
    }

    let valor;

    if (!ver()) throw new Error("Expressão incompleta");

    if (ver().tipo === "num") {
      valor = consumir().valor;
    } else if (ver().tipo === "(") {
      consumir();
      valor = expressao();
      if (!ver() || ver().tipo !== ")") throw new Error("Parêntese não fechado");
      consumir();
    } else {
      throw new Error("Expressão incompleta");
    }

    while (ver() && ver().tipo === "%") {
      consumir();
      valor = valor / 100;
    }

    return valor * sinal;
  }

  const total = expressao();
  if (pos < tokens.length) throw new Error("Sobra na expressão");
  return total;
}

/* ---------- igual ---------- */

/* só é conta se tem operador de verdade (o "-" de número negativo não conta) */
function temCalculo() {
  for (let i = 0; i < expr.length; i++) {
    const c = expr[i];
    if ("+-*/".includes(c)) {
      const antes = expr[i - 1];
      if (antes !== undefined && (/[0-9]/.test(antes) || antes === ")" || antes === "%")) return true;
    }
  }
  return false;
}

function equal() {
  if (expr === "") return;

  // número solto não é conta: não faz nada e não entra no histórico
  if (!temCalculo()) return;

  let aberto = contarParenteses();
  while (aberto > 0) {
    expr += ")";
    aberto--;
  }

  try {
    const res = avaliar(expr);
    if (!isFinite(res)) throw new Error("Resultado inválido");

    const expressaoFinal = expr;
    lastResult = numeroBonito(res);
    addHistory(expressaoFinal, lastResult);

    // o cálculo vira o resultado
    expr = String(parseFloat(res.toPrecision(12)));
    cursor = expr.length;
    justEvaluated = true;
    updateVisor(true);
  } catch (erro) {
    outputEl.innerHTML = '<span class="simbolo">Erro</span>';
    resultEl.textContent = "";
    expr = "";
    cursor = 0;
    justEvaluated = true;
  }
}

/* ================ Histórico ================ */

function carregarHistorico() {
  try {
    return JSON.parse(localStorage.getItem("calcHistorico") || "[]");
  } catch (e) {
    return [];
  }
}

function salvarHistorico(lista) {
  try {
    localStorage.setItem("calcHistorico", JSON.stringify(lista.slice(-60)));
  } catch (e) {
    /* anônimo */
  }
}

function renderHistorico() {
  const lista = carregarHistorico();
  historyList.innerHTML = "";

  if (lista.length === 0) {
    historyList.innerHTML = '<div id="historyEmpty">Nada por aqui ainda</div>';
    return;
  }

  // ordem cronológica: mais antigo em cima, mais novo embaixo
  lista.forEach((item) => {
    const div = document.createElement("div");
    div.className = "histoItem";

    const calcEl = document.createElement("div");
    calcEl.className = "histoCalc";
    calcEl.textContent = textoBonito(item.calc);

    const resultElItem = document.createElement("div");
    resultElItem.className = "histoResult";
    resultElItem.textContent = "=" + item.result;

    div.appendChild(calcEl);
    div.appendChild(resultElItem);

    // tocar no item recupera o cálculo, com o resultado embaixo
    div.addEventListener("click", () => {
      expr = item.calc;
      lastResult = item.result;
      cursor = expr.length;
      justEvaluated = false;
      updateVisor();
      fecharHistorico();
    });

    historyList.appendChild(div);
  });

  irParaOFim();
}

function irParaOFim() {
  historyList.scrollTop = historyList.scrollHeight;
}

function addHistory(calc, result) {
  const lista = carregarHistorico();
  lista.push({ calc, result });
  salvarHistorico(lista);
  renderHistorico();
}

function histoClear() {
  salvarHistorico([]);
  renderHistorico();
}

/* ---------- abrir / fechar ---------- */

function ajustarAlturaHistorico() {
  // vai do separador até o fim da tela, parando antes da coluna dos operadores
  const topo = separatorEl.getBoundingClientRect().bottom;
  const base = keysEl.getBoundingClientRect();
  const coluna = equalEl.getBoundingClientRect();

  historyEl.style.top = topo + "px";
  historyEl.style.height = Math.max(140, window.innerHeight - topo) + "px";
  historyEl.style.left = base.left + "px";
  historyEl.style.width = Math.max(150, coluna.left - base.left - 10) + "px";
}

function openHistory() {
  renderHistorico();
  const vaiAbrir = historyEl.classList.contains("hide");
  historyEl.classList.toggle("hide");
  if (vaiAbrir) {
    ajustarAlturaHistorico();
    irParaOFim();
  }
}

function fecharHistorico() {
  historyEl.classList.add("hide");
}

window.addEventListener("resize", () => {
  if (!historyEl.classList.contains("hide")) ajustarAlturaHistorico();
});

/* --------- botões que ainda não têm função --------- */

function more() {
  // futuro: conversor de unidades
}

function scien() {
  // futuro: funções científicas
}

/* ---------- teclado físico ---------- */

document.addEventListener("keydown", (e) => {
  const k = e.key;

  if (/^\d$/.test(k)) return n(Number(k));
  if (k === "," || k === ".") return comma();
  if (k === "+") return plus();
  if (k === "-") return sub();
  if (k === "*" || k === "x") return multi();
  if (k === "/") return division();
  if (k === "%") return percent();
  if (k === "(" || k === ")") return paren();
  if (k === "Enter" || k === "=") {
    e.preventDefault();
    return equal();
  }
  if (k === "Backspace") {
    e.preventDefault();
    return del();
  }
  if (k === "Escape") return clearAll();
  if (k === "ArrowLeft") {
    e.preventDefault();
    cursor = Math.max(0, cursor - 1);
    return updateVisor();
  }
  if (k === "ArrowRight") {
    e.preventDefault();
    cursor = Math.min(expr.length, cursor + 1);
    return updateVisor();
  }
});

/* ---------- início ---------- */

outputEl.addEventListener("click", posicionarCursor);

updateVisor();
renderHistorico();

// Essa calculadora foi feita em 12 dias. Obrigado por usa-lá, porém, você não tem permissão para pegar este código.
