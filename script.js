const $ = (s) => document.querySelector(s);
const outputEl = $("#output"), resultEl = $("#result"), historyEl = $("#history"), historyList = $("#historyList"), scrim = $("#scrim"), toastEl = $("#toast");
const modeLabel = $("#modeLabel"), statusEl = $("#statusMessage"), memoryIndicator = $("#memoryIndicator");
let expr = "", cursor = 0, justEvaluated = false, memory = Number(localStorage.getItem("calcMemory") || 0), toastTimer;
const MAX_DIGITOS = 15;

const prettySymbol = (c) => ({"*":"×","/":"÷","-":"−"}[c] || c);
function escapeHtml(text){return String(text).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#039;"}[c]));}
function formatNumber(value){
  if (!Number.isFinite(Number(value))) return "Erro";
  let s = String(value); if (/e/i.test(s)) return s.replace("e","E").replace(".",",");
  let sign = s.startsWith("-") ? "−" : ""; if(sign) s=s.slice(1);
  let [whole, dec] = s.split("."); whole = whole.replace(/\B(?=(\d{3})+(?!\d))/g,".");
  return sign + whole + (dec !== undefined ? "," + dec : "");
}
function cleanNumber(n){return Number.parseFloat(Number(n).toPrecision(12));}
function prettyExpression(text){return text.replace(/pi/g,"π").replace(/sqrt/g,"√").replace(/\*/g,"×").replace(/\//g,"÷").replace(/-/g,"−").replace(/\./g,",");}
function tokenClass(c, index){
  if(/[+\-*/%^!]/.test(c)) return "ch simbolo";
  if(/[()]/.test(c)) return "ch paren";
  if(/[a-z]/i.test(c)) return c === "e" || expr.slice(index,index+2) === "pi" ? "ch constante" : "ch fn";
  return "ch numero";
}
function renderExpression(){
  let html="", i=0, cursorDone=false;
  while(i<expr.length){
    if(!cursorDone && i===cursor){html+='<span class="cursor"></span>';cursorDone=true;}
    let token = /[a-z]/i.test(expr[i]) ? expr.slice(i).match(/^[a-z]+/i)?.[0] : expr[i];
    token = token || expr[i];
    const shown = token === "pi" ? "π" : token === "sqrt" ? "√" : token.split("").map(prettySymbol).join("");
    html += `<span class="${tokenClass(token[0],i)}" data-i="${i}" data-end="${i+token.length}">${escapeHtml(shown)}</span>`;
    i += token.length;
  }
  if(!cursorDone) html += '<span class="cursor"></span>';
  outputEl.innerHTML = html || '<span class="numero">0</span><span class="cursor"></span>';
  outputEl.classList.toggle("final", justEvaluated); atualizarPreview();
}
function setStatus(message){statusEl.textContent=message;}
function showToast(message){toastEl.textContent=message;toastEl.classList.add("show");clearTimeout(toastTimer);toastTimer=setTimeout(()=>toastEl.classList.remove("show"),2100);}
function countOpen(text=expr){return [...text].reduce((n,c)=>n+(c==="("?1:c===")"?-1:0),0);}
function isOp(c){return "+-*/".includes(c)}
function numberAtCursor(){let start=cursor,end=cursor;while(start>0&&/[\d.]/.test(expr[start-1]))start--;while(end<expr.length&&/[\d.]/.test(expr[end]))end++;return {start,end,text:expr.slice(start,end)};}
function insert(text){
  const before=expr.slice(0,cursor), prev=before.slice(-1);
  if((/[\d)]/.test(prev)||prev==="%") && (/^[a-z(]/i.test(text))) {expr=before+"*"+text+expr.slice(cursor);cursor+=text.length+1;}
  else {expr=before+text+expr.slice(cursor);cursor+=text.length;}
  justEvaluated=false; renderExpression();
}
function n(digit){if(justEvaluated){expr="";cursor=0;justEvaluated=false}const num=numberAtCursor();if((num.text.match(/\d/g)||[]).length>=MAX_DIGITOS)return;const before=expr.slice(0,cursor),after=expr.slice(cursor),prev=before.slice(-1);if(prev===")"||prev==="%"){expr=before+"*"+digit+after;cursor+=2}else if(prev==="0"&&!/[\d.]/.test(after)&&(before.length===1||isOp(before.at(-2))||before.at(-2)==="(")){expr=before.slice(0,-1)+digit+after;cursor=before.length}else{expr=before+digit+after;cursor++;}renderExpression();}
function comma(){const num=numberAtCursor();if(num.text.includes("."))return;if(justEvaluated){expr="";cursor=0;justEvaluated=false}insert(num.text?".":"0.");}
function operator(op){justEvaluated=false;if(!expr&&op!=="-")return renderExpression();const before=expr.slice(0,cursor),after=expr.slice(cursor),prev=before.at(-1);if(prev==="."){expr=before.slice(0,-1)+after;cursor--;return operator(op)}if(prev==="("){if(op==="-"){expr=before+"-"+after;cursor++}}else if(isOp(prev)){expr=before.slice(0,-1)+op+after}else if(cursor===0){expr=op+expr;cursor=1}else{expr=before+op+after;cursor++}renderExpression();}
function plus(){operator("+")}
function sub(){operator("-")}
function multi(){operator("*")}
function division(){operator("/")}
function paren(){const prev=expr.slice(0,cursor).at(-1);const open=countOpen(expr.slice(0,cursor));if(!prev||isOp(prev)||prev==="(")insert("(");else if(prev===")"||prev==="%"||/\d/.test(prev)){if(open>0)insert(")");else insert("*(")}else if(prev===".")insert("0)");}
function percent(){const prev=expr.slice(0,cursor).at(-1);if(/[\d)]/.test(prev)||prev==="%")insert("%");}
function posNeg(){const num=numberAtCursor();if(num.start===num.end){const prev=expr.slice(0,cursor).at(-1);if(!prev||isOp(prev)||prev==="(")insert("-");return}const before=expr.slice(0,num.start), prior=before.at(-1), prior2=before.at(-2);if(prior==="-"&&(num.start===1||isOp(prior2)||prior2==="(")){expr=expr.slice(0,num.start-1)+expr.slice(num.start);cursor--}else{expr=expr.slice(0,num.start)+"-"+expr.slice(num.start);cursor++}renderExpression();}
function del(){if(cursor===0)return;expr=expr.slice(0,cursor-1)+expr.slice(cursor);cursor--;justEvaluated=false;renderExpression();}
function clearAll(){expr="";cursor=0;justEvaluated=false;resultEl.textContent="";setStatus("Pronta para calcular");renderExpression();}

function tokenize(text){const tokens=[];let i=0;while(i<text.length){const c=text[i];if(/\s/.test(c)){i++;continue}if(/\d/.test(c)||c==="."&&/\d/.test(text[i+1]||"")){let j=i;while(j<text.length&&/[\d.]/.test(text[j]))j++;const value=Number(text.slice(i,j));if(!Number.isFinite(value))throw Error("Número inválido");tokens.push({type:"num",value});i=j;continue}if(/[a-z]/i.test(c)){let j=i;while(j<text.length&&/[a-z]/i.test(text[j]))j++;tokens.push({type:"id",value:text.slice(i,j).toLowerCase()});i=j;continue}if("+-*/%^!()".includes(c)){tokens.push({type:c});i++;continue}throw Error("Caractere inválido");}return tokens;}
function evaluate(text){const t=tokenize(text);let p=0;const peek=()=>t[p];const take=()=>t[p++];const expect=(type)=>{if(!peek()||peek().type!==type)throw Error("Expressão incompleta");return take()};
  function expression(){let left=term();while(peek()&&(peek().type==="+"||peek().type==="-")){const op=take().type;if(peek()?.type==="num"&&t[p+1]?.type==="%"){const v=take().value/100;take();left=op==="+"?left+left*v:left-left*v}else{const right=term();left=op==="+"?left+right:left-right}}return left}
  function term(){let left=power();while(peek()&&(peek().type==="*"||peek().type==="/")){const op=take().type,right=power();if(op==="/"&&right===0)throw Error("Divisão por zero");left=op==="*"?left*right:left/right}return left}
  function power(){let left=factor();if(peek()?.type==="^"){take();left=Math.pow(left,power())}return left}
  function factor(){let sign=1;while(peek()?.type==="+"||peek()?.type==="-"){if(take().type==="-")sign*=-1}let value;const token=peek();if(!token)throw Error("Expressão incompleta");if(token.type==="num")value=take().value;else if(token.type==="("){take();value=expression();expect(")")}else if(token.type==="id"){const id=take().value;if(id==="pi")value=Math.PI;else if(id==="e")value=Math.E;else{expect("(");const arg=expression();expect(")");value=scientific(id,arg)}}else throw Error("Expressão incompleta");while(peek()?.type==="%"||peek()?.type==="!"){const post=take().type;if(post==="%")value/=100;else{if(value<0||value>170||value%1!==0)throw Error("Fatorial inválido");let f=1;for(let i=2;i<=value;i++)f*=i;value=f}}return value*sign}
  const total=expression();if(p<t.length)throw Error("Sobra na expressão");if(!Number.isFinite(total))throw Error("Resultado inválido");return total;
}
function scientific(name,value){const degrees=$("#degreeToggle").checked;const angle=degrees?value*Math.PI/180:value;switch(name){case"sin":return Math.sin(angle);case"cos":return Math.cos(angle);case"tan":return Math.tan(angle);case"sqrt":return Math.sqrt(value);case"ln":return Math.log(value);case"log":return Math.log10(value);case"abs":return Math.abs(value);default:throw Error("Função desconhecida")}}
function previewText(){let partial=expr;while(partial&&isOp(partial.at(-1)))partial=partial.slice(0,-1);if(!partial||/^[\d.]+$/.test(partial))return "";let opens=countOpen(partial);partial+=")".repeat(Math.max(0,opens));try{return formatNumber(cleanNumber(evaluate(partial)))}catch{return ""}}
function atualizarPreview(){const preview=previewText();resultEl.textContent=preview?"≈ "+preview:"";}
function hasCalculation(){return /[+*/^]/.test(expr)||expr.replace(/^-/,"").includes("-")||/[a-z()%!]/.test(expr);}
function equal(){if(!expr||!hasCalculation())return;let complete=expr+")".repeat(Math.max(0,countOpen(expr)));try{const value=cleanNumber(evaluate(complete));const item={calc:complete,result:String(value),pretty:formatNumber(value),time:Date.now()};saveHistory(item);expr=String(value);cursor=expr.length;justEvaluated=true;resultEl.textContent="";setStatus("Resultado calculado");renderExpression();}catch(error){setStatus(error.message||"Não foi possível calcular");outputEl.classList.add("shake","is-error");setTimeout(()=>outputEl.classList.remove("shake","is-error"),300);showToast(error.message||"Expressão inválida");}}

function history(){try{return JSON.parse(localStorage.getItem("calcHistorico")||"[]")}catch{return[]}}
function saveHistory(item){const list=history();list.push(item);localStorage.setItem("calcHistorico",JSON.stringify(list.slice(-80)));renderHistory();}
function renderHistory(){const list=history();$("#historyCount").textContent=`${list.length} ${list.length===1?"cálculo":"cálculos"}`;historyList.innerHTML="";if(!list.length){historyList.innerHTML='<div class="history-empty">Seu histórico aparecerá aqui.<br>Faça um cálculo para começar.</div>';return}list.forEach(item=>{const el=document.createElement("button");el.type="button";el.className="history-item";el.innerHTML=`<span class="history-expression">${escapeHtml(prettyExpression(item.calc))}</span><span class="history-result">= ${escapeHtml(item.pretty||formatNumber(item.result))}</span><span class="history-time">${new Date(item.time||Date.now()).toLocaleString("pt-BR",{day:"2-digit",month:"2-digit",hour:"2-digit",minute:"2-digit"})}</span>`;el.addEventListener("click",()=>{expr=item.calc;cursor=expr.length;justEvaluated=false;closeHistory();renderExpression();setStatus("Cálculo recuperado")});historyList.appendChild(el)})}
function openHistory(){renderHistory();historyEl.classList.remove("hide");scrim.classList.remove("hide");}
function closeHistory(){historyEl.classList.add("hide");scrim.classList.add("hide");}
function clearHistory(){localStorage.removeItem("calcHistorico");renderHistory();showToast("Histórico limpo")}
function copyResult(){let value;try{value=expr&&hasCalculation()?formatNumber(cleanNumber(evaluate(expr+")".repeat(Math.max(0,countOpen(expr)))))):formatNumber(Number(expr))}catch{value=resultEl.textContent.replace("≈ ","")}if(!value||value==="Erro")return showToast("Nada para copiar");navigator.clipboard?.writeText(value).then(()=>showToast("Resultado copiado")).catch(()=>showToast("Selecione e copie o resultado"));}

function updateMemory(){memoryIndicator.classList.toggle("on",memory!==0);memoryIndicator.setAttribute("aria-label",memory?`Memória: ${formatNumber(memory)}`:"Memória vazia");localStorage.setItem("calcMemory",String(memory));}
function currentValue(){try{return expr?evaluate(expr+")".repeat(Math.max(0,countOpen(expr)))):0}catch{return 0}}
function memoryAction(action){if(action==="mc")memory=0;if(action==="mr"){insert(String(memory));setStatus("Memória recuperada");updateMemory();return}if(action==="ms")memory=currentValue();if(action==="mplus")memory+=currentValue();if(action==="mminus")memory-=currentValue();memory=cleanNumber(memory)||0;updateMemory();showToast(action==="mc"?"Memória apagada":"Memória atualizada");}

const conversions={length:{base:"m",units:{m:1,km:1000,cm:.01,mm:.001,mi:1609.344,ft:.3048}},mass:{base:"kg",units:{kg:1,g:.001,mg:.000001,lb:.45359237,oz:.0283495}},area:{base:"m²",units:{"m²":1,"km²":1e6,"cm²":.0001,"ft²":.092903}},volume:{base:"L",units:{L:1,mL:.001,"m³":1000,gal:3.78541}},temperature:{base:"°C",units:{"°C":1,"°F":1,"K":1}}};
function convertTemp(value,unit){if(unit==="°F")return(value-32)*5/9;if(unit==="K")return value-273.15;return value}function fromTemp(value,unit){if(unit==="°F")return value*9/5+32;if(unit==="K")return value+273.15;return value}
function renderConverter(){const type=$("#converterType").value,data=conversions[type],raw=Number($("#converterValue").value.replace(",","."))||0,keys=Object.keys(data.units);let baseValue;if(type==="temperature")baseValue=convertTemp(raw,keys[0]);else baseValue=raw*data.units[keys[0]];$("#converterResults").innerHTML=keys.map(unit=>{const v=type==="temperature"?fromTemp(baseValue,unit):baseValue/data.units[unit];return `<div class="conversion-item"><span>${unit}</span><strong>${formatNumber(cleanNumber(v))}</strong></div>`}).join("")}
function openPanel(panel){["#scientificPanel","#converterPanel"].forEach(id=>$(id).classList.add("hide"));panel.classList.remove("hide");modeLabel.textContent=panel.id==="scientificPanel"?"CIENTÍFICA":"CONVERSOR";modeLabel.classList.toggle("scientific",panel.id==="scientificPanel")}
function closePanels(){$("#scientificPanel").classList.add("hide");$("#converterPanel").classList.add("hide");modeLabel.textContent="BÁSICA";modeLabel.classList.remove("scientific")}

document.addEventListener("click",(event)=>{const button=event.target.closest("button");if(!button)return;if(button.dataset.number!==undefined)return n(Number(button.dataset.number));const action=button.dataset.action;if(action&&typeof window[action]==="function")return window[action]();if(button.id==="clear")return clearAll();if(button.id==="equal")return equal();if(button.id==="backspaceButton")return del();if(button.id==="historyButton")return openHistory();if(button.id==="converterButton"){openPanel($("#converterPanel"));return renderConverter()}if(button.id==="scientificButton")return openPanel($("#scientificPanel"));if(button.id==="copyButton")return copyResult();if(button.id==="menuButton"){ $("#memoryBar").classList.toggle("hide");showToast("Memória alternada");return}if(button.dataset.closePanel)return closePanels();if(button.dataset.closeHistory)return closeHistory();if(button.id==="clearHistory")return clearHistory();if(button.dataset.insert!==undefined)return insert(button.dataset.insert);if(button.dataset.memory)return memoryAction(button.dataset.memory)});
$("#converterType").addEventListener("change",renderConverter);$("#converterValue").addEventListener("input",renderConverter);scrim.addEventListener("click",closeHistory);outputEl.addEventListener("click",event=>{const item=event.target.closest("[data-i]");if(!item){cursor=expr.length}else{const i=Number(item.dataset.i),end=Number(item.dataset.end);const box=item.getBoundingClientRect();cursor=event.clientX-box.left<box.width/2?i:end}justEvaluated=false;renderExpression()});

document.addEventListener("keydown",event=>{if(event.target.matches("input,select"))return;const k=event.key;if(/^\d$/.test(k))return n(Number(k));if(k===","||k=== ".")return comma();if(k==="+")return operator("+");if(k==="-")return operator("-");if(k==="*"||k.toLowerCase()==="x")return operator("*");if(k==="/")return operator("/");if(k==="%")return percent();if(k==="(")return insert("(");if(k===")")return insert(")");if(k==="^")return insert("^");if(k==="Enter"||k==="="){event.preventDefault();return equal()}if(k==="Backspace"){event.preventDefault();return del()}if(k==="Delete")return clearAll();if(k==="Escape")return closeHistory();if(k==="ArrowLeft"){event.preventDefault();cursor=Math.max(0,cursor-1);return renderExpression()}if(k==="ArrowRight"){event.preventDefault();cursor=Math.min(expr.length,cursor+1);return renderExpression()}if(k==="Home"){cursor=0;return renderExpression()}if(k==="End"){cursor=expr.length;return renderExpression()}if((event.ctrlKey||event.metaKey)&&k.toLowerCase()==="c")return copyResult()});

window.addEventListener("resize",()=>{if(!historyEl.classList.contains("hide"))historyEl.style.height=""});
updateMemory();renderHistory();renderExpression();
