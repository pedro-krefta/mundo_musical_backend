const bcrypt = require('bcrypt')
const validator = require('validator')
const { cpf: cpfValidator } = require('cpf-cnpj-validator')
const Usuario = require('../models/usuario')
const Endereco = require('../models/endereco')
const Pedido = require('../models/pedido')
const Avaliacao = require('../models/avaliacao')
const jwt = require('jsonwebtoken')

// Mantido igual ao middleware/auth.js (os dois precisam usar o MESMO segredo)
const JWT_SECRET = 'minha_chave_secreta_de_estudo_123'

// Criar um usuário que NÃO seja CLIENTE só é permitido:
//  - se ainda não existe nenhum ADMIN (cadastro do primeiro administrador), ou
//  - se a requisição traz o token de um ADMIN.
const podeCriarPerfilEspecial = async (req) => {
    const totalAdmins = await Usuario.count({ where: { tipoUsuario: 'ADMIN' } })
    if (totalAdmins === 0) return true

    const [tipo, token] = (req.headers.authorization || '').split(' ')
    if (tipo !== 'Bearer' || !token) return false
    try {
        const payload = jwt.verify(token, JWT_SECRET)
        return payload.tipoUsuario === 'ADMIN'
    } catch {
        return false
    }
}

const cadastrar = async (req, res) => {
    try {
        const { nome, email, senha, cpf, telefone, dataNascimento } = req.body

        if (!nome || !email || !senha || !cpf) {
            return res.status(400).json({ message: 'Nome, e-mail, CPF e senha são obrigatórios' })
        }
        if (String(senha).length < 6) {
            return res.status(400).json({ message: 'A senha deve ter pelo menos 6 caracteres' })
        }
        if (!validator.isEmail(String(email))) {
            return res.status(400).json({ message: 'email invalido' })
        }
        if (!cpfValidator.isValid(String(cpf))) {
            return res.status(400).json({ message: 'CPF invalido' })
        }

        let tipoUsuario = req.body.tipoUsuario || 'CLIENTE'
        if (tipoUsuario !== 'CLIENTE' && !(await podeCriarPerfilEspecial(req))) {
            return res.status(403).json({ message: 'Você não tem permissão para criar este tipo de usuário' })
        }

        const emailExistente = await Usuario.findOne({ where: { email } })
        if (emailExistente) {
            return res.status(400).json({ message: 'E-mail já cadastrado' })
        }

        const cpfExistente = await Usuario.findOne({ where: { cpf } })
        if (cpfExistente) {
            return res.status(400).json({ message: 'CPF já cadastrado' })
        }

        const senhaHash = await bcrypt.hash(String(senha), 10)

        await Usuario.create({
            nome,
            email,
            senha: senhaHash,
            cpf,
            telefone,
            tipoUsuario,
            dataNascimento
        })
        return res.status(200).json({ message: 'usuario cadastrado com sucesso' })

    } catch (err) {
        console.error('erro ao cadastrar', err)
        return res.status(500).json({ message: 'erro ao cadastrar usuario' })
    }
}

const login = async (req, res) => {
    try {
        const { email, senha } = req.body
        if (!email || !senha) {
            return res.status(400).json({ message: 'Informe e-mail e senha' })
        }

        const usuario = await Usuario.findOne({ where: { email } })
        // Mesma resposta para e-mail inexistente e senha errada (não revela quais e-mails existem)
        const senhaValida = usuario ? await bcrypt.compare(String(senha), usuario.senha) : false
        if (!usuario || !senhaValida) {
            return res.status(401).json({ message: 'E-mail ou senha incorretos!' })
        }

        if (!usuario.ativo) {
            return res.status(403).json({ message: 'Usuário desativado!' })
        }

        const token = jwt.sign(
            {
                codUsuario: usuario.codUsuario,
                nome: usuario.nome,
                tipoUsuario: usuario.tipoUsuario
            },
            JWT_SECRET,
            { expiresIn: '8h' }
        )

        return res.status(200).json({
            message: 'Login realizado com sucesso!',
            token,
            usuario: {
                codUsuario: usuario.codUsuario,
                nome: usuario.nome,
                email: usuario.email,
                tipoUsuario: usuario.tipoUsuario
            }
        })
    } catch (err) {
        console.error('Erro ao fazer login:', err)
        return res.status(500).json({ message: 'Erro interno ao realizar login!' })
    }
}

const listar = async (req, res) => {
    try {
        const dados = await Usuario.findAll({ attributes: { exclude: ['senha'] } })
        res.status(200).json(dados)
    } catch (err) {
        res.status(400).json({ message: 'erro ao listar' })
        console.error('erro ao listar', err)
    }
}

const consultarPK = async (req, res) => {
    const id = req.params.id
    try {
        const dados = await Usuario.findByPk(id, {
            attributes: { exclude: ['senha'] },
            include: [
                { model: Endereco, as: 'enderecosDoUsuario' },
                { model: Pedido, as: 'pedidosDoUsuario' }
            ]
        })
        if (!dados) return res.status(404).json({ message: 'usuário não encontrado' })
        res.status(200).json(dados)
    } catch (err) {
        res.status(400).json({ message: 'erro ao consultar' })
        console.error('erro ao consultar', err)
    }
}

const consultarCompleto = async (req, res) => {
    const id = req.params.id
    try {
        const dados = await Usuario.findByPk(id, {
            attributes: { exclude: ['senha'] },
            include: [
                { model: Endereco, as: 'enderecosDoUsuario' },
                { model: Pedido, as: 'pedidosDoUsuario' },
                { model: Avaliacao, as: 'avaliacoesDoUsuario' }
            ]
        })
        if (!dados) return res.status(404).json({ message: 'usuário não encontrado' })
        res.status(200).json(dados)
    } catch (err) {
        res.status(400).json({ message: 'erro ao consultar usuário completo' })
        console.error('erro ao consultar usuário completo', err)
    }
}

const consultarNome = async (req, res) => {
    const nome = req.params.nome
    try {
        const dados = await Usuario.findOne({ where: { nome }, attributes: { exclude: ['senha'] } })
        if (!dados) return res.status(404).json({ message: 'usuário não encontrado' })
        res.status(200).json(dados)
    } catch (err) {
        res.status(400).json({ message: 'erro ao consultar' })
        console.error('erro ao consultar', err)
    }
}

const apagar = async (req, res) => {
    const id = req.params.id
    try {
        const dados = await Usuario.findByPk(id)
        if (!dados) {
            return res.status(404).json({ message: 'usuario não encontrado' })
        }
        await Usuario.destroy({ where: { codUsuario: id } })
        res.status(200).json({ message: 'usuario excluido com sucesso' })
    } catch (err) {
        res.status(400).json({ message: 'erro ao apagar' })
        console.error('erro ao apagar', err)
    }
}

const atualizar = async (req, res) => {
    const valores = { ...req.body }
    const id = req.params.id
    try {
        let dados = await Usuario.findByPk(id)
        if (!dados) {
            return res.status(404).json({ message: 'usuario não encontrado' })
        }
        if (valores.senha) {
            if (String(valores.senha).length < 6) {
                return res.status(400).json({ message: 'A senha deve ter pelo menos 6 caracteres' })
            }
            valores.senha = await bcrypt.hash(String(valores.senha), 10)
        }
        await Usuario.update(valores, { where: { codUsuario: id } })
        // não devolve o hash da senha
        dados = await Usuario.findByPk(id, { attributes: { exclude: ['senha'] } })
        res.status(200).json(dados)
    } catch (err) {
        res.status(400).json({ message: 'erro ao atualizar' })
        console.error('erro ao atualizar', err)
    }
}

module.exports = { cadastrar, login, listar, consultarPK, consultarNome, consultarCompleto, apagar, atualizar }
