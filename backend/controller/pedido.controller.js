const Pedido = require('../models/pedido')
const ItemPedido = require('../models/itempedido')
const Estoque = require('../models/estoque')
const Produto = require('../models/produto')
const Pagamento = require('../models/pagamento')
const Entrega = require('../models/entrega')
const Usuario = require('../models/usuario')
const Cupom = require('../models/cupom')
const CupomPedido = require('../models/cupompedido')
const conn = require('../db/conn')

const erroNegocio = (message, status = 400) => Object.assign(new Error(message), { status })
const arredondar = (n) => Math.round(n * 100) / 100
const dataISO = (v) => (v instanceof Date ? v.toISOString() : String(v)).slice(0, 10)
const hojeISO = () => {
    const d = new Date()
    const p = (n) => String(n).padStart(2, '0')
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

// O servidor é a fonte da verdade: preço vem do produto, o total é calculado aqui
// e o cupom é validado aqui. O cliente só envia: idUsuario, idEndereco, itens
// (idProduto + quantidade) e, opcionalmente, codigoCupom.
const cadastrar = async (req, res) => {
    const { itens, codigoCupom, idUsuario, idEndereco } = req.body

    if (!Array.isArray(itens) || itens.length === 0) {
        return res.status(400).json({ message: 'O pedido precisa ter pelo menos um item' })
    }

    const t = await conn.transaction()
    try {
        let subtotal = 0
        const linhas = []

        for (const item of itens) {
            const idProduto = item.idProduto
            const quantidade = Number(item.quantidade)
            if (!Number.isInteger(quantidade) || quantidade < 1) {
                throw erroNegocio('Quantidade inválida em um dos itens')
            }

            const produto = await Produto.findByPk(idProduto, { transaction: t })
            if (!produto) throw erroNegocio(`Produto ${idProduto} não encontrado`, 404)
            if (produto.ativo === false) throw erroNegocio(`O produto "${produto.nomeProduto}" não está disponível`)

            const estoque = await Estoque.findOne({
                where: { idProduto },
                transaction: t,
                lock: t.LOCK.UPDATE
            })
            if (!estoque) throw erroNegocio(`O produto "${produto.nomeProduto}" não tem estoque cadastrado`)
            if (estoque.quantidadeDisponivel < quantidade) {
                throw erroNegocio(`Estoque insuficiente para "${produto.nomeProduto}" (disponível: ${estoque.quantidadeDisponivel})`)
            }
            estoque.quantidadeDisponivel -= quantidade
            await estoque.save({ transaction: t })

            const precoUnitario = Number(produto.preco)
            subtotal += precoUnitario * quantidade
            linhas.push({ idProduto, quantidade, precoUnitario })
        }

        subtotal = arredondar(subtotal)

        // Cupom (opcional)
        let cupom = null
        let desconto = 0
        if (codigoCupom && String(codigoCupom).trim()) {
            cupom = await Cupom.findOne({
                where: { codigoCupom: String(codigoCupom).trim() },
                transaction: t
            })
            if (!cupom) throw erroNegocio('Cupom não encontrado', 404)
            if (cupom.ativo === false) throw erroNegocio('Este cupom está inativo')
            if (cupom.dataValidade && dataISO(cupom.dataValidade) < hojeISO()) {
                throw erroNegocio('Este cupom está vencido')
            }
            if (cupom.quantidadeUsoMaxima) {
                const usos = await CupomPedido.count({ where: { idCupom: cupom.codCupom }, transaction: t })
                if (usos >= cupom.quantidadeUsoMaxima) throw erroNegocio('Este cupom atingiu o limite de usos')
            }
            const valor = Number(cupom.valorDesconto)
            desconto = cupom.tipoDesconto === 'PERCENTUAL' ? subtotal * valor / 100 : valor
            desconto = arredondar(Math.min(subtotal, Math.max(0, desconto)))
        }

        const valorTotal = arredondar(subtotal - desconto)

        const pedido = await Pedido.create({ idUsuario, idEndereco, valorTotal }, { transaction: t })

        for (const linha of linhas) {
            await ItemPedido.create({ idPedido: pedido.codPedido, ...linha }, { transaction: t })
        }

        if (cupom) {
            await CupomPedido.create({
                idCupom: cupom.codCupom,
                idPedido: pedido.codPedido,
                valorDescontoAplicado: desconto
            }, { transaction: t })
        }

        await t.commit()

        const pedidoCompleto = await Pedido.findByPk(pedido.codPedido, {
            include: [{ model: ItemPedido, as: 'itensDoPedido' }]
        })

        res.status(201).json({ message: 'Pedido criado com sucesso', pedido: pedidoCompleto })
    } catch (err) {
        if (!t.finished) await t.rollback()
        console.error('Erro ao criar pedido:', err)
        res.status(err.status || 500).json({ message: err.status ? err.message : 'Erro ao criar pedido' })
    }
}

const listar = async (req, res) => {
    try {
        const dados = await Pedido.findAll()
        res.status(200).json(dados)
    } catch (err) {
        console.error('Erro ao listar pedidos:', err)
        res.status(400).json({ message: 'Erro ao listar pedidos' })
    }
}

const listarPorUsuario = async (req, res) => {
    const idUsuario = req.params.idUsuario
    try {
        const dados = await Pedido.findAll({ where: { idUsuario } })
        res.status(200).json(dados)
    } catch (err) {
        console.error('Erro ao listar pedidos do usuário:', err)
        res.status(400).json({ message: 'Erro ao listar pedidos' })
    }
}

const consultarPK = async (req, res) => {
    const id = req.params.id
    try {
        const dados = await Pedido.findByPk(id, {
            include: [
                { model: ItemPedido, as: 'itensDoPedido' },
                { model: Pagamento, as: 'pagamentoDoPedido' },
                { model: Entrega, as: 'entregaDoPedido' }
            ]
        })
        if (!dados) return res.status(404).json({ message: 'Pedido não encontrado' })
        res.status(200).json(dados)
    } catch (err) {
        console.error('Erro ao consultar pedido:', err)
        res.status(400).json({ message: 'Erro ao consultar pedido' })
    }
}

const consultarCompleto = async (req, res) => {
    const id = req.params.id
    try {
        const dados = await Pedido.findByPk(id, {
            include: [
                {
                    model: ItemPedido,
                    as: 'itensDoPedido',
                    include: [{ model: Produto, as: 'produtoDoItemPedido' }]
                },
                { model: Pagamento, as: 'pagamentoDoPedido' },
                { model: Entrega, as: 'entregaDoPedido' },
                { model: Usuario, as: 'usuarioDoPedido', attributes: { exclude: ['senha'] } }
            ]
        })
        if (!dados) return res.status(404).json({ message: 'Pedido não encontrado' })
        res.status(200).json(dados)
    } catch (err) {
        console.error('Erro ao consultar pedido completo:', err)
        res.status(400).json({ message: 'Erro ao consultar pedido completo' })
    }
}

const apagar = async (req, res) => {
    const id = req.params.id
    try {
        const dados = await Pedido.findByPk(id)
        if (!dados) return res.status(404).json({ message: 'Pedido não encontrado' })
        await Pedido.destroy({ where: { codPedido: id } })
        res.status(200).json({ message: 'Pedido excluído com sucesso' })
    } catch (err) {
        console.error('Erro ao excluir pedido:', err)
        res.status(400).json({ message: 'Erro ao excluir pedido' })
    }
}

const atualizar = async (req, res) => {
    const valores = req.body
    const id = req.params.id
    try {
        let dados = await Pedido.findByPk(id)
        if (!dados) return res.status(404).json({ message: 'Pedido não encontrado' })
        await Pedido.update(valores, { where: { codPedido: id } })
        dados = await Pedido.findByPk(id)
        res.status(200).json(dados)
    } catch (err) {
        console.error('Erro ao atualizar pedido:', err)
        res.status(400).json({ message: 'Erro ao atualizar pedido' })
    }
}

module.exports = { cadastrar, listar, listarPorUsuario, consultarPK, consultarCompleto, apagar, atualizar }
