import { Capacitor } from "@capacitor/core";
import { Filesystem, Directory, Encoding } from "@capacitor/filesystem";

// Camada comum de persistência: arquivo JSON no Android e localStorage na web.
export function criarArmazenamento(nomeArquivo, chaveWeb) {
  return {
    async ler() {
      if (!Capacitor.isNativePlatform()) {
        return JSON.parse(localStorage.getItem(chaveWeb) || "[]");
      }

      try {
        const resultado = await Filesystem.readFile({
          path: nomeArquivo,
          directory: Directory.Data,
          encoding: Encoding.UTF8
        });
        const dados = JSON.parse(resultado.data || "[]");
        if (!Array.isArray(dados)) throw new Error(`Formato inválido em ${nomeArquivo}`);
        return dados;
      } catch (erro) {
        // O código abaixo identifica arquivo inexistente no plugin Capacitor Filesystem.
        if (erro?.code === "OS-PLUG-FILE-0008" || /does not exist|not found/i.test(erro?.message || "")) {
          await this.gravar([]);
          return [];
        }
        throw erro;
      }
    },

    async gravar(dados) {
      const json = JSON.stringify(dados, null, 2);
      if (!Capacitor.isNativePlatform()) {
        localStorage.setItem(chaveWeb, json);
        return;
      }
      await Filesystem.writeFile({
        path: nomeArquivo,
        data: json,
        directory: Directory.Data,
        encoding: Encoding.UTF8,
        recursive: true
      });
    }
  };
}