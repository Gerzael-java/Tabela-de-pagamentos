import pagamentoRepository from "./repositories/pagamentoRepository.js";
import grupoRepository from "./repositories/grupoRepository.js";
import despesaRepository from "./repositories/despesaRepository.js";

const $ = id => document.getElementById(id);
let pagamentos = [], grupos = [], despesas = [];
let grupoAtual = null, filtroGrupo = "todos", filtroAvulso = "todos", toastTimer;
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

function alternarArea(area) {
  document.querySelectorAll(".main-tab").forEach(b=>b.classList.toggle("active", b.dataset.area===area));
  $("areaCompromissos").classList.toggle("hidden", area!=="compromissos");
  $("areaAvulsos").classList.toggle("hidden", area!=="avulsos");
  $("areaCotidiano").classList.toggle("hidden", area!=="cotidiano");
  $("formMassa").classList.add("hidden");
}
document.querySelectorAll(".main-tab").forEach(b=>b.addEventListener("click",()=>alternarArea(b.dataset.area)));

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
  $("formPagamentoGrupo").classList.remove("hidden");$("pagamentoGrupoId").value=p?.id||"";$("tituloPagamentoGrupo").textContent=p?"Editar pagamento":"Novo pagamento";$("grupoDescricao").value=p?.descricao||"";$("grupoValor").value=p?.valor??"";$("grupoVencimento").value=p?.vencimento||hojeISO();$("grupoStatus").value=p?.status||"pendente";$("grupoDescricao").focus();
}
function fecharFormPagamento(){$("formPagamentoGrupo").reset();$("pagamentoGrupoId").value="";$("formPagamentoGrupo").classList.add("hidden");}
$("abrirPagamentoGrupo").addEventListener("click",()=>abrirFormPagamento());$("fecharPagamentoGrupo").addEventListener("click",fecharFormPagamento);$("cancelarPagamentoGrupo").addEventListener("click",fecharFormPagamento);
$("formPagamentoGrupo").addEventListener("submit",async e=>{e.preventDefault();const dados={descricao:$("grupoDescricao").value,valor:Number($("grupoValor").value),vencimento:$("grupoVencimento").value,status:$("grupoStatus").value,groupId:grupoAtual};try{const id=$("pagamentoGrupoId").value;if(id)await pagamentoRepository.atualizar(id,dados);else await pagamentoRepository.adicionar(dados);fecharFormPagamento();await carregar();renderPagamentosGrupo();toast("Pagamento salvo.");}catch(err){console.error(err);toast("Não foi possível salvar.");}});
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
function abrirFormAvulso(p=null){$("formAvulso").classList.remove("hidden");$("avulsoId").value=p?.id||"";$("tituloAvulso").textContent=p?"Editar pagamento":"Novo pagamento";$("avulsoDescricao").value=p?.descricao||"";$("avulsoValor").value=p?.valor??"";$("avulsoVencimento").value=p?.vencimento||hojeISO();$("avulsoStatus").value=p?.status||"pendente";$("avulsoDescricao").focus();}
function fecharFormAvulso(){$("formAvulso").reset();$("avulsoId").value="";$("formAvulso").classList.add("hidden");}
$("abrirAvulso").addEventListener("click",()=>abrirFormAvulso());$("fecharAvulso").addEventListener("click",fecharFormAvulso);$("cancelarAvulso").addEventListener("click",fecharFormAvulso);$("buscaAvulso").addEventListener("input",renderAvulsos);
document.querySelectorAll("[data-filtro-avulso]").forEach(b=>b.addEventListener("click",()=>{filtroAvulso=b.dataset.filtroAvulso;document.querySelectorAll("[data-filtro-avulso]").forEach(x=>x.classList.toggle("active",x===b));renderAvulsos();}));
$("formAvulso").addEventListener("submit",async e=>{e.preventDefault();const dados={descricao:$("avulsoDescricao").value,valor:Number($("avulsoValor").value),vencimento:$("avulsoVencimento").value,status:$("avulsoStatus").value};try{const id=$("avulsoId").value;if(id)await pagamentoRepository.atualizar(id,dados);else await pagamentoRepository.adicionar(dados);fecharFormAvulso();await carregar();toast("Pagamento salvo.");}catch(err){console.error(err);toast("Não foi possível salvar.");}});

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

function abrirCadastroMassa(){$("formMassa").classList.remove("hidden");$("painelGrupo").classList.add("hidden");$("massaDataInicial").value=hojeISO();$("previaMassa").replaceChildren();$("salvarMassa").disabled=true;$("massaDatas").disabled=$("massaFormato").value==="parcelas";}
$("abrirMassa").addEventListener("click",abrirCadastroMassa);$("fecharMassa").addEventListener("click",()=>{$("formMassa").classList.add("hidden");$("painelGrupo").classList.remove("hidden");});
$("massaFormato").addEventListener("change",()=>{const parcelas=$("massaFormato").value==="parcelas";$("massaDatas").value="mensal";$("massaDatas").disabled=parcelas;});
function adicionarMes(dataISO, indice){
  const [ano,mes,dia]=dataISO.split("-").map(Number);const primeiro=new Date(ano,mes-1+indice,1);const ultimoDia=new Date(primeiro.getFullYear(),primeiro.getMonth()+1,0).getDate();const data=new Date(primeiro.getFullYear(),primeiro.getMonth(),Math.min(dia,ultimoDia));return new Date(data.getTime()-data.getTimezoneOffset()*60000).toISOString().slice(0,10);
}
$("gerarPrevia").addEventListener("click",()=>{
  const descricao=$("massaDescricao").value.trim(),valor=Number($("massaValor").value),qtd=Number($("massaQuantidade").value),inicio=$("massaDataInicial").value,modo=$("massaDatas").value;
  if(!descricao||!Number.isFinite(valor)||valor<=0||!Number.isInteger(qtd)||qtd<1||qtd>120||!inicio){toast("Confira os dados do cadastro em massa.");return;}
  const lista=$("previaMassa");lista.replaceChildren();
  for(let i=0;i<qtd;i++){
    const row=document.createElement("label");row.className="preview-row";const nome=document.createElement("span");nome.textContent=`${descricao} ${$("massaFormato").value==="parcelas"?`— parcela ${i+1}/${qtd}`:`— pagamento ${i+1}`}`;
    const date=document.createElement("input");date.type="date";date.required=true;date.value=modo==="mesma"?inicio:adicionarMes(inicio,i);date.dataset.index=String(i);row.append(nome,date);lista.append(row);
  }
  $("salvarMassa").disabled=false;toast("Prévia gerada. Revise as datas antes de salvar.");
});
$("salvarMassa").addEventListener("click",async()=>{
  const datas=[...$("previaMassa").querySelectorAll('input[type="date"]')];if(!datas.length||datas.some(d=>!d.value)){toast("Revise todas as datas.");return;}
  const descricao=$("massaDescricao").value.trim(),valor=Number($("massaValor").value);
  const itens=datas.map((d,i)=>({descricao:$("massaFormato").value==="parcelas"?`${descricao} — parcela ${i+1}/${datas.length}`:`${descricao} — ${i+1}`,valor,vencimento:d.value,groupId:grupoAtual}));
  try{await pagamentoRepository.adicionarEmLote(itens);$("formMassa").classList.add("hidden");$("painelGrupo").classList.remove("hidden");await carregar();renderPagamentosGrupo();toast(`${itens.length} pagamentos adicionados.`);}catch(e){console.error(e);toast("Não foi possível salvar os pagamentos.");}
});

async function carregar(){
  try{
    [pagamentos,grupos,despesas]=await Promise.all([pagamentoRepository.buscarTodos(),grupoRepository.buscarTodos(),despesaRepository.buscarTodos()]);
    $("estadoArmazenamento").textContent="Armazenamento local ativo";
    atualizarResumo();renderGrupos();renderAvulsos();renderDespesas();
    if(grupoAtual)renderPagamentosGrupo();
  }catch(e){console.error(e);$("estadoArmazenamento").textContent="Falha ao carregar dados";toast("Não foi possível carregar os dados.");}
}
$("dataAtual").textContent=new Date().toLocaleDateString("pt-BR",{weekday:"long",day:"2-digit",month:"long"});
carregar();