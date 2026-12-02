const ItemCarrinho = require('../models/itemcarrinho')
const Carrinho = require('../models/carrinho')
const Produto = require('../models/produto')
const Estoque = require('../models/estoque')

const quantidadeValida = (q) => Number.isInteger(q) && q > 0

const cadastrar = async (req, res) => {
    try {
        const { idCarrinho, idProduto } = req.body
        const quantidade = Number(req.body.quantidade)

        if (!quantidadeValida(quantidade)) {
            return res.status(400).json({ message: 'Quantidade inválida!' })
        }

        const carrinho = await Carrinho.findByPk(idCarrinho)
        if (!carrinho) {
            return res.status(404).json({ message: 'Carrinho não encontrado!' })
        }
        if (carrinho.status !== 'ATIVO') {
            return res.status(400).json({ message: 'Este carrinho não está mais ativo!' })
        }

        const produto = await Produto.findByPk(idProduto)
        if (!produto) {
            return res.status(404).json({ message: 'Produto não encontrado!' })
        }
        if (produto.ativo === false) {
            return res.status(400).json({ message: 'Este produto não está disponível!' })
        }

        const estoque = await Estoque.findOne({ where: { idProduto } })
        if (!estoque) {
            return res.status(404).json({ message: 'Estoque não encontrado para este produto!' })
        }

        const itemExistente = await ItemCarrinho.findOne({ where: { idCarrinho, idProduto } })
        const novaQuantidade = itemExistente ? itemExistente.quantidade + quantidade : quantidade

        if (novaQuantidade > estoque.quantidadeDisponivel) {
            return res.status(400).json({
                message: `Estoque insuficiente! Disponível: ${estoque.quantidadeDisponivel}, solicitado: ${novaQuantidade}`
            })
        }

        const precoUnitario = produto.preco

        if (itemExistente) {
            itemExistente.quantidade = novaQuantidade
            itemExistente.precoUnitario = precoUnitario
            await itemExistente.save()
            return res.status(200).json({ message: 'Quantidade atualizada no carrinho!', item: itemExistente })
        }

        const novoItem = await ItemCarrinho.create({ idCarrinho, idProduto, quantidade, precoUnitario })
        return res.status(201).json({ message: 'Item adicionado ao carrinho!', item: novoItem })

    } catch (err) {
        console.error('Erro ao adicionar item ao carrinho:', err)
        return res.status(500).json({ message: 'Erro ao adicionar item ao carrinho' })
    }
}

const listar = async (req, res) => {
    try {
        const dados = await ItemCarrinho.findAll()
        res.status(200).json(dados)
    } catch (err) {
        console.error('Erro ao listar itens do carrinho:', err)
        res.status(400).json({ message: 'Erro ao listar itens do carrinho' })
    }
}

const listarPorCarrinho = async (req, res) => {
    const idCarrinho = req.params.idCarrinho
    try {
        const dados = await ItemCarrinho.findAll({ where: { idCarrinho } })
        res.status(200).json(dados)
    } catch (err) {
        console.error('Erro ao listar itens do carrinho:', err)
        res.status(400).json({ message: 'Erro ao listar itens do carrinho' })
    }
}

const consultarPK = async (req, res) => {
    const id = req.params.id
    try {
        const dados = await ItemCarrinho.findByPk(id)
        if (!dados) return res.status(404).json({ message: 'Item não encontrado' })
        res.status(200).json(dados)
    } catch (err) {
        console.error('Erro ao consultar item:', err)
        res.status(400).json({ message: 'Erro ao consultar item' })
    }
}

const apagar = async (req, res) => {
    const id = req.params.id
    try {
        const dados = await ItemCarrinho.findByPk(id)
        if (!dados) return res.status(404).json({ message: 'Item não encontrado' })
        await ItemCarrinho.destroy({ where: { codItemCarrinho: id } })
        res.status(200).json({ message: 'Item removido do carrinho com sucesso' })
    } catch (err) {
        console.error('Erro ao remover item:', err)
        res.status(400).json({ message: 'Erro ao remover item' })
    }
}

// Só a quantidade pode ser alterada (preço, carrinho e produto não vêm do cliente)
const atualizar = async (req, res) => {
    const id = req.params.id
    const quantidade = Number(req.body.quantidade)
    try {
        if (!quantidadeValida(quantidade)) {
            return res.status(400).json({ message: 'Quantidade inválida!' })
        }
        const item = await ItemCarrinho.findByPk(id)
        if (!item) return res.status(404).json({ message: 'Item não encontrado' })

        const estoque = await Estoque.findOne({ where: { idProduto: item.idProduto } })
        if (!estoque) return res.status(404).json({ message: 'Estoque não encontrado para este produto!' })
        if (quantidade > estoque.quantidadeDisponivel) {
            return res.status(400).json({
                message: `Estoque insuficiente! Disponível: ${estoque.quantidadeDisponivel}, solicitado: ${quantidade}`
            })
        }

        item.quantidade = quantidade
        await item.save()
        res.status(200).json(item)
    } catch (err) {
        console.error('Erro ao atualizar item:', err)
        res.status(400).json({ message: 'Erro ao atualizar item' })
    }
}

module.exports = { cadastrar, listar, listarPorCarrinho, consultarPK, apagar, atualizar }
