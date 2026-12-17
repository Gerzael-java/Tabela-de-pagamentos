import { criarArmazenamento } from "./storage.js";

const armazenamento = criarArmazenamento("despesas.json", "despesas");

class DespesaRepository {
  async buscarTodos() { return armazenamento.ler(); }

  async adicionar(dados) {
    const despesas = await this.buscarTodos();
    const despesa = {
      id: crypto.randomUUID(),
      descricao: dados.descricao.trim(),
      valor: Number(dados.valor),
      data: dados.data,
      categoria: dados.categoria,
      status: dados.status || "pago",
      criadoEm: new Date().toISOString()
    };
    despesas.push(despesa);
    await armazenamento.gravar(despesas);
    return despesa;
  }

  async atualizar(id, dados) {
    const despesas = await this.buscarTodos();
    const indice = despesas.findIndex(item => item.id === id);
    if (indice < 0) throw new Error("Despesa não encontrada.");
    despesas[indice] = { ...despesas[indice], ...dados, descricao: dados.descricao.trim(), valor: Number(dados.valor) };
    await armazenamento.gravar(despesas);
    return despesas[indice];
  }

  async excluir(id) {
    const despesas = await this.buscarTodos();
    await armazenamento.gravar(despesas.filter(item => item.id !== id));
  }
}

export default new DespesaRepository();