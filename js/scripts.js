import pagamentoRepository from "./repositories/pagamentoRepository.js";
import grupoRepository from "./repositories/grupoRepository.js";
import despesaRepository from "./repositories/despesaRepository.js";
import cofreRepository from "./repositories/cofreRepository.js";

const $ = id => document.getElementById(id);
let pagamentos = [], grupos = [], despesas = [], entradas = [];
let grupoAtual = null, filtroGrupo = "todos", filtroAvulso = "todos", toastTimer;
let cenarios = [];
const moeda = valor => Number(valor || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const hojeISO = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset()*60000).toISOString().slice(0,10); };
const dataPt = data => data ? new Date(`${data}T00:00:00`).toLocaleDateString("pt-BR") : "";
const situacao = p => p.status === "pago" ? "pago" : p.vencimento < hojeISO() ? "vencido" : "pendente";
const toast = texto => { $("mensagem").textContent = texto; $("mensagem").classList.add("show"); clearTimeout(toastTimer); toastTimer = setTimeout(() => $("mensagem").classList.remove("show"), 2600); };
const vazio = (titulo, texto) => { const d=document.createElement("div"); d.className="empty-state"; d.innerHTML='<span class="empty-icon">▤</span>'; const s=document.createElement("strong"); s.textContent=titulo; const p=document.createElement("p"); p.textContent=texto; d.append(s,p); return d; };

function calcularEstadoGrupo(id) {
  const itens = pagamentos.filter(p => p.groupId === id);
  if (!itens.length) return { label:"Sem pagamentos", classe:"", counts:{pendente:0,vencido:0,pago:0} };
  const counts = { pendente:0, vencido:0, pago:0 };
  itens.forEach(p => counts[situacao(p)]++);
  if (counts.pago === itens.length) return { label:"Concluído", classe:"done", counts };
  if (counts.vencido && counts.pendente) return { label:"Vencidas e pendentes", classe:"overdue", counts };
  if (counts.vencido) return { label:"Vencidas", classe:"overdue", counts };
  return { label:"Pendentes", classe:"pending", counts };
}

function atualizarResumo() {
  const ativos = pagamentos;
  const totalPag = ativos.reduce((s,p)=>s+Number(p.valor),0);
  const totalDesp = despesas.reduce((s,d)=>s+Number(d.valor),0);
  const pend = ativos.filter(p=>situacao(p)!=="pago");
  const pagos = ativos.filter(p=>situacao(p)==="pago");
  const mes = hojeISO().slice(0,7);
  const despesasMes = despesas.filter(d=>d.data.startsWith(mes));
  $("totalGeral").textContent = moeda(totalPag + totalDesp);
  $("totalPendente").textContent = moeda(pend.reduce((s,p)=>s+Number(p.valor),0));
  $("qtdPendente").textContent = `${pend.length} pagamento(s)`;
  $("totalPago").textContent = moeda(pagos.reduce((s,p)=>s+Number(p.valor),0) + despesas.filter(d=>d.status==="pago").reduce((s,d)=>s+Number(d.valor),0));
  $("qtdPago").textContent = `${pagos.length + despesas.filter(d=>d.status==="pago").length} registros`;
  $("totalDespesas").textContent = moeda(despesasMes.reduce((s,d)=>s+Number(d.valor),0));
}

function atualizarDashboard() {
  const recebidas = entradas.filter(e=>e.situacao==="recebido");
  const previstas = entradas.filter(e=>e.situacao==="previsto");
  const pagas = pagamentos.filter(p=>p.status==="pago").concat(despesas.filter(d=>d.status==="pago"));
  const abertas = pagamentos.filter(p=>p.status!=="pago").map(p=>({descricao:p.descricao,data:p.vencimento,valor:p.valor,tipo:"Pagamento"})).concat(despesas.filter(d=>d.status!=="pago").map(d=>({descricao:d.descricao,data:d.data,valor:d.valor,tipo:"Despesa"})));
  const limite = new Date(); limite.setDate(limite.getDate()+7); const limiteISO = new Date(limite.getTime()-limite.getTimezoneOffset()*60000).toISOString().slice(0,10);
  const proximos = abertas.filter(x=>x.data>=hojeISO()&&x.data<=limiteISO).sort((a,b)=>a.data.localeCompare(b.data));
  $("dashEntradas").textContent=moeda(total(recebidas)); $("dashSaidas").textContent=moeda(total(pagas));
  $("dashProximos").textContent=moeda(total(proximos)); $("dashQtdProximos").textContent=`${proximos.length} compromisso(s) nos próximos 7 dias`;
  $("dashPrevistas").textContent=moeda(total(previstas));
  const lista=$("dashListaVencimentos"); lista.replaceChildren();
  if(!proximos.length) lista.append(vazio("Tudo tranquilo por aqui","Não há vencimentos nos próximos sete dias."));
  else proximos.slice(0,5).forEach(x=>{const row=document.createElement("div");row.className="compact-row";const name=document.createElement("span");name.textContent=x.descricao;const val=document.createElement("strong");val.textContent=moeda(x.valor);const date=document.createElement("small");date.textContent=`${x.tipo} · ${dataPt(x.data)}`;row.append(name,val,date);lista.append(row);});
  const mes=hojeISO().slice(0,7), entradasMes=total(entradas.filter(e=>e.situacao==="recebido"&&e.data.startsWith(mes))), saidasMes=total(pagamentos.filter(p=>p.status==="pago"&&p.vencimento.startsWith(mes)))+total(despesas.filter(d=>d.status==="pago"&&d.data.startsWith(mes)));
  $("dashResumoMes").innerHTML=`<div><span>Entradas recebidas</span><strong>${moeda(entradasMes)}</strong></div><div><span>Saídas pagas</span><strong>${moeda(saidasMes)}</strong></div><div><span>Diferença</span><strong class="${entradasMes-saidasMes<0?'negative':''}">${moeda(entradasMes-saidasMes)}</strong></div>`;
}
function atualizarRelatorios(){
  const periodo=$("periodoRelatorio").value, agora=new Date(), inicio=new Date(agora.getFullYear(),agora.getMonth(),1);
  if(periodo!=="todos"){const meses=periodo==="mes"?1:Number(periodo);inicio.setMonth(inicio.getMonth()-meses+1);}
  const desde=periodo==="todos"?"0000-00":`${inicio.getFullYear()}-${String(inicio.getMonth()+1).padStart(2,"0")}`;
  const noPeriodo=data=>(data||"").slice(0,7)>=desde;
  const ins=entradas.filter(e=>e.situacao==="recebido"&&noPeriodo(e.data));
  const outs=pagamentos.filter(p=>p.status==="pago"&&noPeriodo(p.vencimento)).map(p=>({...p,categoria:"Compromissos"})).concat(despesas.filter(d=>d.status==="pago"&&noPeriodo(d.data)));
  const abertas=pagamentos.filter(p=>p.status!=="pago"&&noPeriodo(p.vencimento));
  const ti=total(ins),to=total(outs),ab=total(abertas);
  $("relEntradas").textContent=moeda(ti);$("relSaidas").textContent=moeda(to);$("relResultado").textContent=moeda(ti-to);$("relResultado").classList.toggle("negative",ti-to<0);$("relAberto").textContent=moeda(ab);
  const meses=[];const qtd=periodo==="todos"?6:(periodo==="mes"?1:Number(periodo));for(let i=Math.min(qtd,12)-1;i>=0;i--){const d=new Date(agora.getFullYear(),agora.getMonth()-i,1);const key=`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}`;meses.push({key,label:d.toLocaleDateString("pt-BR",{month:"short"}),entrada:total(ins.filter(e=>e.data.startsWith(key))),saida:total(outs.filter(o=>(o.data||o.vencimento||"").startsWith(key)))});}
  const max=Math.max(1,...meses.flatMap(m=>[m.entrada,m.saida]));const chart=$("graficoMensal");chart.replaceChildren();meses.forEach(m=>{const col=document.createElement("div");col.className="bar-month";const bars=document.createElement("div");bars.className="bar-pair";[ [m.entrada,"in"],[m.saida,"out"] ].forEach(([v,c])=>{const bar=document.createElement("span");bar.className=`bar ${c}`;bar.style.height=`${Math.max(v?4:0,v/max*100)}%`;bar.title=`${c==="in"?"Entradas":"Saídas"}: ${moeda(v)}`;bars.append(bar);});const lab=document.createElement("small");lab.textContent=m.label;col.append(bars,lab);chart.append(col);});
  const cats={};outs.forEach(o=>{const c=o.categoria||"Outros";cats[c]=(cats[c]||0)+Number(o.valor||0);});const catBox=$("graficoCategorias");catBox.replaceChildren();const catEntries=Object.entries(cats).sort((a,b)=>b[1]-a[1]);if(!catEntries.length)catBox.append(vazio("Sem gastos pagos no período","As categorias aparecerão quando houver despesas registradas."));catEntries.forEach(([c,v])=>{const row=document.createElement("div");row.className="category-row";const top=document.createElement("div");top.innerHTML=`<span>${c}</span><strong>${moeda(v)}</strong>`;const track=document.createElement("div");track.className="category-track";const fill=document.createElement("span");fill.style.width=`${v/Math.max(1,...catEntries.map(x=>x[1]))*100}%`;track.append(fill);row.append(top,track);catBox.append(row);});
  const fixo=total(ins.filter(e=>e.tipo==="fixo")),alt=total(ins.filter(e=>e.tipo==="alternativo"));$("relResumoEntradas").innerHTML=`<div><span>Renda fixa recebida</span><strong>${moeda(fixo)}</strong></div><div><span>Renda alternativa recebida</span><strong>${moeda(alt)}</strong></div>`;
}
$("periodoRelatorio").addEventListener("change",atualizarRelatorios);

let areaAberta = null;
function alternarArea(area) {
  areaAberta = areaAberta === area ? null : area;
  const ids = { compromissos: "areaCompromissos", avulsos: "areaAvulsos", cotidiano: "areaCotidiano" };
  document.querySelectorAll(".main-tab").forEach(b => {
    const ativa = b.dataset.area === areaAberta;
    b.classList.toggle("active", ativa);
    b.setAttribute("aria-expanded", String(ativa));
  });
  Object.entries(ids).forEach(([chave, id]) => $(id).classList.toggle("hidden", chave !== areaAberta));
  $("formMassa").classList.add("hidden");
}
document.querySelectorAll(".main-tab").forEach(b => b.addEventListener("click", () => alternarArea(b.dataset.area)));

function fecharMenu() {
  $("menuPrincipal").classList.remove("open"); $("menuBackdrop").classList.add("hidden");
  $("abrirMenu").setAttribute("aria-expanded", "false"); $("menuPrincipal").setAttribute("aria-hidden", "true");
}
function abrirMenu() {
  $("menuPrincipal").classList.add("open"); $("menuBackdrop").classList.remove("hidden");
  $("abrirMenu").setAttribute("aria-expanded", "true"); $("menuPrincipal").setAttribute("aria-hidden", "false");
}
$("abrirMenu").addEventListener("click", abrirMenu);
$("fecharMenu").addEventListener("click", fecharMenu);
$("menuBackdrop").addEventListener("click", fecharMenu);
function alternarPagina(pagina) {
  const paginas = { cofre: "paginaCofre", "meu-cofre": "paginaMeuCofre", simulacao: "paginaSimulacao", relatorios: "paginaRelatorios", configuracoes: "paginaConfiguracoes" };
  Object.entries(paginas).forEach(([chave,id]) => $(id).classList.toggle("hidden", chave !== pagina));
  document.querySelectorAll(".menu-link").forEach(b => b.classList.toggle("active", b.dataset.page === pagina));
  fecharMenu();
  if (pagina !== "cofre") { $("formMassa").classList.add("hidden"); $("formPagamentoGrupo").classList.add("hidden"); }
  if (pagina === "relatorios") atualizarRelatorios();
  if (pagina === "meu-cofre") atualizarCofre();
}
document.querySelectorAll("[data-page]").forEach(b => b.addEventListener("click", () => alternarPagina(b.dataset.page)));

function renderGrupos() {
  const lista=$("listaGrupos"); lista.replaceChildren();
  if(!grupos.length){lista.append(vazio("Nenhum compromisso criado","Crie um grupo para organizar pagamentos relacionados."));return;}
  grupos.forEach(g=>{
    const estado=calcularEstadoGrupo(g.id), card=document.createElement("article"); card.className="group-card";
    const top=document.createElement("div");top.className="group-card-top";
    const info=document.createElement("div"), nome=document.createElement("h3");nome.textContent=g.nome;
    const counts=document.createElement("div");counts.className="group-counts";
    counts.textContent=`${estado.counts.pendente} pendentes · ${estado.counts.vencido} vencidos · ${estado.counts.pago} pagos`;
    info.append(nome,counts);
    const badge=document.createElement("span");badge.className=`group-status ${estado.classe}`;badge.textContent=estado.label;top.append(info,badge);
    const actions=document.createElement("div");actions.className="group-card-actions";
    const acompanhar=document.createElement("button");acompanhar.className="button button-primary";acompanhar.textContent="Acompanhar";acompanhar.addEventListener("click",()=>abrirGrupo(g.id));
    const edit=document.createElement("button");edit.className="small-action";edit.textContent="Renomear";edit.addEventListener("click",()=>editarGrupo(g));
    const del=document.createElement("button");del.className="small-action delete";del.textContent="Excluir";del.addEventListener("click",()=>excluirGrupo(g));
    actions.append(acompanhar,edit,del);card.append(top,actions);lista.append(card);
  });
}
function abrirGrupo(id){grupoAtual=id;$("painelGrupo").classList.remove("hidden");$("listaGrupos").classList.add("hidden");renderPagamentosGrupo();}
function fecharGrupo(){grupoAtual=null;$("painelGrupo").classList.add("hidden");$("listaGrupos").classList.remove("hidden");renderGrupos();}
function renderPagamentosGrupo(){
  const g=grupos.find(x=>x.id===grupoAtual);if(!g){fecharGrupo();return;}
  $("tituloPainelGrupo").textContent=g.nome;$("resumoGrupo").textContent=calcularEstadoGrupo(g.id).label;
  const lista=$("listaPagamentosGrupo");lista.replaceChildren();
  const itens=pagamentos.filter(p=>p.groupId===g.id).filter(p=>filtroGrupo==="todos"||situacao(p)===filtroGrupo).sort((a,b)=>a.vencimento.localeCompare(b.vencimento));
  if(!itens.length){lista.append(vazio("Nenhum pagamento neste grupo","Adicione um pagamento ou altere o filtro."));return;}
  itens.forEach(p=>lista.append(criarItemPagamento(p)));
}
function criarItemPagamento(p, aoEditar = null){
  const estado=situacao(p), item=document.createElement("article");item.className="payment-item";
  const main=document.createElement("div");main.className="payment-main";
  const title=document.createElement("div");title.className="payment-title";title.textContent=p.descricao;
  const meta=document.createElement("div");meta.className="payment-meta";meta.textContent=`Vencimento: ${dataPt(p.vencimento)}`;main.append(title,meta);
  const right=document.createElement("div");right.className="payment-right";
  const val=document.createElement("strong");val.className="payment-value";val.textContent=moeda(p.valor);
  const tag=document.createElement("span");tag.className=`status status-${estado}`;tag.textContent=estado==="vencido"?"Vencido":estado==="pago"?"Pago":"Pendente";
  const actions=document.createElement("div");actions.className="item-actions";
  const statusBtn=document.createElement("button");statusBtn.className="small-action";statusBtn.textContent=p.status==="pago"?"Reabrir":"Marcar pago";statusBtn.addEventListener("click",()=>alterarPagamento(p,{...p,status:p.status==="pago"?"pendente":"pago"}));
  const edit=document.createElement("button");edit.className="small-action";edit.textContent="Editar";edit.addEventListener("click",()=>aoEditar ? aoEditar(p) : abrirFormPagamento(p));
  const del=document.createElement("button");del.className="small-action delete";del.textContent="Excluir";del.addEventListener("click",()=>excluirPagamento(p));
  actions.append(statusBtn,edit,del);right.append(val,tag,actions);item.append(main,right);return item;
}
function abrirFormGrupo(g=null){$("formGrupo").classList.remove("hidden");$("grupoId").value=g?.id||"";$("nomeGrupo").value=g?.nome||"";$("tituloGrupo").textContent=g?"Renomear compromisso":"Novo compromisso";$("nomeGrupo").focus();}
function fecharFormGrupo(){$("formGrupo").reset();$("grupoId").value="";$("formGrupo").classList.add("hidden");}
function editarGrupo(g){abrirFormGrupo(g);}
async function excluirGrupo(g){
  const relacionados=pagamentos.filter(p=>p.groupId===g.id).length;
  const msg=relacionados?`O grupo tem ${relacionados} pagamento(s). Eles serão excluídos junto com o grupo. Continuar?`:`Excluir o grupo "${g.nome}"?`;
  if(!confirm(msg))return;
  try{for(const p of pagamentos.filter(p=>p.groupId===g.id))await pagamentoRepository.excluir(p.id);await grupoRepository.excluir(g.id);await carregar();toast("Grupo excluído.");}catch(e){console.error(e);toast("Não foi possível excluir o grupo.");}
}
$("abrirGrupo").addEventListener("click",()=>abrirFormGrupo());$("fecharGrupo").addEventListener("click",fecharFormGrupo);$("cancelarGrupo").addEventListener("click",fecharFormGrupo);
$("formGrupo").addEventListener("submit",async e=>{e.preventDefault();try{const id=$("grupoId").value;if(id)await grupoRepository.atualizar(id,$("nomeGrupo").value);else await grupoRepository.adicionar($("nomeGrupo").value);fecharFormGrupo();await carregar();toast("Compromisso salvo.");}catch(err){console.error(err);toast("Não foi possível salvar o grupo.");}});
$("voltarGrupos").addEventListener("click",fecharGrupo);
document.querySelectorAll("[data-filtro-grupo]").forEach(b=>b.addEventListener("click",()=>{filtroGrupo=b.dataset.filtroGrupo;document.querySelectorAll("[data-filtro-grupo]").forEach(x=>x.classList.toggle("active",x===b));renderPagamentosGrupo();}));

function abrirFormPagamento(p=null){
  $("formPagamentoGrupo").classList.remove("hidden");$("pagamentoGrupoId").value=p?.id||"";$("tituloPagamentoGrupo").textContent=p?"Editar pagamento":"Novo pagamento";$("grupoDescricao").value=p?.descricao||"";$("grupoValor").value=p?.valor??"";$("grupoVencimento").value=p?.vencimento||hojeISO();$("grupoStatus").value=p?.status||"pendente";$("grupoCodigo").value=p?.codigo||"";$("grupoDescricao").focus();
}
function fecharFormPagamento(){$("formPagamentoGrupo").reset();$("pagamentoGrupoId").value="";$("formPagamentoGrupo").classList.add("hidden");}
$("abrirPagamentoGrupo").addEventListener("click",()=>abrirFormPagamento());$("fecharPagamentoGrupo").addEventListener("click",fecharFormPagamento);$("cancelarPagamentoGrupo").addEventListener("click",fecharFormPagamento);
$("formPagamentoGrupo").addEventListener("submit",async e=>{e.preventDefault();const dados={descricao:$("grupoDescricao").value,valor:Number($("grupoValor").value),vencimento:$("grupoVencimento").value,status:$("grupoStatus").value,codigo:$("grupoCodigo").value.trim(),groupId:grupoAtual};try{const id=$("pagamentoGrupoId").value;if(id)await pagamentoRepository.atualizar(id,dados);else await pagamentoRepository.adicionar(dados);fecharFormPagamento();await carregar();renderPagamentosGrupo();toast("Pagamento salvo.");}catch(err){console.error(err);toast("Não foi possível salvar.");}});
async function alterarPagamento(p,dados){try{await pagamentoRepository.atualizar(p.id,dados);await carregar();if(grupoAtual)renderPagamentosGrupo();toast("Pagamento atualizado.");}catch(e){console.error(e);toast("Falha ao atualizar pagamento.");}}
async function excluirPagamento(p){if(!confirm(`Excluir "${p.descricao}"?`))return;try{await pagamentoRepository.excluir(p.id);await carregar();if(grupoAtual)renderPagamentosGrupo();toast("Pagamento excluído.");}catch(e){console.error(e);toast("Falha ao excluir pagamento.");}}

function renderAvulsos(){
  const lista=$("listaAvulsos");lista.replaceChildren();const termo=$("buscaAvulso").value.trim().toLocaleLowerCase("pt-BR");
  const itens=pagamentos.filter(p=>!p.groupId).filter(p=>(filtroAvulso==="todos"||situacao(p)===filtroAvulso)&&p.descricao.toLocaleLowerCase("pt-BR").includes(termo)).sort((a,b)=>a.vencimento.localeCompare(b.vencimento));
  if(!itens.length){lista.append(vazio("Nenhum pagamento avulso","Adicione um pagamento que não pertença a um compromisso."));return;}
  itens.forEach(p=>lista.append(criarItemAvulso(p)));
}
function criarItemAvulso(p){
  return criarItemPagamento(p, abrirFormAvulso);
}
function abrirFormAvulso(p=null){$("formAvulso").classList.remove("hidden");$("avulsoId").value=p?.id||"";$("tituloAvulso").textContent=p?"Editar pagamento":"Novo pagamento";$("avulsoDescricao").value=p?.descricao||"";$("avulsoValor").value=p?.valor??"";$("avulsoVencimento").value=p?.vencimento||hojeISO();$("avulsoStatus").value=p?.status||"pendente";$("avulsoCodigo").value=p?.codigo||"";$("avulsoDescricao").focus();}
function fecharFormAvulso(){$("formAvulso").reset();$("avulsoId").value="";$("formAvulso").classList.add("hidden");}
$("abrirAvulso").addEventListener("click",()=>abrirFormAvulso());$("fecharAvulso").addEventListener("click",fecharFormAvulso);$("cancelarAvulso").addEventListener("click",fecharFormAvulso);$("buscaAvulso").addEventListener("input",renderAvulsos);
document.querySelectorAll("[data-filtro-avulso]").forEach(b=>b.addEventListener("click",()=>{filtroAvulso=b.dataset.filtroAvulso;document.querySelectorAll("[data-filtro-avulso]").forEach(x=>x.classList.toggle("active",x===b));renderAvulsos();}));
$("formAvulso").addEventListener("submit",async e=>{e.preventDefault();const dados={descricao:$("avulsoDescricao").value,valor:Number($("avulsoValor").value),vencimento:$("avulsoVencimento").value,status:$("avulsoStatus").value,codigo:$("avulsoCodigo").value.trim()};try{const id=$("avulsoId").value;if(id)await pagamentoRepository.atualizar(id,dados);else await pagamentoRepository.adicionar(dados);fecharFormAvulso();await carregar();toast("Pagamento salvo.");}catch(err){console.error(err);toast("Não foi possível salvar.");}});

function renderDespesas(){
  const lista=$("listaDespesas");lista.replaceChildren();const termo=$("buscaDespesa").value.trim().toLocaleLowerCase("pt-BR");
  const itens=[...despesas].filter(d=>`${d.descricao} ${d.categoria}`.toLocaleLowerCase("pt-BR").includes(termo)).sort((a,b)=>b.data.localeCompare(a.data));
  if(!itens.length){lista.append(vazio("Nenhuma despesa registrada","Registre gastos como alimentação, transporte e mercado."));return;}
  itens.forEach(d=>{
    const item=document.createElement("article");item.className="payment-item";const main=document.createElement("div");main.className="payment-main";
    const title=document.createElement("div");title.className="payment-title";title.textContent=d.descricao;
    const meta=document.createElement("div");meta.className="payment-meta";meta.textContent=`${d.categoria} · ${dataPt(d.data)} · ${d.status==="pago"?"Pago":"Pendente"}`;main.append(title,meta);
    const right=document.createElement("div");right.className="payment-right";const val=document.createElement("strong");val.className="payment-value";val.textContent=moeda(d.valor);
    const edit=document.createElement("button");edit.className="small-action";edit.textContent="Editar";edit.addEventListener("click",()=>abrirFormDespesa(d));
    const del=document.createElement("button");del.className="small-action delete";del.textContent="Excluir";del.addEventListener("click",async()=>{if(confirm(`Excluir "${d.descricao}"?`)){await despesaRepository.excluir(d.id);await carregar();toast("Despesa excluída.");}});
    right.append(val,edit,del);item.append(main,right);lista.append(item);
  });
}
function abrirFormDespesa(d=null){$("formDespesa").classList.remove("hidden");$("despesaId").value=d?.id||"";$("tituloDespesa").textContent=d?"Editar despesa":"Nova despesa";$("despesaDescricao").value=d?.descricao||"";$("despesaValor").value=d?.valor??"";$("despesaData").value=d?.data||hojeISO();$("despesaCategoria").value=d?.categoria||"Alimentação";$("despesaStatus").value=d?.status||"pago";$("despesaDescricao").focus();}
function fecharFormDespesa(){$("formDespesa").reset();$("despesaId").value="";$("formDespesa").classList.add("hidden");}
$("abrirDespesa").addEventListener("click",()=>abrirFormDespesa());$("fecharDespesa").addEventListener("click",fecharFormDespesa);$("cancelarDespesa").addEventListener("click",fecharFormDespesa);$("buscaDespesa").addEventListener("input",renderDespesas);
$("formDespesa").addEventListener("submit",async e=>{e.preventDefault();const dados={descricao:$("despesaDescricao").value,valor:Number($("despesaValor").value),data:$("despesaData").value,categoria:$("despesaCategoria").value,status:$("despesaStatus").value};try{const id=$("despesaId").value;if(id)await despesaRepository.atualizar(id,dados);else await despesaRepository.adicionar(dados);fecharFormDespesa();await carregar();toast("Despesa registrada.");}catch(err){console.error(err);toast("Não foi possível salvar a despesa.");}});

function total(lista) { return lista.reduce((s, item) => s + Number(item.valor || 0), 0); }
function saldoBrutoRecebido() { return total(entradas.filter(e => e.situacao === "recebido")); }
function saidasPagas() {
  return total(pagamentos.filter(p => p.status === "pago")) + total(despesas.filter(d => d.status === "pago"));
}
function saldoLiquidoReal() { return saldoBrutoRecebido() - saidasPagas(); }

function atualizarCofre() {
  const recebidas = entradas.filter(e => e.situacao === "recebido");
  const previstas = entradas.filter(e => e.situacao === "previsto");
  $("saldoBruto").textContent = moeda(total(recebidas));
  $("saldoLiquido").textContent = moeda(saldoLiquidoReal());
  $("totalPrevisto").textContent = moeda(total(previstas));
  $("totalFixoRecebido").textContent = moeda(total(recebidas.filter(e => e.tipo === "fixo")));
  $("totalAlternativoRecebido").textContent = moeda(total(recebidas.filter(e => e.tipo === "alternativo")));
  renderEntradas();
}
function renderEntradas() {
  const tipo = $("filtroTipoEntrada").value, situ = $("filtroSituacaoEntrada").value;
  const filtradas = entradas.filter(e => (tipo === "todos" || e.tipo === tipo) && (situ === "todos" || e.situacao === situ)).sort((a,b) => b.data.localeCompare(a.data));
  const grupos = [
    { tipo: "fixo", id: "listaEntradasFixas", titulo: "Nenhuma renda fixa", texto: "As entradas fixas aparecerão aqui." },
    { tipo: "alternativo", id: "listaEntradasAlternativas", titulo: "Nenhuma renda alternativa", texto: "Os ganhos alternativos aparecerão aqui." }
  ];
  grupos.forEach(grupo => {
    const lista = $(grupo.id); lista.replaceChildren();
    const itens = filtradas.filter(e => e.tipo === grupo.tipo);
    if (!itens.length) { lista.append(vazio(grupo.titulo, grupo.texto)); return; }
    itens.forEach(e => {
      const item = document.createElement("article"); item.className = "payment-item wallet-entry";
      const main = document.createElement("div"); main.className = "payment-main";
      const title = document.createElement("div"); title.className = "payment-title"; title.textContent = e.descricao;
      const meta = document.createElement("div"); meta.className = "payment-meta";
      meta.textContent = `${e.situacao === "recebido" ? "Recebido" : "Previsto"} · ${dataPt(e.data)}`;
      main.append(title, meta);
      const right = document.createElement("div"); right.className = "payment-right";
      const valor = document.createElement("strong"); valor.className = "payment-value"; valor.textContent = moeda(e.valor);
      const acoes = document.createElement("div"); acoes.className = "item-actions";
      const editar = document.createElement("button"); editar.className = "small-action"; editar.textContent = "Editar"; editar.addEventListener("click", () => preencherEntrada(e));
      const excluir = document.createElement("button"); excluir.className = "small-action delete"; excluir.textContent = "Excluir"; excluir.addEventListener("click", async () => {
        if (!confirm(`Excluir a entrada "${e.descricao}"?`)) return;
        try { await cofreRepository.excluir(e.id); await carregar(); toast("Entrada excluída."); }
        catch (erro) { console.error(erro); toast("Não foi possível excluir a entrada."); }
      });
      acoes.append(editar, excluir); right.append(valor, acoes); item.append(main, right); lista.append(item);
    });
  });
}
function preencherEntrada(e) {
  $("entradaId").value = e.id; $("entradaDescricao").value = e.descricao;
  $("entradaValor").value = e.valor; $("entradaTipo").value = e.tipo;
  $("entradaSituacao").value = e.situacao; $("entradaData").value = e.data;
  $("tituloEntrada").textContent = "Editar entrada";
  $("repetirEntrada").checked = false; $("campoQuantidadeMeses").classList.add("hidden");
  $("formEntrada").classList.remove("hidden"); $("abrirEntrada").classList.add("hidden"); $("entradaDescricao").focus();
}
function limparEntrada() {
  $("formEntrada").reset(); $("entradaId").value = "";
  $("entradaData").value = hojeISO(); $("tituloEntrada").textContent = "Adicionar entrada";
  $("quantidadeMesesEntrada").value = "1"; $("campoQuantidadeMeses").classList.add("hidden");
  $("formEntrada").classList.add("hidden"); $("abrirEntrada").classList.remove("hidden");
}
$("formEntrada").addEventListener("submit", async e => {
  e.preventDefault();
  const dados = { descricao: $("entradaDescricao").value, valor: Number($("entradaValor").value), tipo: $("entradaTipo").value, situacao: $("entradaSituacao").value, data: $("entradaData").value };
  try {
    const id = $("entradaId").value;
    if (id) {
      await cofreRepository.atualizar(id, dados);
      limparEntrada(); await carregar(); toast("Entrada atualizada."); return;
    }
    const repetir = $("repetirEntrada").checked;
    const quantidade = repetir ? Number($("quantidadeMesesEntrada").value) : 1;
    if (!Number.isInteger(quantidade) || quantidade < 1 || quantidade > 120) { toast("Informe uma quantidade entre 1 e 120 meses."); return; }
    for (let i = 0; i < quantidade; i++) {
      await cofreRepository.adicionar({...dados, data: adicionarMes(dados.data, i)});
    }
    limparEntrada(); await carregar(); toast(quantidade === 1 ? "Entrada salva no cofre." : `${quantidade} entradas mensais cadastradas.`);
  } catch (erro) { console.error(erro); toast("Não foi possível salvar a entrada."); }
});
$("abrirEntrada").addEventListener("click", () => { $("formEntrada").classList.remove("hidden"); $("abrirEntrada").classList.add("hidden"); $("entradaData").value = hojeISO(); $("entradaDescricao").focus(); });
$("repetirEntrada").addEventListener("change", () => $("campoQuantidadeMeses").classList.toggle("hidden", !$("repetirEntrada").checked));
$("cancelarEntrada").addEventListener("click", limparEntrada);
$("filtroTipoEntrada").addEventListener("change", renderEntradas);
$("filtroSituacaoEntrada").addEventListener("change", renderEntradas);

function calcularSimulacao() {
  const dataLimite = $("dataSimulacao").value || hojeISO();
  const incluirAlternativos = $("incluirAlternativos").checked;
  const previsoes = entradas.filter(e => e.situacao === "previsto" && e.data <= dataLimite && (e.tipo === "fixo" || incluirAlternativos));
  const pagamentosAteData = pagamentos.filter(p => p.status !== "pago" && p.vencimento <= dataLimite);
  const despesasAteData = despesas.filter(d => d.status !== "pago" && d.data <= dataLimite);
  const entradasPrevistas = total(previsoes), saidasBase = total(pagamentosAteData) + total(despesasAteData);
  const saldoAtual = saldoLiquidoReal(), saidasCenario = total(cenarios), saidas = saidasBase + saidasCenario;
  const resultado = saldoAtual + entradasPrevistas - saidas;
  $("simSaldoAtual").textContent = moeda(saldoAtual);
  $("simEntradas").textContent = moeda(entradasPrevistas);
  $("simSaidas").textContent = moeda(saidas);
  $("simResultado").textContent = moeda(resultado);
  $("simResultado").classList.toggle("negative", resultado < 0);
  const detalhes = $("detalhesSimulacao"); detalhes.replaceChildren();
  const p = document.createElement("p");
  p.textContent = `Até ${dataPt(dataLimite)}: ${previsoes.length} recebimento(s) previsto(s), ${pagamentosAteData.length} pagamento(s) pendente(s), ${despesasAteData.length} despesa(s) em aberto e ${cenarios.length} gasto(s) hipotético(s). Os cenários não são gravados.`;
  detalhes.append(p);
}
$("calcularSimulacao").addEventListener("click", calcularSimulacao);
$("incluirAlternativos").addEventListener("change", calcularSimulacao);
$("dataSimulacao").addEventListener("change", calcularSimulacao);
function renderCenarios(){const box=$("listaCenarios");box.replaceChildren();cenarios.forEach((c,i)=>{const row=document.createElement("div");row.className="scenario-row";const label=document.createElement("span");label.textContent=c.descricao;const val=document.createElement("strong");val.textContent=moeda(c.valor);const del=document.createElement("button");del.type="button";del.className="small-action delete";del.textContent="Remover";del.addEventListener("click",()=>{cenarios.splice(i,1);renderCenarios();calcularSimulacao();});row.append(label,val,del);box.append(row);});}
$("adicionarCenario").addEventListener("click",()=>{const descricao=$("cenarioDescricao").value.trim(),valor=Number($("cenarioValor").value);if(!descricao||!Number.isFinite(valor)||valor<=0){toast("Informe uma descrição e um valor válido.");return;}cenarios.push({descricao,valor});$("cenarioDescricao").value="";$("cenarioValor").value="";renderCenarios();calcularSimulacao();});


function abrirCadastroMassa(){
  $("formMassa").classList.remove("hidden"); $("painelGrupo").classList.add("hidden");
  $("massaDataInicial").value=hojeISO(); $("previaMassa").replaceChildren();
  $("filtrosPrevia").classList.add("hidden"); $("salvarMassa").disabled=false;
  $("buscarPrevia").value=""; $("filtroTipoPrevia").value="todos";
  $("filtroDataInicialPrevia").value=""; $("filtroDataFinalPrevia").value="";
  $("massaDatas").disabled=$("massaFormato").value==="parcelas";
}
$("abrirMassa").addEventListener("click",abrirCadastroMassa);
$("fecharMassa").addEventListener("click",()=>{$("formMassa").classList.add("hidden");$("painelGrupo").classList.remove("hidden");});
$("massaFormato").addEventListener("change",()=>{const parcelas=$("massaFormato").value==="parcelas";$("massaDatas").value="mensal";$("massaDatas").disabled=parcelas;});
function adicionarMes(dataISO, indice){
  const [ano,mes,dia]=dataISO.split("-").map(Number);const primeiro=new Date(ano,mes-1+indice,1);const ultimoDia=new Date(primeiro.getFullYear(),primeiro.getMonth()+1,0).getDate();const data=new Date(primeiro.getFullYear(),primeiro.getMonth(),Math.min(dia,ultimoDia));return new Date(data.getTime()-data.getTimezoneOffset()*60000).toISOString().slice(0,10);
}
function dadosMassaValidos(){
  const descricao=$("massaDescricao").value.trim(),valor=Number($("massaValor").value),qtd=Number($("massaQuantidade").value),inicio=$("massaDataInicial").value;
  if(!descricao||!Number.isFinite(valor)||valor<=0||!Number.isInteger(qtd)||qtd<1||qtd>120||!inicio){toast("Confira descrição, valor, quantidade e data inicial.");return null;}
  return {descricao,valor,qtd,inicio,formato:$("massaFormato").value,modo:$("massaDatas").value};
}
function aplicarFiltrosPrevia(){
  const termo=$("buscarPrevia").value.trim().toLocaleLowerCase("pt-BR"), tipo=$("filtroTipoPrevia").value;
  const de=$("filtroDataInicialPrevia").value, ate=$("filtroDataFinalPrevia").value;
  $("previaMassa").querySelectorAll(".preview-row").forEach(row=>{
    const texto=row.dataset.search||"", data=row.querySelector('input[type="date"]').value;
    const visivel=(!termo||texto.includes(termo))&&(tipo==="todos"||row.dataset.kind===tipo)&&(!de||data>=de)&&(!ate||data<=ate);
    row.classList.toggle("preview-filtered-out",!visivel);
  });
}
["buscarPrevia","filtroTipoPrevia","filtroDataInicialPrevia","filtroDataFinalPrevia"].forEach(id=>$(id).addEventListener(id==="buscarPrevia"?"input":"change",aplicarFiltrosPrevia));
$("gerarPrevia").addEventListener("click",()=>{
  const dados=dadosMassaValidos();if(!dados)return;
  const lista=$("previaMassa");lista.replaceChildren();
  for(let i=0;i<dados.qtd;i++){
    const row=document.createElement("label");row.className="preview-row";
    const nome=document.createElement("span");const kind=dados.formato==="parcelas"?"parcela":"independente";
    const descricaoLinha=dados.formato==="parcelas"?`${dados.descricao} — parcela ${i+1}/${dados.qtd}`:`${dados.descricao} — pagamento ${i+1}`;
    nome.textContent=descricaoLinha;
    const date=document.createElement("input");date.type="date";date.required=true;date.value=dados.modo==="mesma"?dados.inicio:adicionarMes(dados.inicio,i);date.dataset.index=String(i);
    date.addEventListener("change",aplicarFiltrosPrevia);
    row.dataset.kind=kind;row.dataset.search=`${descricaoLinha} ${i+1} ${dados.qtd}`.toLocaleLowerCase("pt-BR");
    row.append(nome,date);lista.append(row);
  }
  $("filtrosPrevia").classList.remove("hidden");aplicarFiltrosPrevia();toast("Prévia criada. Ajuste as datas se desejar; ela não é obrigatória para salvar.");
});
$("salvarMassa").addEventListener("click",async()=>{
  const dados=dadosMassaValidos();if(!dados)return;
  const datasPrevia=[...$("previaMassa").querySelectorAll('input[type="date"]')];
  const usarPrevia=datasPrevia.length===dados.qtd;
  if(usarPrevia&&datasPrevia.some(d=>!d.value)){toast("Preencha todas as datas da prévia ou gere uma nova.");return;}
  const itens=Array.from({length:dados.qtd},(_,i)=>({
    descricao:dados.formato==="parcelas"?`${dados.descricao} — parcela ${i+1}/${dados.qtd}`:`${dados.descricao} — ${i+1}`,
    valor:dados.valor,
    vencimento:usarPrevia?datasPrevia[i].value:(dados.modo==="mesma"?dados.inicio:adicionarMes(dados.inicio,i)),
    groupId:grupoAtual
  }));
  try{await pagamentoRepository.adicionarEmLote(itens);$("formMassa").classList.add("hidden");$("painelGrupo").classList.remove("hidden");await carregar();renderPagamentosGrupo();toast(`${itens.length} pagamentos adicionados.`);}catch(e){console.error(e);toast("Não foi possível salvar os pagamentos.");}
});

async function carregar(){
  try{
    [pagamentos,grupos,despesas,entradas]=await Promise.all([pagamentoRepository.buscarTodos(),grupoRepository.buscarTodos(),despesaRepository.buscarTodos(),cofreRepository.buscarTodos()]);
    $("estadoArmazenamento").textContent="Armazenamento local ativo";
    atualizarResumo();atualizarCofre();atualizarDashboard();renderGrupos();renderAvulsos();renderDespesas();calcularSimulacao();atualizarRelatorios();
    if(grupoAtual)renderPagamentosGrupo();
  }catch(e){console.error(e);$("estadoArmazenamento").textContent="Falha ao carregar dados";toast("Não foi possível carregar os dados.");}
}
$("dataAtual").textContent=new Date().toLocaleDateString("pt-BR",{weekday:"long",day:"2-digit",month:"long"});
$("entradaData").value = hojeISO();
$("dataSimulacao").value = hojeISO();

// Leitor de QR Code e códigos de barras: usa BarcodeDetector quando disponível.
let streamLeitor = null, detectorLeitor = null, frameLeitor = null, destinoLeitor = "avulso";
function pararLeitor(){
  if(frameLeitor) cancelAnimationFrame(frameLeitor); frameLeitor=null;
  if(streamLeitor){streamLeitor.getTracks().forEach(t=>t.stop());streamLeitor=null;}
  $("videoLeitor").srcObject=null;
}
function interpretarPix(codigo){
  if(!codigo || !codigo.startsWith("000201")) return {};
  const tags={}; let i=0;
  while(i+4<=codigo.length){const tag=codigo.slice(i,i+2),len=Number(codigo.slice(i+2,i+4));if(!Number.isFinite(len)||len<0)break;const val=codigo.slice(i+4,i+4+len);if(val.length!==len)break;tags[tag]=val;i+=4+len;}
  const valor=tags["54"]?Number(tags["54"]):null;
  return {descricao:tags["59"]?`Pix - ${tags["59"]}`:"",valor:Number.isFinite(valor)&&valor>0?valor:null};
}
function aplicarCodigoLido(codigo){
  codigo=(codigo||"").trim();if(!codigo){toast("Nenhum código foi informado.");return;}
  const prefix=destinoLeitor, dados=interpretarPix(codigo);
  const campoCodigo=$(prefix+"Codigo"); if(campoCodigo)campoCodigo.value=codigo;
  const campoDescricao=$(prefix+"Descricao"),campoValor=$(prefix+"Valor");
  if(dados.descricao&&campoDescricao&&!campoDescricao.value)campoDescricao.value=dados.descricao;
  if(dados.valor&&campoValor&&!campoValor.value)campoValor.value=dados.valor.toFixed(2);
  pararLeitor();$("leitorModal").classList.add("hidden");toast(dados.valor?"Código lido. Confira descrição e valor.":"Código lido e anexado. Confira/preencha os dados do pagamento.");
}
async function iniciarLeitor(destino){
  destinoLeitor=destino;$("leitorModal").classList.remove("hidden");$("codigoManual").value="";$("statusLeitor").textContent="Solicitando acesso à câmera...";
  if(!("BarcodeDetector" in window)){ $("statusLeitor").textContent="Este navegador não oferece leitura pela câmera. Você ainda pode colar ou digitar o código abaixo.";return; }
  try{
    const formatos=await BarcodeDetector.getSupportedFormats();
    const aceitos=["qr_code","itf","code_128","ean_13","ean_8","upc_a","upc_e","codabar"].filter(f=>formatos.includes(f));
    if(!aceitos.length) throw new Error("Nenhum formato de código compatível neste aparelho.");
    if(!navigator.mediaDevices?.getUserMedia) throw new Error("A câmera não está disponível neste contexto.");
    detectorLeitor=new BarcodeDetector({formats:aceitos});
    streamLeitor=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:"environment"}},audio:false});
    const video=$("videoLeitor");video.srcObject=streamLeitor;await video.play();$("statusLeitor").textContent="Câmera ativa. Centralize o QR Code ou código de barras.";
    const procurar=async()=>{if(!streamLeitor)return;try{const codigos=await detectorLeitor.detect(video);if(codigos.length){aplicarCodigoLido(codigos[0].rawValue);return;}}catch(err){console.warn("Falha na leitura",err);}frameLeitor=requestAnimationFrame(procurar);};
    procurar();
  }catch(err){console.error(err);pararLeitor();$("statusLeitor").textContent="Não foi possível abrir a câmera. Verifique a permissão ou use o campo para colar/digitar o código.";}
}
document.querySelectorAll("[data-abrir-leitor]").forEach(b=>b.addEventListener("click",()=>iniciarLeitor(b.dataset.abrirLeitor)));
function fecharLeitor(){pararLeitor();$("leitorModal").classList.add("hidden");}
$("fecharLeitor").addEventListener("click",fecharLeitor);$("cancelarLeitor").addEventListener("click",fecharLeitor);
$("usarCodigoManual").addEventListener("click",()=>aplicarCodigoLido($("codigoManual").value));
$("leitorModal").addEventListener("click",e=>{if(e.target===$("leitorModal"))fecharLeitor();});


// Personalização por aba: preferências locais, independentes e sem apagar registros.
function inicializarPersonalizacao() {
  const alvos = [
    ...document.querySelectorAll('.page-section'),
    ...document.querySelectorAll('.area-panel')
  ];
  const chave = (el, index) => el.id || `${(el.dataset.widgetLabel || 'informacao').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,'-')}-${index}`;
  document.querySelectorAll('[data-recolhivel]').forEach(el => {
    if (el.closest('details.compact-details')) return;
    const details = document.createElement('details');
    details.className = 'compact-details';
    const summary = document.createElement('summary');
    summary.textContent = el.dataset.recolhivelTitulo || 'Ver mais informações';
    const content = document.createElement('div');
    content.className = 'details-content';
    el.parentNode.insertBefore(details, el);
    details.append(summary, content);
    content.appendChild(el);
  });
  alvos.forEach((alvo, index) => {
    const itens = [...alvo.querySelectorAll('[data-personalizavel]')].filter(item => alvo.classList.contains('area-panel') || !item.closest('.area-panel'));
    const toolbar = document.createElement('div');
    toolbar.className = 'page-customize-header';
    const btn = document.createElement('button');
    btn.type = 'button'; btn.className = 'button button-quiet';
    btn.textContent = 'Personalizar';
    btn.setAttribute('aria-expanded','false');
    const panel = document.createElement('section');
    panel.className = 'customize-panel hidden';
    panel.innerHTML = '<h3>Personalizar esta aba</h3><p>Escolha o que deseja deixar visível. Seus registros não serão apagados.</p>';
    const options = document.createElement('div'); options.className = 'customize-options';
    const pageKey = alvo.id || `area-${index}`;
    itens.forEach((item, i) => {
      const id = chave(item, i);
      const prefKey = `meusPagamentos:visibilidade:${pageKey}:${id}`;
      const salvo = localStorage.getItem(prefKey);
      const visivel = salvo !== 'false';
      item.classList.toggle('personalizado-oculto', !visivel);
      const label = document.createElement('label');
      const check = document.createElement('input'); check.type='checkbox'; check.checked=visivel;
      const texto = document.createElement('span'); texto.textContent=item.dataset.widgetLabel || `Informação ${i+1}`;
      check.addEventListener('change', () => {
        item.classList.toggle('personalizado-oculto', !check.checked);
        localStorage.setItem(prefKey, String(check.checked));
      });
      label.append(check,texto); options.append(label);
    });
    panel.append(options);
    btn.addEventListener('click', () => {
      const abrir = panel.classList.contains('hidden');
      panel.classList.toggle('hidden', !abrir);
      btn.setAttribute('aria-expanded',String(abrir));
    });
    toolbar.append(btn);
    const primeiro = alvo.firstElementChild;
    if (primeiro) alvo.insertBefore(toolbar, primeiro); else alvo.append(toolbar);
    alvo.insertBefore(panel, toolbar.nextSibling);
  });
}


inicializarPersonalizacao();
carregar();