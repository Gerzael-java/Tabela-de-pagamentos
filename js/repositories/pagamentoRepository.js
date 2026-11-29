
import { Capacitor } from "@capacitor/core";
import { Filesystem, Directory, Encoding } from "@capacitor/filesystem";

const ARQUIVO = "pagamentos.json";
const CHAVE_WEB = "pagamentos";

class PagamentoRepository {
  async buscarTodos() {
    if (Capacitor.isNativePlatform()) {
      try {
        // Verifica se o arquivo já existe no armazenamento privado.
        await Filesystem.stat({
          path: ARQUIVO,
          directory: Directory.Data
        });
      } catch (erro) {
        // Se o arquivo ainda não existe, cria um arquivo vazio.
        if (erro?.code === "OS-PLUG-FILE-0008") {
          await this.salvarTodos([]);
          return [];
        }

        // Outros erros precisam ser informados, não ignorados.
        throw erro;
      }

      const arquivo = await Filesystem.readFile({
        path: ARQUIVO,
        directory: Directory.Data,
        encoding: Encoding.UTF8
      });

      const pagamentos = JSON.parse(arquivo.data || "[]");

      if (!Array.isArray(pagamentos)) {
        throw new Error("O arquivo de pagamentos possui formato inválido.");
      }

      return pagamentos;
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
        encoding: Encoding.UTF8,
        recursive: true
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

    if (indice < 0) {
      throw new Error("Pagamento não encontrado.");
    }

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

    await this.salvarTodos(
      pagamentos.filter(item => item.id !== id)
    );
  }
}

export default new PagamentoRepository();
