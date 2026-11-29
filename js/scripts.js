import pagamentoRepository from "./repositories/pagamentoRepository.js";

const $ = id => document.getElementById(id);
const formulario = $("formPagamento");
const lista = $("listaPagamentos");
let pagamentos = [];
let filtroAtual = "todos";
let temporizadorToast;

const moeda = valor => Number(valor).toLocaleString("pt-BR", {
  style: "currency", currency: "BRL"
});

function dataLocalISO() {
  const agora = new Date();
  const local = new Date(agora.getTime() - agora.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 10);
}

function formatarData(data) {
  if (!data) return "";
  return new Date(`${data}T00:00:00`).toLocaleDateString("pt-BR");
}

function situacao(pagamento) {
  if (pagamento.status === "pago") return "pago";
  return pagamento.vencimento < dataLocalISO() ? "vencido" : "pendente";
}

function mostrarMensagem(texto) {
  const toast = $("mensagem");
  toast.textContent = texto;
  toast.classList.add("show");
  clearTimeout(temporizadorToast);
  temporizadorToast = setTimeout(() => toast.classList.remove("show"), 2600);
}

function abrirFormulario(pagamento = null) {
  formulario.classList.remove("hidden");
  $("tituloFormulario").textContent = pagamento ? "Editar pagamento" : "Novo pagamento";
  $("pagamentoId").value = pagamento?.id || "";
  $("descricao").value = pagamento?.descricao || "";
  $("valor").value = pagamento?.valor ?? "";
  $("vencimento").value = pagamento?.vencimento || "";
  $("status").value = pagamento?.status || "pendente";
  $("salvarPagamento").textContent = pagamento ? "Salvar alterações" : "Salvar pagamento";
  $("descricao").focus();
}

function fecharFormulario() {
  formulario.reset();
  $("pagamentoId").value = "";
  formulario.classList.add("hidden");
}

function criarElementoPagamento(pagamento) {
  const estado = situacao(pagamento);
  const item = document.createElement("article");
  item.className = "payment-item";

  const principal = document.createElement("div");
  principal.className = "payment-main";

  const titulo = document.createElement("div");
  titulo.className = "payment-title";
  titulo.textContent = pagamento.descricao;

  const meta = document.createElement("div");
  meta.className = "payment-meta";
  meta.textContent = `Vencimento: ${formatarData(pagamento.vencimento)}`;

  principal.append(titulo, meta);

  const lado = document.createElement("div");
  lado.className = "payment-right";

  const valor = document.createElement("strong");
  valor.className = "payment-value";
  valor.textContent = moeda(pagamento.valor);

  const etiqueta = document.createElement("span");
  etiqueta.className = `status status-${estado}`;
  etiqueta.textContent = estado === "vencido" ? "Vencido" :
    estado === "pago" ? "Pago" : "Pendente";

  const acoes = document.createElement("div");
  acoes.className = "item-actions";

  if (pagamento.status !== "pago") {
    const pagar = document.createElement("button");
    pagar.type = "button";
    pagar.className = "small-action";
    pagar.textContent = "Marcar pago";
    pagar.addEventListener("click", () => alterarStatus(pagamento, "pago"));
    acoes.append(pagar);
  } else {
    const reabrir = document.createElement("button");
    reabrir.type = "button";
    reabrir.className = "small-action";
    reabrir.textContent = "Reabrir";
    reabrir.addEventListener("click", () => alterarStatus(pagamento, "pendente"));
    acoes.append(reabrir);
  }

  const editar = document.createElement("button");
  editar.type = "button";
  editar.className = "small-action";
  editar.textContent = "Editar";
  editar.addEventListener("click", () => abrirFormulario(pagamento));

  const excluir = document.createElement("button");
  excluir.type = "button";
  excluir.className = "small-action delete";
  excluir.textContent = "Excluir";
  excluir.addEventListener("click", () => excluirPagamento(pagamento));

  acoes.append(editar, excluir);
  lado.append(valor, etiqueta, acoes);
  item.append(principal, lado);
  return item;
}

function atualizarResumo() {
  const total = pagamentos.reduce((soma, item) => soma + Number(item.valor), 0);
  const pendentes = pagamentos.filter(item => situacao(item) === "pendente");
  const vencidos = pagamentos.filter(item => situacao(item) === "vencido");
  const pagos = pagamentos.filter(item => situacao(item) === "pago");

  $("totalCadastrado").textContent = moeda(total);
  $("totalPendente").textContent = moeda(pendentes.reduce((s, p) => s + Number(p.valor), 0));
  $("totalVencido").textContent = moeda(vencidos.reduce((s, p) => s + Number(p.valor), 0));
  $("totalPago").textContent = moeda(pagos.reduce((s, p) => s + Number(p.valor), 0));
  $("qtdPendente").textContent = `${pendentes.length} pagamento(s)`;
  $("qtdVencido").textContent = `${vencidos.length} pagamento(s)`;
  $("qtdPago").textContent = `${pagos.length} pagamento(s)`;
}

function renderizar() {
  atualizarResumo();
  const termo = $("busca").value.trim().toLocaleLowerCase("pt-BR");
  const filtrados = pagamentos.filter(item => {
    const estado = situacao(item);
    const combinaFiltro = filtroAtual === "todos" || filtroAtual === estado;
    const combinaBusca = item.descricao.toLocaleLowerCase("pt-BR").includes(termo);
    return combinaFiltro && combinaBusca;
  }).sort((a, b) => a.vencimento.localeCompare(b.vencimento));

  lista.replaceChildren();

  if (filtrados.length === 0) {
    const vazio = document.createElement("div");
    vazio.className = "empty-state";
    const icone = document.createElement("span");
    icone.className = "empty-icon";
    icone.textContent = "▤";
    const titulo = document.createElement("strong");
    titulo.textContent = pagamentos.length ? "Nenhum resultado encontrado" : "Nenhum pagamento cadastrado";
    const texto = document.createElement("p");
    texto.textContent = pagamentos.length ? "Tente mudar o filtro ou a busca." : "Use “Adicionar” para incluir seu primeiro pagamento.";
    vazio.append(icone, titulo, texto);
    lista.append(vazio);
    return;
  }

  filtrados.forEach(item => lista.append(criarElementoPagamento(item)));
}

async function carregar() {
  try {
    pagamentos = await pagamentoRepository.buscarTodos();
    $("estadoArmazenamento").textContent = "Armazenamento local ativo";
    renderizar();
  } catch (erro) {
    console.error(erro);
    $("estadoArmazenamento").textContent = "Falha ao carregar dados";
    mostrarMensagem("Não foi possível carregar os pagamentos.");
  }
}

async function alterarStatus(pagamento, status) {
  try {
    await pagamentoRepository.atualizar(pagamento.id, { ...pagamento, status });
    await carregar();
    mostrarMensagem(status === "pago" ? "Pagamento marcado como pago." : "Pagamento reaberto.");
  } catch (erro) {
    console.error(erro);
    mostrarMensagem("Não foi possível atualizar o pagamento.");
  }
}

async function excluirPagamento(pagamento) {
  if (!confirm(`Deseja excluir "${pagamento.descricao}"?`)) return;
  try {
    await pagamentoRepository.excluir(pagamento.id);
    await carregar();
    mostrarMensagem("Pagamento excluído.");
  } catch (erro) {
    console.error(erro);
    mostrarMensagem("Não foi possível excluir o pagamento.");
  }
}

formulario.addEventListener("submit", async event => {
  event.preventDefault();

  const dados = {
    descricao: $("descricao").value,
    valor: Number($("valor").value),
    vencimento: $("vencimento").value,
    status: $("status").value
  };

  if (!dados.descricao.trim() || !Number.isFinite(dados.valor) ||
      dados.valor <= 0 || !dados.vencimento) {
    mostrarMensagem("Confira os dados informados.");
    return;
  }

  try {
    const id = $("pagamentoId").value;
    if (id) {
      await pagamentoRepository.atualizar(id, dados);
      mostrarMensagem("Pagamento atualizado.");
    } else {
      await pagamentoRepository.adicionar(dados);
      mostrarMensagem("Pagamento adicionado.");
    }
    fecharFormulario();
    await carregar();
  } catch (erro) {
    console.error(erro);
    mostrarMensagem("Não foi possível salvar o pagamento.");
  }
});

$("abrirFormulario").addEventListener("click", () => abrirFormulario());
$("fecharFormulario").addEventListener("click", fecharFormulario);
$("cancelarFormulario").addEventListener("click", fecharFormulario);
$("busca").addEventListener("input", renderizar);

document.querySelectorAll(".filter-tab").forEach(botao => {
  botao.addEventListener("click", () => {
    filtroAtual = botao.dataset.filtro;
    document.querySelectorAll(".filter-tab").forEach(item => item.classList.remove("active"));
    botao.classList.add("active");
    renderizar();
  });
});

$("dataAtual").textContent = new Date().toLocaleDateString("pt-BR", {
  weekday: "long", day: "2-digit", month: "long"
});

carregar();
