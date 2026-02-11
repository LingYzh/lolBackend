const express = require('express');
const router = express.Router();
const { getPool, sql } = require('../bin/database');
const {ranks} = require("../data/rank.js");


/* GET home page. */
router.get('/', function(req, res, next) {
    res.json({
        success: true,
        code: 0,
        message: '欢迎'
    });
});

/* 示例：查询所有客户 */
router.get('/customers', async (req, res, next) => {
    try {
        const pool = getPool();
        let result
        console.log(req.query)
        let {name, rank} = req.query;
        rank = JSON.parse(rank);
        if (name || (rank && rank.length > 0)) {
            let rankString = rank.join(',')
            console.log(rankString)
            let query;

            if (!name) {
                query = `SELECT * 
                            FROM dbo.Players 
                            WHERE Rank IN (SELECT value FROM STRING_SPLIT(@rank, ','))`;
            } else if (rank.length <= 0) {
                query = `SELECT * FROM dbo.Players WHERE Name LIKE @name`;
            }else {
                query = `SELECT * 
                            FROM dbo.Players 
                            WHERE Name LIKE @name 
                              AND Rank IN (SELECT value FROM STRING_SPLIT(@rank, ','))`;
            }

            result = await pool
                .request()
                .input('name', sql.NVarChar, `%${name}%`)
                .input('rank', sql.NVarChar, rankString)
                .query(query);
        }else {
            result = await pool
                .request()
                .query(`SELECT * FROM dbo.Players`);
        }

        console.log(result.recordset)

        let data = result.recordset.map(item => {
            ranks.forEach(i => {
                if (i.value === item.Rank) {
                    item.rankName = i.title
                    item.color = i.color
                }
            })
            return {
                id: item.ID,
                name: item.Name,
                rank: item.Rank,
                rankName: item.rankName,
                color: item.color
            }
        })

        res.json({
            success: true,
            data: data,
            message: '查询成功',
            code: 0,
        });
    } catch (err) {
        console.error('查询错误:', err);
        res.status(500).json({
            success: false,
            error: err.message
        });
    }
});

/* 示例：根据 ID 查询客户 */
router.get('/customers/:id', async (req, res, next) => {
    try {
        const { id } = req.params.id;
        const pool = getPool();
        const result = await pool
            .request()
            .input('id', sql.Int, id)
            .query('SELECT * FROM dbo.Players WHERE id = @id');

        if (result.recordset.length === 0) {
            return res.status(404).json({
                success: false,
                message: '客户不存在'
            });
        }

        res.json({
            success: true,
            code: 0,
            data: [result.recordset[0]]
        }).status(201);
    } catch (err) {
        console.error('查询错误:', err);
        res.status(500).json({
            success: false,
            error: err.message
        });
    }
});

/* 示例：插入新客户 */
router.post('/addCustomers', async (req, res, next) => {
    try {
        const { name, rank } = req.body;
        const pool = getPool();

        const result = await pool
            .request()
            .input('name', sql.NVarChar, name)
            .input('rank', sql.NVarChar, rank)
            .query('INSERT INTO dbo.Players (Name, Rank) VALUES (@name, @rank); SELECT SCOPE_IDENTITY() AS id');

        res.status(200).json({
            code: 0,
            success: true,
            message: '客户创建成功',
            id: result.recordset[0].id
        });
    } catch (err) {
        console.error('插入错误:', err);
        res.status(500).json({
            code: 'M',
            success: false,
            error: err.message
        });
    }
});

module.exports = router;