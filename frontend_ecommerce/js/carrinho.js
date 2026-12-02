let carrinho = null, itens = [], enderecos = [], cupomSelecionado = null, descontoAtual = 0;
const user = usuarioLogado();
const areaItens = document.getElementById('itensCarrinho');

async function iniciarCarrinho() {
  try {
    carrinho = await api(`/usuarios/${user.codUsuario}/carrinhos`);
    localStorage.setItem('carrinhoId', carrinho.codCarrinho);
    await Promise.all([carregarItens(), carregarEnderecos()]);
  } catch (err) {
    if (err.status === 404) {
      // não existe carrinho ativo: está só vazio
      areaItens.innerHTML = '<div class="empty">Seu carrinho está vazio. <a href="loja.html">Voltar para a loja</a></div>';
    } else {
      mensagem(document.getElementById('cartMsg'), err.message, true);
    }
    atualizarResumo();
  }
}
async function carregarItens() {
  // Itens do carrinho (consulta simples) + produtos (mesma chamada da loja), juntados aqui.
  // Não depende do endpoint /completo nem dos aliases das associações do Sequelize.
  const [lista, produtos] = await Promise.all([
    api(`/carrinhos/${carrinho.codCarrinho}/itens`),
    api('/produtos')
  ]);
  const porId = new Map(produtos.map(p => [Number(p.codProduto), p]));
  itens = lista.map(i => ({ ...i, produtoDoItemCarrinho: porId.get(Number(i.idProduto)) || {} }));
  renderizarItens();
  atualizarResumo();
}
function produtoDo(item) { return item.produtoDoItemCarrinho || {}; }
function renderizarItens() {
  areaItens.innerHTML = '';
  if (!itens.length) {
    areaItens.innerHTML = '<div class="empty">Seu carrinho está vazio. <a href="loja.html">Escolher produtos</a></div>';
    return;
  }
  itens.forEach(item => {
    const p = produtoDo(item);
    const imagem = imagemDoProduto(p);
    const linha = document.createElement('div');
    linha.className = 'cart-item';
    linha.innerHTML = `
      <div class="cart-thumb">${imagem ? `<img src="${escapar(imagem)}" alt="${escapar(p.nomeProduto)}" style="width:100%;height:100%;object-fit:cover;border-radius:10px">` : '♫'}</div>
      <div><h3>${escapar(p.nomeProduto || `Produto ${item.idProduto}`)}</h3>
      <p>${moeda(item.precoUnitario)} cada</p>
      <div class="quantity">
        <button type="button" data-action="menos">−</button><strong>${item.quantidade}</strong><button type="button" data-action="mais">+</button>
      </div>
      <button class="remove" type="button">Remover</button></div>
      <strong>${moeda(Number(item.precoUnitario) * Number(item.quantidade))}</strong>`;
    fallbackImagem(linha);
    linha.querySelector('[data-action="menos"]').onclick = () => alterarQuantidade(item, Number(item.quantidade) - 1);
    linha.querySelector('[data-action="mais"]').onclick = () => alterarQuantidade(item, Number(item.quantidade) + 1);
    linha.querySelector('.remove').onclick = () => removerItem(item);
    areaItens.appendChild(linha);
  });
}
function calcularSubtotal() {
  return itens.reduce((s, i) => s + Number(i.precoUnitario) * Number(i.quantidade), 0);
}
// Recalcula o desconto estimado (o valor final é calculado pelo servidor ao finalizar)
function recalcularDesconto() {
  if (!cupomSelecionado) { descontoAtual = 0; return; }
  const subtotal = calcularSubtotal();
  const bruto = cupomSelecionado.tipoDesconto === 'PERCENTUAL'
    ? subtotal * Number(cupomSelecionado.valorDesconto) / 100
    : Number(cupomSelecionado.valorDesconto);
  descontoAtual = Math.min(subtotal, Math.max(0, bruto));
}
async function alterarQuantidade(item, quantidade) {
  try {
    if (quantidade < 1) return removerItem(item);
    await api(`/itens-carrinho/${item.codItemCarrinho}`, { method: 'PUT', body: JSON.stringify({ quantidade }) });
    mensagem(document.getElementById('cartMsg'), '');
    await carregarItens();
  } catch (err) { mensagem(document.getElementById('cartMsg'), err.message, true); }
}
async function removerItem(item) {
  try {
    await api(`/itens-carrinho/${item.codItemCarrinho}`, { method: 'DELETE' });
    mensagem(document.getElementById('cartMsg'), '');
    await carregarItens();
  } catch (err) { mensagem(document.getElementById('cartMsg'), err.message, true); }
}
function atualizarResumo() {
  recalcularDesconto();
  const subtotal = calcularSubtotal();
  document.getElementById('subtotal').textContent = moeda(subtotal);
  document.getElementById('desconto').textContent = moeda(descontoAtual);
  document.getElementById('total').textContent = moeda(Math.max(0, subtotal - descontoAtual));
}
document.getElementById('aplicarCupom').onclick = async () => {
  const codigo = document.getElementById('codigoCupom').value.trim();
  try {
    if (!codigo) throw new Error('Digite o código do cupom.');
    const cupom = await api(`/cupons/codigo/${encodeURIComponent(codigo)}`);
    if (cupom.ativo === false) throw new Error('Este cupom está inativo.');
    if (cupom.dataValidade && new Date(cupom.dataValidade) < new Date(new Date().toDateString())) throw new Error('Este cupom está vencido.');
    cupomSelecionado = cupom;
    atualizarResumo();
    mensagem(document.getElementById('cupomMsg'), `Cupom ${cupom.codigoCupom} aplicado!`);
  } catch (err) {
    cupomSelecionado = null; atualizarResumo();
    mensagem(document.getElementById('cupomMsg'), err.status === 404 ? 'Cupom não encontrado.' : err.message, true);
  }
};
async function carregarEnderecos() {
  enderecos = await api(`/usuarios/${user.codUsuario}/enderecos`);
  renderizarEnderecos();
}
function renderizarEnderecos() {
  const area = document.getElementById('enderecos');
  area.innerHTML = '';
  if (!enderecos.length) { area.innerHTML = '<p class="muted tiny">Cadastre um endereço para finalizar o pedido.</p>'; return; }
  enderecos.forEach((e, i) => {
    const label = document.createElement('label');
    label.className = 'address-option';
    label.innerHTML = `<input type="radio" name="endereco" value="${e.codEndereco}" ${i === 0 ? 'checked' : ''}>
      <span><strong>${escapar(e.logradouro || e.rua || 'Endereço')}${e.numero ? ', ' + escapar(e.numero) : ''}</strong><br>
      ${escapar(e.bairro || '')} ${escapar(e.cidade || '')} - ${escapar(e.estado || '')}<br><small>CEP: ${escapar(e.cep || '')}</small></span>`;
    area.appendChild(label);
  });
}
document.getElementById('mostrarEndereco').onclick = () => document.getElementById('formEndereco').classList.toggle('hidden');
document.getElementById('formEndereco').onsubmit = async e => {
  e.preventDefault();
  const endereco = {
    idUsuario: user.codUsuario,
    cep: document.getElementById('cep').value.trim(),
    logradouro: document.getElementById('logradouro').value.trim(),
    numero: document.getElementById('numero').value.trim(),
    complemento: document.getElementById('complemento').value.trim(),
    bairro: document.getElementById('bairro').value.trim(),
    cidade: document.getElementById('cidade').value.trim(),
    estado: document.getElementById('estado').value.trim().toUpperCase()
  };
  try {
    await api('/enderecos', { method: 'POST', body: JSON.stringify(endereco) });
    e.target.reset(); e.target.classList.add('hidden');
    await carregarEnderecos();
    mensagem(document.getElementById('cartMsg'), 'Endereço salvo!');
  } catch (err) { mensagem(document.getElementById('cartMsg'), err.message, true); }
};
document.getElementById('finalizar').onclick = async (evento) => {
  const botao = evento.currentTarget;
  const msg = document.getElementById('cartMsg');
  if (botao.disabled) return;
  try {
    if (!itens.length) throw new Error('Adicione produtos ao carrinho antes de finalizar.');
    const enderecoSelecionado = document.querySelector('input[name="endereco"]:checked');
    if (!enderecoSelecionado) throw new Error('Cadastre e selecione um endereço de entrega.');

    botao.disabled = true; // evita pedido duplicado por clique duplo
    mensagem(msg, 'Finalizando pedido...');

    // O servidor calcula preços, total e desconto (só enviamos o que o cliente escolheu)
    const criado = await api('/pedidos', { method: 'POST', body: JSON.stringify({
      idUsuario: user.codUsuario,
      idEndereco: Number(enderecoSelecionado.value),
      codigoCupom: cupomSelecionado ? cupomSelecionado.codigoCupom : undefined,
      itens: itens.map(i => ({ idProduto: i.idProduto, quantidade: Number(i.quantidade) }))
    })});
    const pedido = criado.pedido;

    // O pedido JÁ existe a partir daqui: se um passo falhar, NÃO podemos recriar o pedido.
    const avisos = [];
    const passos = [
      ['pagamento', () => api('/pagamentos', { method: 'POST', body: JSON.stringify({
        idPedido: pedido.codPedido,
        formaPagamento: document.getElementById('formaPagamento').value,
        valorPago: Number(pedido.valorTotal)
      })})],
      ['entrega', () => api('/entregas', { method: 'POST', body: JSON.stringify({
        idPedido: pedido.codPedido, transportadora: 'A definir', codigoRastreio: null
      })})],
      ['carrinho', () => api(`/carrinhos/${carrinho.codCarrinho}`, { method: 'PUT', body: JSON.stringify({ status: 'FINALIZADO' }) })]
    ];
    for (const [nome, executar] of passos) {
      try { await executar(); } catch (e) { avisos.push(`${nome}: ${e.message}`); }
    }

    let texto = `Pedido #${pedido.codPedido} criado com sucesso!`;
    if (avisos.length) texto += `\n\nAtenção, alguns passos falharam (o pedido foi criado mesmo assim):\n- ${avisos.join('\n- ')}`;
    alert(texto);
    window.location.href = 'pedidos.html';
  } catch (err) {
    botao.disabled = false;
    mensagem(msg, err.message, true);
  }
};

// Inicialização no FINAL do arquivo: as variáveis (user, carrinho, itens...) já estão declaradas
if (exigirLogin()) {
  configurarTopo();
  iniciarCarrinho();
}
