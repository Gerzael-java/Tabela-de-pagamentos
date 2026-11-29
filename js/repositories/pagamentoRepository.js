import { Capacitor } from "@capacitor/core";
import { Filesystem, Directory, Encoding } from "@capacitor/filesystem";

const ARQUIVO = "pagamentos.json";
const CHAVE_WEB = "pagamentos";

class PagamentoRepository {
  async buscarTodos() {
    if (Capacitor.isNativePlatform()) {
      const resultado = await Filesystem.exists({
        path: ARQUIVO,
        directory: Directory.Data
      });

      if (!resultado.exists) {
        await this.salvarTodos([]);
        return [];
      }

      const arquivo = await Filesystem.readFile({
        path: ARQUIVO,
        directory: Directory.Data,
        encoding: Encoding.UTF8
      });

      return JSON.parse(arquivo.data || "[]");
    }

    return JSON.parse(localStorage.getItem(CHAVE_WEB) || "[]");
  }

  async salvarTodos(pagamentos) {
    const json = JSON.stringify(pagamentos, null, 2);

    if (Capacitor.isNativePlatform()) {
      await Filesystem.writeFile({
        path: ARQUIVO,
        data: json,
        directory: Directory.Data,
        encoding: Encoding.UTF8
      });
    } else {
      localStorage.setItem(CHAVE_WEB, json);
    }
  }

  async adicionar(dados) {
    const pagamentos = await this.buscarTodos();
    const pagamento = {
      id: crypto.randomUUID(),
      descricao: dados.descricao.trim(),
      valor: Number(dados.valor),
      vencimento: dados.vencimento,
      status: dados.status,
      criadoEm: new Date().toISOString()
    };

    pagamentos.push(pagamento);
    await this.salvarTodos(pagamentos);
    return pagamento;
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
      status: dados.status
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
