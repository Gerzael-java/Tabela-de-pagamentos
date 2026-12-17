import { criarArmazenamento } from "./storage.js";

const armazenamento = criarArmazenamento("grupos.json", "grupos");

class GrupoRepository {
  async buscarTodos() { return armazenamento.ler(); }

  async adicionar(nome) {
    const grupos = await this.buscarTodos();
    const grupo = { id: crypto.randomUUID(), nome: nome.trim(), criadoEm: new Date().toISOString() };
    grupos.push(grupo);
    await armazenamento.gravar(grupos);
    return grupo;
  }

  async atualizar(id, nome) {
    const grupos = await this.buscarTodos();
    const indice = grupos.findIndex(grupo => grupo.id === id);
    if (indice < 0) throw new Error("Grupo não encontrado.");
    grupos[indice].nome = nome.trim();
    await armazenamento.gravar(grupos);
    return grupos[indice];
  }

  async excluir(id) {
    const grupos = await this.buscarTodos();
    await armazenamento.gravar(grupos.filter(grupo => grupo.id !== id));
  }
}

export default new GrupoRepository();