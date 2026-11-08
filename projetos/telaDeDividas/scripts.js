const formulario = document.getElementById("formPagamento");

formulario.addEventListener("submit", function(event) {

    event.preventDefault();

    // Capturar os dados
    const descricao = document.getElementById("descricao").value;
    const valor = Number(document.getElementById("valor").value);
    const vencimento = document.getElementById("vencimento").value;
    const status = document.getElementById("status").value;

    // Criar o pagamento
    const pagamento = document.createElement("li");

    const informacoes = document.createElement("span");

    informacoes.textContent =
        `${descricao} - R$ ${valor.toFixed(2)} | Vencimento: ${vencimento}`;

    // Botão de excluir
    const excluir = document.createElement("button");

    excluir.textContent = "Excluir";

    excluir.addEventListener("click", function() {
        pagamento.remove();
    });

    pagamento.appendChild(informacoes);
    pagamento.appendChild(excluir);

    // Identificar em qual lista adicionar
    const hoje = new Date();
    hoje.setHours(0, 0, 0, 0);

    const dataVencimento = new Date(vencimento + "T00:00:00");

    if (status === "pago") {

        document.getElementById("listaPagos").appendChild(pagamento);

    } else if (dataVencimento < hoje) {

        document.getElementById("listaVencidas").appendChild(pagamento);

    } else {

        document.getElementById("listaPendentes").appendChild(pagamento);

    }

    // Limpar os campos
    formulario.reset();

});