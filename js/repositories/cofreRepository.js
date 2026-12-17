import { criarArmazenamento } from "./storage.js";

// Entradas do cofre: arquivo JSON no Android e localStorage no navegador.
const armazenamento = criarArmazenamento("cofre.json", "cofre");

class CofreRepository {
  async buscarTodos() { return armazenamento.ler(); }

  async adicionar(dados) {
    const entradas = await this.buscarTodos();
    const entrada = {
      id: crypto.randomUUID(),
      descricao: dados.descricao.trim(),
      valor: Number(dados.valor),
      tipo: dados.tipo === "alternativo" ? "alternativo" : "fixo",
      situacao: dados.situacao === "previsto" ? "previsto" : "recebido",
      data: dados.data,
      criadoEm: new Date().toISOString()
    };
    entradas.push(entrada);
    await armazenamento.gravar(entradas);
    return entrada;
  }

  async atualizar(id, dados) {
    const entradas = await this.buscarTodos();
    const indice = entradas.findIndex(item => item.id === id);
    if (indice < 0) throw new Error("Entrada não encontrada.");
    entradas[indice] = {
      ...entradas[indice],
      descricao: dados.descricao.trim(),
      valor: Number(dados.valor),
      tipo: dados.tipo === "alternativo" ? "alternativo" : "fixo",
      situacao: dados.situacao === "previsto" ? "previsto" : "recebido",
      data: dados.data
    };
    await armazenamento.gravar(entradas);
    return entradas[indice];
  }

  async excluir(id) {
    const entradas = await this.buscarTodos();
    await armazenamento.gravar(entradas.filter(item => item.id !== id));
  }
}

export default new CofreRepository();
