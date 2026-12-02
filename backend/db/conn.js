require('dotenv').config()
const { Sequelize } = require('sequelize')

// Lê do .env; se a variável não existir, usa o valor que o projeto já usava.
const db = new Sequelize(
    process.env.DB_NAME || 'db_loja',
    process.env.DB_USER || 'root',
    process.env.DB_PASSWORD ?? 'Ek106549',
    {
        host: process.env.DB_HOST || 'localhost',
        dialect: 'mysql',
        port: Number(process.env.DB_PORT) || 3306,
        logging: false
    }
)

module.exports = db
