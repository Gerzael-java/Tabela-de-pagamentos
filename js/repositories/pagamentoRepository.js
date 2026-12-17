import { criarArmazenamento } from "./storage.js";

const armazenamento = criarArmazenamento("pagamentos.json", "pagamentos");

class PagamentoRepository {
  async buscarTodos() {
    return armazenamento.ler();
  }

  async salvarTodos(pagamentos) {
    return armazenamento.gravar(pagamentos);
  }

  async adicionar(dados) {
    const pagamentos = await this.buscarTodos();
    const pagamento = {
      id: crypto.randomUUID(),
      descricao: dados.descricao.trim(),
      valor: Number(dados.valor),
      vencimento: dados.vencimento,
      status: dados.status || "pendente",
      groupId: dados.groupId || null,
      codigo: dados.codigo || "",
      tipo: dados.groupId ? "compromisso" : "avulso",
      criadoEm: new Date().toISOString()
    };
    pagamentos.push(pagamento);
    await this.salvarTodos(pagamentos);
    return pagamento;
  }

  async adicionarEmLote(lista) {
    const pagamentos = await this.buscarTodos();
    const novos = lista.map(dados => ({
      id: crypto.randomUUID(),
      descricao: dados.descricao.trim(),
      valor: Number(dados.valor),
      vencimento: dados.vencimento,
      status: "pendente",
      groupId: dados.groupId,
      tipo: "compromisso",
      criadoEm: new Date().toISOString()
    }));
    await this.salvarTodos([...pagamentos, ...novos]);
    return novos;
  }

  async atualizar(id, dados) {
    const pagamentos = await this.buscarTodos();
    const indice = pagamentos.findIndex(item => item.id === id);
    if (indice < 0) throw new Error("Pagamento não encontrado.");
    pagamentos[indice] = {
      ...pagamentos[indice],
      descricao: dados.descricao.trim(),
      valor: Number(dados.valor),
      vencimento: dados.vencimento,
      status: dados.status,
      codigo: dados.codigo ?? pagamentos[indice].codigo ?? ""
    };
    await this.salvarTodos(pagamentos);
    return pagamentos[indice];
  }

  async excluir(id) {
    const pagamentos = await this.buscarTodos();
    await this.salvarTodos(pagamentos.filter(item => item.id !== id));
  }
}

export default new PagamentoRepository();